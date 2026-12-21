//! End-to-end tests of the `tokensave-claude-code` binary.
//!
//! Each spawned binary gets its own temporary home through `Command::env`, and
//! the test process itself runs in the sandbox home set by
//! `.cargo/config.toml`, so no test writes the developer's real home.

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Stdio};
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tempfile::TempDir;

const BIN: &str = env!("CARGO_BIN_EXE_tokensave-claude-code");
/// Upper bound for one process run; the slowest is `serve` on a fresh index.
const RUN_TIMEOUT: Duration = Duration::from_secs(120);
const FIXTURE_SYMBOL: &str = "plugin_native_marker";

/// A spawned binary with a private home and working directory.
fn command(cwd: &Path, home: &Path, args: &[&str]) -> Command {
    let mut command = Command::new(BIN);
    command
        .args(args)
        .current_dir(cwd)
        .env("HOME", home)
        .env("USERPROFILE", home)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    command
}

struct Output {
    status: ExitStatus,
    stdout: String,
    stderr: String,
}

/// Writes `input`, closes stdin and waits, failing the test on a hang.
///
/// stdout and stderr are drained on their own threads while the child runs,
/// so output larger than a pipe buffer (such as `tools/list`) cannot block it.
fn run(mut command: Command, input: &str) -> Output {
    let mut child = command.spawn().expect("spawn tokensave-claude-code");
    let stdout = drain(child.stdout.take().expect("stdout"));
    let stderr = drain(child.stderr.take().expect("stderr"));
    child
        .stdin
        .take()
        .expect("stdin")
        .write_all(input.as_bytes())
        .expect("write stdin");
    let status = wait_with_timeout(&mut child);
    Output {
        status,
        stdout: stdout.join().expect("stdout reader"),
        stderr: stderr.join().expect("stderr reader"),
    }
}

fn drain(mut pipe: impl Read + Send + 'static) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut text = String::new();
        pipe.read_to_string(&mut text).expect("read child output");
        text
    })
}

fn wait_with_timeout(child: &mut Child) -> ExitStatus {
    let deadline = Instant::now() + RUN_TIMEOUT;
    loop {
        if let Some(status) = child.try_wait().expect("wait") {
            return status;
        }
        if Instant::now() > deadline {
            let _ = child.kill();
            panic!("tokensave-claude-code did not exit within {RUN_TIMEOUT:?}");
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

/// An MCP session: initialize, then `requests`, then EOF.
fn mcp_session(requests: &[Value]) -> String {
    let mut lines = vec![
        json!({"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "tokensave-claude-code-test", "version": "0"}
        }}),
        json!({"jsonrpc": "2.0", "method": "notifications/initialized"}),
    ];
    lines.extend_from_slice(requests);
    lines.iter().map(|line| format!("{line}\n")).collect()
}

/// The JSON-RPC response with `id`, from the server's stdout.
fn response(stdout: &str, id: u64) -> Value {
    BufReader::new(stdout.as_bytes())
        .lines()
        .map_while(Result::ok)
        .filter_map(|line| serde_json::from_str::<Value>(&line).ok())
        .find(|message| message["id"] == json!(id))
        .unwrap_or_else(|| panic!("no response with id {id} in:\n{stdout}"))
}

fn tool_names(list: &Value) -> Vec<String> {
    list["result"]["tools"]
        .as_array()
        .expect("tools array")
        .iter()
        .filter_map(|tool| tool["name"].as_str().map(str::to_owned))
        .collect()
}

fn indexed_project() -> TempDir {
    let project = tempfile::tempdir().expect("project dir");
    std::fs::create_dir_all(project.path().join("src")).expect("src dir");
    std::fs::write(
        project.path().join("src").join("lib.rs"),
        format!("pub fn {FIXTURE_SYMBOL}() -> u32 {{ 42 }}\n"),
    )
    .expect("write fixture");
    let runtime = tokio::runtime::Runtime::new().expect("runtime");
    runtime.block_on(async {
        let cg = tokensave_core::tokensave::TokenSave::init(project.path())
            .await
            .expect("init fixture index");
        cg.index_all().await.expect("index fixture");
    });
    project
}

fn files_under(dir: &Path) -> Vec<PathBuf> {
    let mut found = Vec::new();
    let mut pending = vec![dir.to_path_buf()];
    while let Some(next) = pending.pop() {
        for entry in std::fs::read_dir(&next)
            .expect("read dir")
            .map_while(Result::ok)
        {
            let path = entry.path();
            if path.is_dir() {
                pending.push(path.clone());
            }
            found.push(path);
        }
    }
    found
}

#[test]
fn test_process_runs_in_the_sandbox_home() {
    let sandbox = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/test-home");
    for var in ["HOME", "USERPROFILE"] {
        assert_eq!(
            std::env::var_os(var).map(PathBuf::from).as_deref(),
            Some(sandbox.as_path()),
            "{var} must point at the sandbox home set in .cargo/config.toml; \
             run the tests with cargo from claude-code/native",
        );
    }
}

#[test]
fn serve_without_an_index_answers_with_no_default_project() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let input = mcp_session(&[json!({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})]);
    let output = run(command(cwd.path(), home.path(), &["serve"]), &input);

    assert!(output.status.success(), "serve failed: {}", output.stderr);
    assert!(response(&output.stdout, 0)["result"]["serverInfo"].is_object());
    assert!(!tool_names(&response(&output.stdout, 1)).is_empty());
    assert!(
        output.stderr.contains("no default project"),
        "stderr: {}",
        output.stderr
    );
    assert!(
        !cwd.path().join(".tokensave").exists(),
        "serve must never initialize a repository"
    );
}

#[test]
fn serve_honors_the_tokensave_server_opt_out() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let mut process = command(cwd.path(), home.path(), &["serve"]);
    process.env("TOKENSAVE_DISABLE_SERVER", "true");
    let output = run(process, "");

    assert!(output.status.success(), "serve failed: {}", output.stderr);
    assert!(output.stdout.is_empty(), "stdout: {}", output.stdout);
}

