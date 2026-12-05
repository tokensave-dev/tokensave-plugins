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

Claude Code notes: on Linux, the plugin was installed, installed again (no duplicate) and uninstalled from a local marketplace in an isolated Claude Code config. Installing from the GitHub marketplace is untested. MCP and hooks are checked by `claude plugin validate --strict`, by an MCP handshake with the declared server command, and by running the hook commands against the real CLI. CI runs the hook and MCP tests on Linux and macOS (Apple Silicon) and the static tests on Windows. They are Partial because no real session has been tested and the hook commands are not yet a documented CLI interface. Upgrading from `tokensave install` requires the manual steps in the plugin README. See the [plugin's known limitations](claude-code/README.md#known-limitations).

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

TokenSave plugins are lightweight integration layers built on top of TokenSave Core.

```mermaid
flowchart TD
    A[Claude Code] --> P[Claude Code Plugin]
    B[Codex] --> Q[Codex Plugin]
    C[GitHub Copilot] --> R[Copilot Plugin]
    D[Pi] --> S[Pi Extension]
    E[Cursor] --> T[Cursor Integration]
    F[OpenCode] --> U[OpenCode Plugin]

    P --> G[Shared Integration Layer]
    Q --> G
    R --> G
    S --> G
    T --> G
    U --> G

    G --> H[TokenSave Core]
    H --> I[Repository Index]
```

All indexing, search, storage and code analysis functionality remains within TokenSave Core. Plugins are responsible only for agent-specific integration.

TokenSave is split across separate repositories:

- [`tokensave-core`](https://github.com/tokensave-dev/tokensave-core): the shared Rust engine (indexing, knowledge graph, search).
- [`tokensave-cli`](https://github.com/tokensave-dev/tokensave-cli): the `tokensave` command-line interface and MCP server.

Plugins talk to TokenSave only through the documented `tokensave` CLI commands and its MCP server. They never link against `tokensave-core` or read the index directly.

## Repository Structure

This is the target layout. Directories and files are added as each part is implemented, so some of them do not exist yet.

```text
tokensave-plugins/
├── claude-code/
├── codex/
├── copilot/
├── pi/
├── cursor/
├── opencode/
├── shared/
├── docs/
├── tests/
├── .github/
│   └── workflows/
├── CONTRIBUTING.md
├── LICENSE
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

Plugins should be tested independently and against supported versions of TokenSave Core.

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
| [TokenSave CLI](https://github.com/tokensave-dev/tokensave-cli) | `tokensave` command-line interface and MCP server |
| [TokenSave Core](https://github.com/tokensave-dev/tokensave-core) | Shared Rust engine for indexing, knowledge graphs and search |
| [TokenSave Plugins](https://github.com/tokensave-dev/tokensave-plugins) | Official agent integrations |

## License

The license will be aligned with TokenSave Core.

---

Part of the [TokenSave organization](https://github.com/tokensave-dev).

**Less tokens. More context. Better code.**
