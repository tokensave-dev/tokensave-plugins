# npm-binary

Distributes a plugin's native binary through npm. The user then runs no `tokensave` command by hand to get it ([#20](https://github.com/tokensave-dev/tokensave-plugins/issues/20)).

## Why npm

A plugin can name only one command for its MCP server and hooks. Agents such as Claude Code have no per-platform field, and on Windows, exec-form commands need a real `.exe`. So the plugin cannot point at the right binary directly. npm can choose it:

- Each platform gets a package, `<name>-<os>-<cpu>`, that holds only that platform's binary. Its `os` and `cpu` fields tell npm to install it only there.
- The main package, `<name>`, lists every platform package as an exact-version optional dependency and holds `launcher.js`.

The plugin depends on the main package. Its MCP server and hooks run `node <plugin root>/node_modules/<name>/launcher.js <arguments>`. The launcher finds the installed platform package and starts its binary. Arguments, stdin, stdout, stderr, the exit status and termination signals pass through unchanged.

Claude Code installs a plugin's npm dependencies by itself when it installs or updates the plugin. It uses the plugin's lockfile, takes registry packages only and runs no install scripts. So the binary arrives through the agent's own plugin installation, and nothing downloads it at run time. Codex, Copilot CLI, OpenCode and Pi also run on Node.js. Each agent's plugin must still check against that agent's documentation how it installs dependencies.

```mermaid
flowchart LR
    Agent["Agent (MCP server or hook)"] -->|"node launcher.js serve"| Launcher["main package: launcher.js"]
    Launcher -->|"process.platform, process.arch"| Platform["platform package: bin/&lt;binary&gt;"]
    Platform --> Binary["native binary (tokensave-mcp)"]
```

## Files

| File | Purpose |
|---|---|
| [`platforms.js`](platforms.js) | Supported platforms. The single source for the launcher, `pack.js` and the release build matrix |
| [`launcher.js`](launcher.js) | Copied into the main package. Resolves and starts the binary |
| [`pack.js`](pack.js) | Writes the platform packages and the main package from built binaries |

A plugin that uses it adds an npm config beside its binary's `Cargo.toml`, for example [`claude-code/native/npm.json`](../../claude-code/native/npm.json):

| Field | Meaning |
|---|---|
| `name` | Main package name. Platform packages add `-<os>-<cpu>` |
| `binary` | Binary file name without `.exe`. Must match the Cargo `[[bin]]` name |
| `description`, `license`, `repository` | Copied into every package |

The version always comes from the `Cargo.toml`.

```bash
node shared/npm-binary/pack.js --config claude-code/native/npm.json \
  --cargo-toml claude-code/native/Cargo.toml \
  --binaries <dir with <os>-<cpu>/<binary>[.exe]> --out <empty dir>
```

The release workflow ([`claude-code-release.yml`](../../.github/workflows/claude-code-release.yml)) builds every platform, runs `pack.js` and publishes the platform packages before the main package.

## Launcher behaviour

- Writes nothing to stdout, which carries MCP JSON-RPC or the hook response.
- On failure it prints one line starting with `[tokensave-native]` to stderr and exits with status 1. It never uses 2, which Claude Code reads as "block this tool call". Failures include an unsupported platform, a missing platform package and a missing binary.
- If npm dropped the binary's executable bit, it sets it again. The agent installs dependencies with install scripts disabled, so no `postinstall` step can do this.

## Requirements and limitations

- Node.js 18 or later, and npm on `PATH` when the agent installs the plugin.
- Platforms: Linux x64 and arm64 (glibc 2.35 or later, built on Ubuntu 22.04), macOS x64 and arm64, Windows x64. Windows arm64 and musl-based Linux are not built yet.
- Each hook call starts Node.js before the binary, which adds its startup time.

## Tests

```bash
node --test tests/shared/npm-binary.test.js
```
