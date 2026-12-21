"""Regression tests for the Claude Code plugin.

Test levels (see tests/README.md):
  * static  - always run; check the plugin files against the contract the
              plugin relies on. No external tools needed.
  * host    - run only when the `claude` CLI is on PATH; use Claude Code's own
              `claude plugin validate --strict`.
  * smoke   - run only when the `tokensave` CLI is on PATH; invoke every hook
              command exactly as hooks/hooks.json declares it, with fixture
              input, in an isolated temporary HOME.

Nothing here reads or writes the developer's real agent configuration.
Python standard library only.
"""

import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
PLUGIN_DIR = REPO_ROOT / "claude-code"
MANIFEST = PLUGIN_DIR / ".claude-plugin" / "plugin.json"
MCP_CONFIG = PLUGIN_DIR / ".mcp.json"
HOOKS_CONFIG = PLUGIN_DIR / "hooks" / "hooks.json"
NATIVE_DIR = PLUGIN_DIR / "native"
NATIVE_MANIFEST = NATIVE_DIR / ".claude-plugin" / "plugin.json"
NATIVE_HOOKS_CONFIG = NATIVE_DIR / "hooks" / "hooks.json"
NATIVE_CONSTANTS = NATIVE_DIR / "src" / "constants.rs"
MARKETPLACE = REPO_ROOT / ".claude-plugin" / "marketplace.json"

TOKENSAVE_EXECUTABLE = "tokensave"
NATIVE_EXECUTABLE = "tokensave-claude-code"

# Mirrors `expected_hook_subcommand` / `expected_hook_matcher` in
# tokensave-cli src/agents/integrations/claude.rs, which is what
# `tokensave install --agent claude` registers.
EXPECTED_HOOKS = {
    "PreToolUse": ("hook-pre-tool-use", "Agent|Grep|Bash|Glob"),
    "UserPromptSubmit": ("hook-prompt-submit", None),
    "Stop": ("hook-stop", None),
}

# The hooks the native setup registers (tokensave-plugins#12): the CLI's
# hooks without `Stop`, whose session receipt needs the CLI's accounting.
EXPECTED_NATIVE_HOOKS = {
    event: hook for event, hook in EXPECTED_HOOKS.items() if event != "Stop"
}

# Claude Code treats exit code 2 from a hook as "block".
HOOK_BLOCKING_EXIT_CODE = 2
SMOKE_TIMEOUT_SECONDS = 30


def load_json(path):
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def hook_commands(hooks_config):
    """Yield (event, matcher, command_entry) for every declared hook."""
    for event, groups in hooks_config["hooks"].items():
        for group in groups:
            for entry in group["hooks"]:
                yield event, group.get("matcher"), entry


class ManifestTests(unittest.TestCase):
    def test_manifest_has_valid_name_and_version(self):
        manifest = load_json(MANIFEST)
        self.assertRegex(manifest["name"], r"^[a-z0-9]+(-[a-z0-9]+)*$")
        self.assertRegex(manifest["version"], r"^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$")

    def test_marketplace_points_at_plugin_without_duplicating_version(self):
        marketplace = load_json(MARKETPLACE)
        manifest = load_json(MANIFEST)
        entries = [p for p in marketplace["plugins"] if p["name"] == manifest["name"]]
        self.assertEqual(len(entries), 1, "plugin must be listed exactly once")
        entry = entries[0]
        self.assertEqual((REPO_ROOT / entry["source"]).resolve(), PLUGIN_DIR.resolve())
        # plugin.json is the single source of truth for the version.
        self.assertNotIn("version", entry)


class McpConfigTests(unittest.TestCase):
    def test_registers_exactly_one_tokensave_stdio_server(self):
        servers = load_json(MCP_CONFIG)["mcpServers"]
        self.assertEqual(list(servers), ["tokensave"])
        self.assertEqual(servers["tokensave"]["command"], TOKENSAVE_EXECUTABLE)
        self.assertEqual(servers["tokensave"]["args"], ["serve"])


