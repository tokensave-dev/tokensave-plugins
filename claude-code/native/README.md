# TokenSave native preview for Claude Code

Use this marketplace plugin to run the TokenSave server and hooks without the TokenSave CLI. The preview adds the `/tokensave-native:code-exploration` skill and registers `PreToolUse` for `Agent`, `Grep`, `Bash`, and `Glob`, plus `UserPromptSubmit` for prompt bookkeeping. The version is in [the manifest](.claude-plugin/plugin.json).

## Install

Use Claude Code 2.1.354 and the Rust toolchain pinned in [`rust-toolchain.toml`](rust-toolchain.toml). Building also requires a C/C++ toolchain and CMake. The preview targets Linux, macOS, and Windows.

From a clone of the plugins repository:

```sh
cd claude-code/native
cargo install --path . --locked
cd ../..
claude plugin marketplace add .
claude plugin install tokensave-native@tokensave
```

Ensure the Cargo bin directory is on the `PATH` Claude Code inherits. Check with `tokensave-claude-code --version`. Start Claude Code from the project directory and accept the normal workspace trust prompt for a workspace you trust. `/mcp` should show `plugin:tokensave-native:tokensave`, and `/hooks` lists the plugin's hooks. If the server is unavailable, check the executable and `PATH` and reload the plugin.

Use a single TokenSave integration. If `tokensave@tokensave` is active, disable it before installing the preview. If `tokensave install --agent claude` previously set up the integration, follow the [legacy migration guide](../README.md#migrating-from-tokensave-install) before enabling the preview. Claude Code merges configured and plugin components, so running both setups can register duplicate hooks and servers.

## Indexing

The server uses the shared `tokensave-mcp` startup code. It discovers existing indexes, supports linked worktree fallbacks, and follows TokenSave's watcher and server opt-out settings. To create an index, ask Claude Code to call `tokensave_init` with the project path from a session in that Git worktree. TokenSave authorizes the target against the workspace. Write tools are subject to Claude Code's tool approvals. Startup never creates a new index. After initializing, pass `graph_root` or restart the session to discover the new index.

The preview has no `Stop` hook or session receipt. Receipt support depends on [tokensave-cli#1353](https://github.com/tokensave-dev/tokensave-cli/issues/1353). The native binary is installed separately while first-time npm distribution is pending under [#20](https://github.com/tokensave-dev/tokensave-plugins/issues/20). Local Claude Code command-line installation has been verified on Linux. Account-connected sessions and desktop support remain unverified.

## Update or remove

To update from a local marketplace, update your clone, rebuild the binary with `cargo install --path . --locked`, and start a new Claude Code session. To remove the plugin, run `claude plugin uninstall tokensave-native@tokensave`. You can remove the binary with `cargo uninstall tokensave-claude-code`. The plugin manager and Cargo leave TokenSave's existing project indexes in place. To switch back, re-enable the previous integration after removing the preview.