#[test]
fn serve_opens_the_index_of_the_project_that_owns_the_working_directory() {
    let project = indexed_project();
    let subdir = project.path().join("src");
    let home = tempfile::tempdir().expect("home");
    let input = mcp_session(&[json!({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "tokensave_search", "arguments": {"query": FIXTURE_SYMBOL}}})]);
    let output = run(command(&subdir, home.path(), &["serve"]), &input);

    assert!(output.status.success(), "serve failed: {}", output.stderr);
    assert!(
        !output.stderr.contains("no default project"),
        "stderr: {}",
        output.stderr
    );
    let result = response(&output.stdout, 1);
    assert!(
        result.to_string().contains(FIXTURE_SYMBOL),
        "search did not find the fixture symbol: {result}"
    );
}

#[test]
fn pre_tool_use_allows_grep_outside_an_indexed_project() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let event = json!({
        "hook_event_name": "PreToolUse",
        "tool_name": "Grep",
        "tool_input": {"pattern": "fn main"},
        "cwd": cwd.path(),
    });
    let output = run(
        command(cwd.path(), home.path(), &["hook-pre-tool-use"]),
        &event.to_string(),
    );

    assert!(output.status.success(), "hook failed: {}", output.stderr);
    let decision: Value = serde_json::from_str(output.stdout.trim()).expect("JSON decision");
    assert_ne!(
        decision["hookSpecificOutput"]["permissionDecision"],
        json!("deny"),
        "decision: {decision}"
    );
}

#[test]
fn pre_tool_use_never_blocks_on_malformed_input() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let output = run(
        command(cwd.path(), home.path(), &["hook-pre-tool-use"]),
        "{not json",
    );

    assert!(output.status.success(), "hook failed: {}", output.stderr);
    assert!(
        !output.stdout.contains("\"deny\""),
        "stdout: {}",
        output.stdout
    );
}

#[test]
fn prompt_submit_succeeds_and_creates_no_files_in_the_project() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let output = run(
        command(cwd.path(), home.path(), &["hook-prompt-submit"]),
        "{}",
    );

    assert!(output.status.success(), "hook failed: {}", output.stderr);
    assert!(files_under(cwd.path()).is_empty());
}

#[test]
fn unknown_command_prints_usage_and_fails() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let output = run(command(cwd.path(), home.path(), &["install"]), "");

    assert_eq!(output.status.code(), Some(2));
    assert!(output.stderr.contains("Usage: tokensave-claude-code"));
}

/// The native setup registers no `Stop` hook (tokensave-plugins#12): the
/// session receipt needs the CLI's token accounting, so the binary has no
/// `hook-stop` command and never hands the event to the `tokensave` CLI.
#[test]
fn hook_stop_is_not_a_command() {
    let cwd = tempfile::tempdir().expect("cwd");
    let home = tempfile::tempdir().expect("home");
    let output = run(
        command(cwd.path(), home.path(), &["hook-stop"]),
        r#"{"session_id":"native-test","hook_event_name":"Stop"}"#,
    );

    assert_eq!(output.status.code(), Some(2));
    assert!(output.stdout.is_empty());
    assert!(output.stderr.contains("Usage: tokensave-claude-code"));
    assert!(!output.stderr.contains("hook-stop"));
}