class HooksConfigTests(unittest.TestCase):
    def setUp(self):
        self.config = load_json(HOOKS_CONFIG)

    def test_event_map_is_wrapped_in_hooks_key(self):
        # Claude Code refuses to load a plugin hooks file without the wrapper.
        self.assertIsInstance(self.config.get("hooks"), dict)

    def test_registers_the_same_hooks_as_tokensave_install(self):
        found = {}
        for event, matcher, entry in hook_commands(self.config):
            self.assertNotIn(event, found, f"duplicate {event} hook")
            found[event] = (entry["args"][0], matcher)
        self.assertEqual(found, EXPECTED_HOOKS)

    def test_hooks_use_exec_form_without_a_shell(self):
        # Exec form (command + args) avoids shell quoting, so it works for
        # paths with spaces and in any shell, and runs nothing but tokensave.
        for event, _, entry in hook_commands(self.config):
            with self.subTest(event=event):
                self.assertEqual(entry["type"], "command")
                self.assertEqual(entry["command"], TOKENSAVE_EXECUTABLE)
                self.assertIsInstance(entry["args"], list)
                self.assertEqual(len(entry["args"]), 1)
                self.assertNotRegex(entry["command"], r"[\s;&|$`]")

    def test_hooks_have_a_timeout(self):
        for event, _, entry in hook_commands(self.config):
            with self.subTest(event=event):
                self.assertGreater(entry.get("timeout", 0), 0)


class NativeHooksConfigTests(unittest.TestCase):
    """The native preview runs the packaged hooks without the CLI."""

    def setUp(self):
        self.config = load_json(NATIVE_HOOKS_CONFIG)

    def test_registers_the_cli_hooks_except_stop(self):
        found = {}
        for event, matcher, entry in hook_commands(self.config):
            self.assertNotIn(event, found, f"duplicate {event} hook")
            found[event] = (entry["args"][0], matcher)
        self.assertEqual(found, EXPECTED_NATIVE_HOOKS)
        self.assertNotIn("Stop", self.config["hooks"])

    def test_hooks_run_only_the_native_binary(self):
        for event, _, entry in hook_commands(self.config):
            with self.subTest(event=event):
                self.assertEqual(entry["type"], "command")
                self.assertEqual(entry["command"], NATIVE_EXECUTABLE)
                self.assertEqual(len(entry["args"]), 1)
                self.assertGreater(entry.get("timeout", 0), 0)

    def test_does_not_reference_the_tokensave_cli(self):
        text = NATIVE_HOOKS_CONFIG.read_text(encoding="utf-8")
        commands = re.findall(r'"command"\s*:\s*"([^"]*)"', text)
        self.assertTrue(commands)
        for command in commands:
            self.assertNotEqual(command, TOKENSAVE_EXECUTABLE)
        self.assertNotIn("hook-stop", text)

    def test_every_hook_command_is_implemented_by_the_binary(self):
        source = NATIVE_CONSTANTS.read_text(encoding="utf-8")
        commands = set(re.findall(r'pub const CMD_HOOK_\w+: &str = "([^"]+)";', source))
        self.assertNotIn("hook-stop", commands)
        for event, _, entry in hook_commands(self.config):
            with self.subTest(event=event):
                self.assertIn(entry["args"][0], commands)


class NativePluginTests(unittest.TestCase):
    def test_marketplace_registers_separate_native_preview(self):
        manifest = load_json(NATIVE_MANIFEST)
        entries = load_json(MARKETPLACE)["plugins"]
        entry, = (entry for entry in entries if entry["name"] == manifest["name"])
        self.assertEqual((REPO_ROOT / entry["source"]).resolve(), NATIVE_DIR)
        self.assertNotIn("version", entry)
        servers = load_json(NATIVE_DIR / ".mcp.json")["mcpServers"]
        self.assertEqual(servers, {"tokensave": {"command": NATIVE_EXECUTABLE, "args": ["serve"]}})
        self.assertTrue((NATIVE_DIR / "skills/code-exploration/SKILL.md").is_file())


