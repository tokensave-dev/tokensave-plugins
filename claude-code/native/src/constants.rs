//! Command names and messages of the `tokensave-claude-code` binary.

/// Runs the MCP server over stdio.
pub const CMD_SERVE: &str = "serve";
/// Claude Code `PreToolUse` hook: search guidance and the native-search fallback.
pub const CMD_HOOK_PRE_TOOL_USE: &str = "hook-pre-tool-use";
/// Claude Code `UserPromptSubmit` hook: resets the per-prompt counter.
pub const CMD_HOOK_PROMPT_SUBMIT: &str = "hook-prompt-submit";
pub const FLAG_VERSION: &str = "--version";
pub const FLAG_HELP: &str = "--help";

/// Exit status for an unknown command or missing arguments.
pub const EXIT_USAGE: i32 = 2;
/// Exit status when the server could not start or failed while running.
pub const EXIT_FAILURE: i32 = 1;

/// Prefix of every diagnostic line. Diagnostics go to stderr only: stdout
/// carries JSON-RPC in `serve` and the hook response in the hooks.
pub const LOG_PREFIX: &str = "[tokensave-claude-code]";

pub const USAGE: &str = "\
Usage: tokensave-claude-code <command>

Commands:
  serve                 Run the TokenSave MCP server over stdio
  hook-pre-tool-use     Claude Code PreToolUse hook (reads the event from stdin)
  hook-prompt-submit    Claude Code UserPromptSubmit hook

Options:
  --version             Print the version
  --help                Print this help";
