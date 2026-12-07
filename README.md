# TokenSave Plugins

Official native plugins and integrations for [TokenSave](https://github.com/tokensave-dev/tokensave-cli), designed to bring token-efficient code intelligence to AI coding agents.

## Overview

TokenSave Plugins provides a unified collection of native integrations for AI coding agents, allowing users to install, configure, update and remove TokenSave integrations through their agent's native plugin management system.

The goal is to make TokenSave integration seamless, reliable and transparent without requiring direct modifications to agent configuration files.

## Supported Agents

| Agent | Integration | Status |
|---|---|---|
| Claude Code | Native plugin | Preview ([details](claude-code/README.md)) |
| OpenAI Codex | Native plugin | Planned |
| GitHub Copilot CLI | Native plugin | Planned |
| Pi | Native extension | Planned |
| Cursor | Native integration | Planned |
| OpenCode | Native plugin | Planned |

### Compatibility matrix

Statuses: Supported, Partial, Unsupported, Untested, Broken. "Supported" is used only where an automated or manual check backs it.

| Agent | Plugin version | TokenSave CLI | Agent version | Install / uninstall | MCP | Hooks | Rules | Auto-init | Upgrade from `tokensave install` | Linux | macOS | Windows | Automated tests | Real session |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Claude Code | 0.1.0 | 7.18.1, 7.19.1 | 2.1.337 | Partial | Partial | Partial | Unsupported | Unsupported | Partial (manual) | Partial | Partial | Untested | Static, validate, hook smoke | Untested |

Claude Code notes: on Linux, the plugin was installed, installed again (no duplicate) and uninstalled from a local marketplace in an isolated Claude Code config. Installing from the GitHub marketplace is untested. MCP and hooks are checked by `claude plugin validate --strict`, by an MCP handshake with the declared server command, and by running the hook commands against the real CLI. CI runs the hook and MCP tests on Linux and macOS (Apple Silicon), runs the static tests on Windows, and builds and tests the preview native binary (`claude-code/native/`) on Linux, macOS and Windows (the plugin itself still invokes the CLI). They are Partial because no real session has been tested and the hook commands are not yet a documented CLI interface. Upgrading from `tokensave install` requires the manual steps in the plugin README. See the [plugin's known limitations](claude-code/README.md#known-limitations).

## Features

- Native plugin installation and management.
- Automatic MCP server configuration.
- Agent-specific lifecycle hooks.
- Token-efficient repository search.
- Repository initialization and synchronization.
- Automatic detection of unindexed repositories.
- TokenSave CLI version and compatibility checks.
- Shared integration logic across supported agents.
- Cross-platform support for Linux, macOS and Windows.
- Clean installation and uninstallation.

## Architecture

TokenSave is split into modular repositories so indexing, MCP serving and agent-specific packaging evolve independently:

- [`tokensave-core`](https://github.com/tokensave-dev/tokensave-core): the shared Rust engine for indexing, code graph queries and context assembly.
- [`tokensave-mcp`](https://github.com/tokensave-dev/tokensave-mcp): the shared Rust MCP server and agent hooks crate, built on `tokensave-core` and reused by both `tokensave-cli` and native plugin binaries.
- [`tokensave-cli`](https://github.com/tokensave-dev/tokensave-cli): the `tokensave` command-line interface (repository initialization, indexing, management, `tokensave serve`, hooks and legacy `tokensave install`), built on `tokensave-mcp` and `tokensave-core`.
- [`tokensave-plugins`](https://github.com/tokensave-dev/tokensave-plugins) (this repository): native agent plugins and marketplace metadata.

```mermaid
flowchart TD
    subgraph Agents["AI Coding Agents"]
        CC["Claude Code"]
        Other["Codex, Copilot, Pi, Cursor, OpenCode (planned)"]
    end

    subgraph Plugins["tokensave-plugins"]
        CCP["Claude Code Plugin (manifest, .mcp.json, hooks)"]
        CCN["tokensave-claude-code (native binary, preview)"]
        OP["Other Agent Plugins (planned)"]
    end

    subgraph Stack["TokenSave Stack"]
        CLI["tokensave-cli (CLI, init/sync, serve, hooks)"]
        MCP["tokensave-mcp (MCP server and agent hooks)"]
        Core["tokensave-core (indexing, code graph, search)"]
    end

    Idx[("Repository Index (.tokensave/)")]

    CC --> CCP
    Other -.-> OP

    CCP -->|"current: CLI on PATH"| CLI
    CCP -.->|"planned: once distributed"| CCN
    OP -.-> CLI
    OP -.-> MCP

    CLI --> MCP
    CLI --> Core
    CCN --> MCP
    MCP --> Core
    Core --> Idx
```

Plugins integrate with TokenSave in two ways:

1. **CLI-backed declarative plugins (current):** The Claude Code plugin registers the agent's native `.mcp.json` and `hooks/hooks.json` to invoke `tokensave serve` and `tokensave hook-*` from `PATH`. No runtime code lives in the plugin itself.
2. **Native plugin binaries linked against `tokensave-mcp` (preview):** [`claude-code/native/`](claude-code/native/) builds `tokensave-claude-code`, a thin Rust binary that links [`tokensave-mcp`](https://github.com/tokensave-dev/tokensave-mcp) directly (selecting `tokensave-core`'s `full` language tier so startup can re-extract changed files) to serve MCP and run hooks without requiring the `tokensave` CLI at runtime. It installs no host services, so it makes no network access. The Claude Code plugin still calls the CLI until binary distribution and shared `serve` startup ([tokensave-mcp#8](https://github.com/tokensave-dev/tokensave-mcp/issues/8)) are in place.

All indexing, parsing, search, storage, MCP protocol handling and hook decision logic remains in `tokensave-core` and `tokensave-mcp`. Plugins handle agent-specific manifests, wiring, packaging and lifecycle integration, and never reimplement engine logic or read the repository index directly.

`shared/` is reserved for cross-agent utilities once multiple plugins share concrete needs; declarative plugins are not forced through a shared runtime layer.

## Repository Structure

Current repository layout (`shared/` and agent folders other than `claude-code/` currently hold only their `AGENTS.md` guidelines until those parts are implemented):

```text
tokensave-plugins/
├── .claude-plugin/
│   └── marketplace.json          # Claude Code marketplace manifest
├── .github/
│   └── workflows/
│       └── claude-code.yml       # Static, native binary, validation and CLI smoke CI
├── claude-code/
│   ├── .claude-plugin/
│   │   └── plugin.json           # Claude Code plugin manifest
│   ├── .mcp.json                 # MCP server declaration (`tokensave serve`)
│   ├── hooks/
│   │   └── hooks.json            # Lifecycle hooks (`tokensave hook-*`)
│   ├── native/                   # Preview Rust binary (`tokensave-claude-code`) linking `tokensave-mcp`
│   ├── AGENTS.md
│   └── README.md
├── codex/                        # Planned
├── copilot/                      # Planned
├── cursor/                       # Planned
├── opencode/                     # Planned
├── pi/                           # Planned
├── shared/                       # Reserved for shared cross-agent utilities
├── tests/
│   ├── claude-code/              # Static, validation and CLI smoke tests (Python stdlib unittest)
│   └── README.md
├── AGENTS.md
├── CHANGELOG.md
└── README.md
```

## Installation

### Prerequisites

- A compatible version of TokenSave CLI.
- A supported AI coding agent.
- Git.

Install TokenSave by following the instructions in the [TokenSave repository](https://github.com/tokensave-dev/tokensave-cli).

Verify your installation:

```bash
tokensave --version
```

### Agent Plugins

- [Claude Code](claude-code/README.md) (preview)

Instructions for other agents will be added as each plugin becomes available.

Until native plugins are released, agent integrations are installed by the TokenSave CLI itself through `tokensave install`. Existing users can keep using it.

## Design Principles

- **Native-first:** Prefer the agent's official plugin and extension mechanisms.
- **Lightweight:** Avoid duplicating functionality already implemented in TokenSave Core.
- **Transparent:** Never silently modify user configuration or install additional dependencies.
- **Cross-platform:** Support all platforms supported by TokenSave Core wherever possible.
- **Backward-compatible:** Preserve compatibility with existing TokenSave installations.
- **Modular:** Allow plugins to evolve and be released independently.
- **Secure by design:** Minimize permissions and require explicit consent for potentially intrusive operations.
- **Idempotent:** Prevent duplicate hooks, MCP registrations and configuration entries.

## Versioning

Each plugin follows [Semantic Versioning](https://semver.org/) independently of TokenSave Core.

Release tags follow this convention:

```text
claude-code/v1.0.0
codex/v1.0.0
copilot/v1.0.0
pi/v1.0.0
cursor/v1.0.0
opencode/v1.0.0
```

Each plugin release will document its supported TokenSave CLI versions and agent compatibility requirements.

## Testing

Plugins are tested independently and against supported versions of the TokenSave CLI and `tokensave-mcp`. See [`tests/README.md`](tests/README.md) for the test levels and commands:

- Declarative plugin tests live under `tests/<agent>/` and use Python's standard library `unittest` (static contract checks, agent validator checks and real CLI smoke tests).
- The preview Claude Code native binary has its own Rust integration tests in [`claude-code/native/tests/`](claude-code/native/tests/), run with `cargo test --locked` from `claude-code/native/`.

Testing should cover:

- Installation, upgrades and uninstallation.
- MCP server registration.
- Agent lifecycle hooks.
- Repository initialization and synchronization.
- CLI compatibility.
- Migration from traditional TokenSave integrations.
- Duplicate integration prevention.
- Cross-platform behavior.

## Roadmap

- [ ] Define shared plugin integration contracts.
- [ ] Implement the Claude Code plugin (preview available).
- [ ] Implement the Codex plugin.
- [ ] Implement the GitHub Copilot CLI plugin.
- [ ] Implement the Pi extension.
- [ ] Implement the Cursor integration.
- [ ] Implement the OpenCode plugin.
- [ ] Add automated cross-platform integration tests.
- [ ] Establish independent plugin release pipelines.
- [ ] Publish plugins to official agent marketplaces.
- [ ] Document migration from traditional installations.

## Contributing

Contributions are welcome!

Whether you want to implement a new plugin, improve an existing integration, report a bug or contribute documentation, your help is appreciated.

Before submitting a pull request:

1. Check existing issues and pull requests.
2. Open an issue to discuss significant architectural changes.
3. Follow the agent's official plugin development guidelines.
4. Keep integration-specific logic separate from shared functionality.
5. Include appropriate tests and documentation.
6. Ensure compatibility with supported TokenSave versions.

New agent integrations are particularly welcome.

## Related Projects

| Project | Description |
|---|---|
| [TokenSave Core](https://github.com/tokensave-dev/tokensave-core) | Shared Rust engine for indexing, code graph queries and context assembly |
| [TokenSave MCP](https://github.com/tokensave-dev/tokensave-mcp) | Shared Rust MCP server and agent hooks used by the CLI and native plugins |
| [TokenSave CLI](https://github.com/tokensave-dev/tokensave-cli) | `tokensave` command-line interface (indexing, management, MCP serving and legacy `tokensave install`) |
| [TokenSave Plugins](https://github.com/tokensave-dev/tokensave-plugins) | Official native agent integrations and marketplace |

## License

The license will be aligned with TokenSave Core.

---

Part of the [TokenSave organization](https://github.com/tokensave-dev).

**Less tokens. More context. Better code.**