@unittest.skipUnless(shutil.which("claude"), "claude CLI not on PATH")
class ClaudeValidateTests(unittest.TestCase):
    def run_validate(self, target):
        return subprocess.run(
            ["claude", "plugin", "validate", "--strict", str(target)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=120,
        )

    def test_plugin_passes_strict_validation(self):
        result = self.run_validate(PLUGIN_DIR)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_native_preview_passes_strict_validation(self):
        result = self.run_validate(NATIVE_DIR)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_native_preview_installs_once_and_uninstalls(self):
        with tempfile.TemporaryDirectory(prefix="tokensave claude ") as config:
            env = {**os.environ, "CLAUDE_CONFIG_DIR": config,
                   "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1"}
            plugin_id = "tokensave-native@tokensave"

            def run(*args):
                result = subprocess.run(["claude", "plugin", *args], env=env, cwd=config,
                                        capture_output=True, text=True, timeout=30)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                return result.stdout

            run("marketplace", "add", str(REPO_ROOT))
            for _ in range(2):
                run("install", plugin_id)
                entries = json.loads(run("list", "--json"))
                entry, = (entry for entry in entries if entry["id"] == plugin_id)
                self.assertEqual(entry["mcpServers"]["tokensave"]["command"], NATIVE_EXECUTABLE)
            run("uninstall", plugin_id)
            entries = json.loads(run("list", "--json"))
            self.assertNotIn(plugin_id, {entry["id"] for entry in entries})

    def test_marketplace_passes_strict_validation(self):
        result = self.run_validate(REPO_ROOT)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


@unittest.skipUnless(shutil.which(TOKENSAVE_EXECUTABLE), "tokensave CLI not on PATH")
class HookSmokeTests(unittest.TestCase):
    """Run the hooks as declared against the real tokensave CLI."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="tokensave plugin ")
        root = Path(self.tmp.name)
        # A project path with spaces and non-ASCII characters.
        self.project = root / "projet à espaces"
        self.project.mkdir()
        home = root / "home"
        home.mkdir()
        self.env = dict(os.environ)
        for key in ("HOME", "USERPROFILE", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"):
            self.env[key] = str(home)
        self.env.pop("TOKENSAVE_STATE_DIR", None)

    def tearDown(self):
        self.tmp.cleanup()

    def run_hook(self, event, stdin_text):
        entry = next(e for ev, _, e in hook_commands(load_json(HOOKS_CONFIG)) if ev == event)
        return subprocess.run(
            [shutil.which(entry["command"]), *entry["args"]],
            input=stdin_text,
            capture_output=True,
            text=True,
            encoding="utf-8",
            cwd=self.project,
            env=self.env,
            timeout=SMOKE_TIMEOUT_SECONDS,
        )

    def payload(self, event, **extra):
        return json.dumps(
            {"session_id": "plugin-test", "cwd": str(self.project), "hook_event_name": event, **extra}
        )

    def test_pre_tool_use_allows_grep_outside_an_indexed_project(self):
        result = self.run_hook(
            "PreToolUse",
            self.payload("PreToolUse", tool_name="Grep", tool_input={"pattern": "foo"}),
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        json.loads(result.stdout)  # must be valid JSON for Claude Code

    def test_pre_tool_use_does_not_block_on_malformed_input(self):
        result = self.run_hook("PreToolUse", "not json")
        self.assertNotEqual(result.returncode, HOOK_BLOCKING_EXIT_CODE, result.stderr)

    def test_prompt_submit_and_stop_succeed(self):
        for event in ("UserPromptSubmit", "Stop"):
            with self.subTest(event=event):
                result = self.run_hook(event, self.payload(event, prompt="hello"))
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_declared_mcp_server_answers_initialize_and_lists_tools(self):
        server = load_json(MCP_CONFIG)["mcpServers"]["tokensave"]
        process = subprocess.Popen(
            [shutil.which(server["command"]), *server["args"]],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
            cwd=self.project,
            env=self.env,
        )
        # Kill the server if it stops answering, so a hang fails the test
        # instead of the whole run.
        watchdog = threading.Timer(SMOKE_TIMEOUT_SECONDS, process.kill)
        watchdog.start()

        def send(message):
            process.stdin.write(json.dumps(message) + "\n")
            process.stdin.flush()

        def receive(request_id):
            for line in process.stdout:
                message = json.loads(line)
                if message.get("id") == request_id:
                    return message
            self.fail(f"MCP server closed stdout before answering request {request_id}")

        try:
            send({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {
                "protocolVersion": "2025-06-18", "capabilities": {},
                "clientInfo": {"name": "tokensave-plugin-test", "version": "0"}}})
            self.assertEqual(receive(1)["result"]["serverInfo"]["name"], "tokensave")
            send({"jsonrpc": "2.0", "method": "notifications/initialized"})
            send({"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
            tool_names = {tool["name"] for tool in receive(2)["result"]["tools"]}
            self.assertIn("tokensave_search", tool_names)
        finally:
            watchdog.cancel()
            process.stdin.close()
            process.stdout.close()
            process.wait(timeout=SMOKE_TIMEOUT_SECONDS)

    def test_hooks_do_not_create_files_in_the_project(self):
        self.run_hook("PreToolUse", self.payload("PreToolUse", tool_name="Grep", tool_input={"pattern": "x"}))
        self.assertEqual(list(self.project.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
