# AGENTS.md — Cursor Plugin

## Scope

This directory contains the official TokenSave plugin for Cursor.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://cursor.com/docs/plugins
- https://cursor.com/docs/mcp
- https://cursor.com/docs/hooks

Verify current Cursor plugin specifications before implementing changes.

## Responsibilities

- Native Cursor plugin registration.
- Marketplace distribution.
- MCP server integration.
- Supported lifecycle hooks.
- TokenSave-specific rules and skills.
- Workspace repository detection.
- Repository initialization and synchronization.

## Implementation Rules

- Prefer Cursor's native plugin mechanism.
- Use officially supported plugin manifests.
- Prefer native MCP registration.
- Use plugin-scoped rules and skills.
- Never overwrite existing Cursor rules.
- Never modify user settings unnecessarily.
- Respect workspace trust and execution permissions.
- Respect enterprise-managed configuration.
- Do not assume that Cursor and Visual Studio Code expose identical APIs.
- Do not introduce a separate VS Code extension unless required.
- Support multi-root workspaces where possible.
- Keep integrations isolated between workspaces.

## Remote Environments

Evaluate the following environments independently:

- Local workspaces.
- Remote SSH workspaces.
- Development containers.
- Cursor CLI.
- Cursor cloud agents.

The TokenSave executable and repository index must be accessible from the environment in which the integration executes.

Do not assume that a locally installed TokenSave executable is available remotely.

## Search Integration

Prefer TokenSave tools for indexed repositories.

Only enforce search restrictions through documented Cursor mechanisms.

Do not interfere with standard editor functionality or legitimate file operations.

## Testing

Validate:

- Native plugin installation.
- Plugin manifest.
- MCP server discovery.
- Rules and skills discovery.
- Supported hook execution.
- Workspace isolation.
- Multi-root workspaces.
- Remote environment behavior.
- Existing user configuration preservation.
- Plugin upgrades and removal.
- Cross-platform compatibility.

## Release Requirements

Maintain independent semantic versioning.

Document supported Cursor versions and execution environments.

Verify marketplace requirements before publication.

## Non-Goals

Do not implement an independent code completion engine.

Do not modify Cursor internals.

Do not duplicate TokenSave Core functionality.