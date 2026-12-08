# TokenSave plugin for Claude Code

A native Claude Code plugin that connects Claude Code to [TokenSave](https://github.com/tokensave-dev/tokensave-cli). It does not contain any TokenSave logic. It only tells Claude Code to:

- start the TokenSave MCP server (`tokensave serve`);
- run the TokenSave hooks that `tokensave install --agent claude` also registers:

| Event | Command | Purpose |
|---|---|---|
| `PreToolUse` (`Agent`, `Grep`, `Bash`, `Glob`) | `tokensave hook-pre-tool-use` | Suggests TokenSave tools for code searches |
| `UserPromptSubmit` | `tokensave hook-prompt-submit` | Per-prompt bookkeeping |
| `Stop` | `tokensave hook-stop` | Session summary |

Version: see [`.claude-plugin/plugin.json`](.claude-plugin/plugin.json).

## Requirements

- The `tokensave` executable on `PATH`. The plugin never downloads or installs it. See the [TokenSave installation instructions](https://github.com/tokensave-dev/tokensave-cli).
- Tested with TokenSave CLI 7.18.1 and 7.19.1, and Claude Code 2.1.337.
- A project indexed with `tokensave init`. In projects without an index the hooks allow every tool call and the MCP tools report that the project is not initialized.

## Install

If you already set up Claude Code with `tokensave install`, read [Migrating from `tokensave install`](#migrating-from-tokensave-install) first.

```text
/plugin marketplace add tokensave-dev/tokensave-plugins
/plugin install tokensave@tokensave
```

Start a new Claude Code session. `/mcp` should list `plugin:tokensave:tokensave`.

## Uninstall

```text
/plugin uninstall tokensave@tokensave
```

This removes only the plugin. The `tokensave` executable, its settings and your project indexes are kept.

## Migrating from `tokensave install`

Do not run both. Claude Code merges plugin hooks with the hooks in your settings files, so with both active every TokenSave hook runs twice and two TokenSave MCP servers start.

1. Remove the existing Claude Code integration. This keeps the executable and all indexes:

   ```bash
   tokensave uninstall --agent claude
   ```

2. Install the plugin as shown above.

To go back, uninstall the plugin and run `tokensave install --agent claude`.

The plugin does not detect or remove an existing `tokensave install` setup by itself. Automatic detection needs support in the TokenSave CLI ([tokensave-cli#1340](https://github.com/tokensave-dev/tokensave-cli/issues/1340)).

## Differences from `tokensave install`

| | `tokensave install` | Plugin |
|---|---|---|
| MCP server | `~/.claude.json`, absolute path to `tokensave` | Plugin `.mcp.json`, `tokensave` from `PATH` |
| Tool names | `mcp__tokensave__<tool>` | `mcp__plugin_tokensave_tokensave__<tool>` |
| Hooks | Written into `~/.claude/settings.json` | Shipped with the plugin |
| Always-on rules | `~/.claude/rules/tokensave.md` (about 6.9 KB on 7.18.1) | None. The MCP server's own instructions still apply |
| Tool permissions | Added to `permissions.allow` | Not set. Claude Code asks the first time each tool is used |
| Updates | `tokensave reinstall` | Claude Code plugin updates |

## Native binary (preview, not used by the plugin yet)

[`native/`](native/) holds `tokensave-claude-code`, a binary that links [tokensave-mcp](https://crates.io/crates/tokensave-mcp) so the plugin can serve TokenSave without the `tokensave` CLI. The plugin's `.mcp.json` and `hooks/hooks.json` still call the CLI. Nothing is published yet.

The binary will reach users as the npm package `@tokensave/claude-code-native` ([`shared/npm-binary`](../shared/npm-binary/README.md), [#20](https://github.com/tokensave-dev/tokensave-plugins/issues/20)). The plugin will list it in a `package.json` and lockfile, and Claude Code will install it with the plugin, so the user runs no `tokensave` command. The [`claude-code release`](../.github/workflows/claude-code-release.yml) workflow builds and publishes it. Once the package is published, the plugin switches over:

1. Add `package.json` and `package-lock.json` to the plugin root. They depend on the exact `@tokensave/claude-code-native` version.
2. Point `.mcp.json` and the hooks at `node` with `${CLAUDE_PLUGIN_ROOT}/node_modules/@tokensave/claude-code-native/launcher.js` as the first argument, and use [`native/hooks/hooks.json`](native/hooks/hooks.json).
3. Require Node.js 18 or later, with npm on `PATH`, instead of the `tokensave` CLI.

The [`npm.json`](native/npm.json) file beside `Cargo.toml` names the package. Its version is the one in `Cargo.toml`.

| Command | Does |
|---|---|
| `tokensave-claude-code serve` | Runs the MCP server over stdio |
| `tokensave-claude-code hook-pre-tool-use` | Same decision as `tokensave hook-pre-tool-use` |
| `tokensave-claude-code hook-prompt-submit` | Same as `tokensave hook-prompt-submit` |

It installs no host services, so it makes no network access: no telemetry, release checks or online vulnerability lookups.

When the plugin switches to the binary, it uses [`native/hooks/hooks.json`](native/hooks/hooks.json) instead of `hooks/hooks.json`. That file registers `PreToolUse` and `UserPromptSubmit` on `tokensave-claude-code` and **no `Stop` hook**, so the native setup starts no `tokensave` process.

### Differences from the CLI setup

| | CLI setup (`hooks/hooks.json`) | Native setup (`native/hooks/hooks.json`) |
|---|---|---|
| `PreToolUse`, `UserPromptSubmit` | `tokensave` | `tokensave-claude-code` |
| `Stop` (session receipt: cost, tokens saved, efficiency) | `tokensave hook-stop` | None. No session receipt is printed |
| Network access | Telemetry and release checks, as configured in the CLI | None |

The receipt is built from the CLI's transcript accounting, which is not part of tokensave-mcp. Users who want it can also install the CLI integration with `tokensave install --agent claude`. If accounting moves into tokensave-mcp ([tokensave-cli#1353](https://github.com/tokensave-dev/tokensave-cli/issues/1353)), the native setup can add the `Stop` hook again.

### Known limitations of the native binary

`serve` is minimal. It opens the index of the project that owns the working directory. If there is none, it serves with no default project, and every tool call must pass `graph_root`. It never initializes or indexes a repository. Compared with `tokensave serve`, it lacks:

- **Project fallbacks.** No linked-worktree counterpart, no projects registered in the global registry, and no MCP `initialize` roots. A session started outside an indexed project gets no default project, where `tokensave serve` would often find one. With no default project, the server also gets no list of registered projects to suggest.
- **`auto_init`.** It does not initialize an uninitialized repository, even when the TokenSave config allows it.
- **Server controls.** It ignores `TOKENSAVE_DISABLE_SERVER` / `DISABLE_TOKENSAVE`, `disabled_tool_areas`, the opt-in filesystem watcher, `--path`, `--timings` and the idle timeout.
- **Process bookkeeping.** No orphaned-parent watcher, no entry in the server registry (`tokensave servers`), no memory samples and no profiler.
- **No session receipt.** The session summary needs session receipts and token accounting, which stay in the CLI. The binary has no `hook-stop`, and the native setup registers no `Stop` hook (see above).

Except for the session receipt, these gaps close when tokensave-mcp ships the serve startup from the CLI ([tokensave-mcp#8](https://github.com/tokensave-dev/tokensave-mcp/issues/8)). Then `native/src/serve.rs` is replaced by a call to `tokensave_mcp::serve::run`.

Build and test it from `native/`. Build output goes to the repository's `target/`, outside the plugin directory, and tests run in a sandbox home under it:

```bash
cd claude-code/native
cargo build --locked --release   # target/release/tokensave-claude-code
cargo test --locked
```

## Known limitations

- **Hidden CLI commands.** The hook subcommands are hidden in `tokensave --help` and are not yet a documented, stable interface. A change in the CLI could break the hooks. Tracked in [tokensave-cli#1340](https://github.com/tokensave-dev/tokensave-cli/issues/1340).
- **No always-on rules.** Claude Code plugins cannot add files to `~/.claude/rules/`. The guidance from the rules file (such as preferring TokenSave over Explore agents) is not loaded. The rules text also names tools as `mcp__tokensave__*`, which does not match the plugin's tool names.
- **No automatic migration.** See [Migrating from `tokensave install`](#migrating-from-tokensave-install).
- **No pre-approved tool permissions.** The plugin adds no permission rules, so Claude Code asks before each TokenSave tool is first used.
- **`claude_hooks = false`** in the TokenSave config is applied only by `tokensave install`, so it does not disable the plugin's hooks. Disable the plugin instead.
- **Windows** is untested. TokenSave 7.19.1 publishes no Windows release asset, so CI runs only the static tests there.
- **Real Claude Code sessions** have not been tested yet. Verified on Linux so far: `claude plugin validate --strict`; install, repeat install and uninstall from a local marketplace in an isolated Claude Code config; an MCP handshake with `tokensave serve`; and the hook commands run against the real CLI. CI also runs the hook and MCP tests on macOS (Apple Silicon). Installing from the GitHub marketplace is untested.

## Development

```bash
claude --plugin-dir ./claude-code          # load the plugin from this checkout
claude plugin validate --strict ./claude-code
python3 -m unittest discover -s tests/claude-code -p 'test_*.py' -v
```

See [`tests/README.md`](../tests/README.md) for what each test level covers.
