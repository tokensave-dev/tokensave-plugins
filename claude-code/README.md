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

## Native preview

[`tokensave-native@tokensave`](native/README.md) is a separate marketplace entry for the Rust server, search guidance hooks, and code exploration skill. It uses `tokensave-mcp` directly. Build and install its native executable separately while npm distribution is pending. Use one TokenSave integration at a time.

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
