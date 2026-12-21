# Changelog

All notable changes to this repository are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Each plugin follows [Semantic Versioning](https://semver.org/) independently and
is released with a `<plugin>/vX.Y.Z` tag (see [AGENTS.md](AGENTS.md#versioning)).
A released plugin gets its own section, titled with the plugin and its version,
for example `## [claude-code 0.1.0] - 2026-12-20`.

## [Unreleased]

No plugin has been released yet. The changes below are on `main`.

### Added

- **Claude Code native preview.** Install `tokensave-native@tokensave` to use
  the native MCP server, hooks, and code exploration skill. The separately
  installed Rust binary uses the shared MCP startup code for worktrees,
  watcher settings, and explicit repository lifecycle tools. See the
  [native preview setup](claude-code/native/README.md).

- **OpenCode search guardrail plugin (preview, `opencode` 0.1.0).**
  `opencode/tokensave-guardrail.ts` blocks native `grep`, `glob`, `bash`
  (OpenCode 1) and `shell` (OpenCode 2) calls that look like code-symbol
  searches, with the redirect the TokenSave CLI decides through
  `tokensave hook-opencode-pre-tool-use`. One default export serves OpenCode 2
  (`setup`) and OpenCode 1.18.29 and newer (`server`). It needs no packages,
  runs `tokensave` from `PATH` without a shell, probes the command once and
  fails open when TokenSave is missing, too old or slow. Install by copying the
  file into an OpenCode plugin directory; the MCP server and rules still come
  from `tokensave install --agent opencode`. Requires a TokenSave CLI with the
  hook command (tokensave-cli#1447). Tested in a real OpenCode 2.5.1 session
  on macOS; OpenCode 1 is tested against the plugin contract only.
  See the [plugin README](opencode/README.md).
- **Claude Code plugin (preview, `claude-code` 0.1.0).** A native Claude Code
  plugin that starts the TokenSave MCP server (`tokensave serve`) and registers
  the same search-guidance hooks as `tokensave install --agent claude`. Claude
  Code installs, enables, disables and removes it itself:
  `/plugin marketplace add tokensave-dev/tokensave-plugins`, then
  `/plugin install tokensave@tokensave`. Requires the `tokensave` CLI on `PATH`;
  tested with TokenSave 7.18.1 and 7.19.1 and Claude Code 2.1.337. Remove an
  existing `tokensave install` setup first (`tokensave uninstall --agent
  claude`). See the [plugin README](claude-code/README.md) for limitations.
  ([#9](https://github.com/tokensave-dev/tokensave-plugins/pull/9))
- **Native binary for the Claude Code plugin (preview, not distributed yet).**
  `claude-code/native` builds `tokensave-claude-code`, which links
  `tokensave-mcp` directly to serve MCP and run the hooks without calling the
  `tokensave` CLI. The plugin still calls the CLI until the binary has a
  distribution channel.
  ([#11](https://github.com/tokensave-dev/tokensave-plugins/pull/11))
- **Native hook configuration without a `Stop` hook.**
  `claude-code/native/hooks/hooks.json` is the hook setup the plugin uses once
  it switches to `tokensave-claude-code`. It registers `PreToolUse` and
  `UserPromptSubmit` on the native binary and no `Stop` hook, so it starts no
  `tokensave` process and prints no session receipt. The README lists the
  missing receipt among the differences from the CLI setup.
  ([#12](https://github.com/tokensave-dev/tokensave-plugins/issues/12))

- **npm distribution for the native binaries.** `shared/npm-binary` packs a
  plugin's native binary as one npm package per platform, plus a main package
  whose launcher starts the right binary. A plugin that depends on the main
  package gets the binary through its agent's plugin installation, so the user
  installs nothing by hand. The `claude-code release` workflow builds
  `tokensave-claude-code` for Linux (x64, arm64), macOS (x64, arm64) and
  Windows (x64) and publishes `@tokensave/claude-code-native`. Nothing has been
  published yet, and the plugin still calls the `tokensave` CLI.
  ([#20](https://github.com/tokensave-dev/tokensave-plugins/issues/20))

### Changed

- The native Claude Code binary uses TokenSave MCP 0.2.7 and Core 0.1.9.

- The README describes the split between `tokensave-core` (engine) and
  `tokensave-cli` (command and MCP server), and lists release tags for every
  planned plugin.
  ([#7](https://github.com/tokensave-dev/tokensave-plugins/pull/7))
- Links point to the canonical CLI repository, `tokensave-dev/tokensave-cli`.
  ([#6](https://github.com/tokensave-dev/tokensave-plugins/pull/6))

### Security

- Update the native Claude Code binary to `serde_json` 1.0.157 for
  RUSTSEC-2026-0649, RUSTSEC-2026-0650 and RUSTSEC-2026-0659. Replace the yanked
  Serde 1.0.229 packages with 1.0.228. CI now audits the native lockfile for
  vulnerabilities, unsound dependencies and yanked versions.
  ([tokensave-cli#1410](https://github.com/tokensave-dev/tokensave-cli/issues/1410))
