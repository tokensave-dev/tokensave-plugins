//! Native TokenSave binary for the Claude Code plugin.
//!
//! Links tokensave-mcp instead of calling the `tokensave` CLI: `serve` runs
//! the MCP server, and the hook commands run the same decisions as the CLI's
//! hooks. No host services are installed, so the binary makes no network
//! access (no telemetry, release checks or online vulnerability lookups).

mod constants;

use std::{io::Write, path::PathBuf};

use tokensave_mcp::serve::{self, ServeHost, ServeOptions};

use constants::{
    CMD_HOOK_PRE_TOOL_USE, CMD_HOOK_PROMPT_SUBMIT, CMD_SERVE, EXIT_FAILURE, EXIT_USAGE, FLAG_HELP,
    FLAG_VERSION, LOG_PREFIX, USAGE,
};

struct ClaudeHost;

impl ServeHost for ClaudeHost {
    fn lifecycle_roots(&self) -> Vec<PathBuf> {
        std::env::current_dir()
            .ok()
            .filter(|cwd| tokensave_core::config::is_inside_git_repo(cwd))
            .into_iter()
            .collect()
    }
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let code = match args.as_slice() {
        [command] if command == CMD_SERVE => run_async(serve_command()),
        [command] if command == CMD_HOOK_PRE_TOOL_USE => {
            tokensave_mcp::hooks::hook_pre_tool_use();
            0
        }
        [command] if command == CMD_HOOK_PROMPT_SUBMIT => run_async(async {
            tokensave_mcp::hooks::hook_prompt_submit().await;
            0
        }),
        [flag] if flag == FLAG_VERSION => {
            println!(
                "tokensave-claude-code {} (tokensave-mcp {})",
                env!("CARGO_PKG_VERSION"),
                tokensave_mcp::VERSION
            );
            0
        }
        [flag] if flag == FLAG_HELP => {
            println!("{USAGE}");
            0
        }
        _ => {
            eprintln!("{USAGE}");
            EXIT_USAGE
        }
    };
    exit(code)
}

async fn serve_command() -> i32 {
    match serve::run(ServeOptions::default(), &ClaudeHost).await {
        Ok(()) => 0,
        Err(error) => {
            eprintln!("{LOG_PREFIX} serve failed: {error}");
            EXIT_FAILURE
        }
    }
}

fn run_async(future: impl std::future::Future<Output = i32>) -> i32 {
    match tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => {
            let code = runtime.block_on(future);
            // Never drop the runtime: see `exit`. The process ends right after.
            std::mem::forget(runtime);
            code
        }
        Err(error) => {
            eprintln!("{LOG_PREFIX} cannot start the async runtime: {error}");
            EXIT_FAILURE
        }
    }
}

/// Flushes stdout and exits without dropping the async runtime.
///
/// `tokio::io::stdin()` reads on a blocking thread that cannot be cancelled,
/// so dropping the runtime after the server stops would wait for a read that
/// never completes while the client keeps stdin open. The server has already
/// shut down and persisted its state; a response written just before exit
/// must still reach the client, hence the flush. `tokensave serve` does the
/// same.
fn exit(code: i32) -> ! {
    let _ = std::io::stdout().flush();
    std::process::exit(code)
}
