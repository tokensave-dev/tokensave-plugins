# AGENTS.md — Codex Plugin

## Scope

This directory contains the official TokenSave plugin for OpenAI Codex.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://developers.openai.com/plugins/build/plugins
- https://developers.openai.com/plugins/concepts/plugins
- https://developers.openai.com/codex/

Verify current plugin specifications before implementing changes.

## Responsibilities

- Native Codex plugin registration.
- MCP server integration.
- Lifecycle hooks.
- TokenSave-specific skills.
- Repository initialization and synchronization.
- Marketplace distribution.
- Migration from legacy integrations.

## Implementation Rules

- Use the official Codex plugin manifest format.
- Prefer native plugin mechanisms over modifications to `config.toml`.
- Respect Codex sandbox restrictions.
- Respect user approval policies.
- Respect hook trust and approval requirements.
- Never bypass Codex security mechanisms.
- Do not assume unrestricted filesystem or network access.
- Do not assume the TokenSave executable is available in every execution environment.
- Support local CLI environments first.
- Evaluate cloud and remote execution environments independently.
- Do not duplicate MCP registrations.
- Keep plugin configuration portable.

## Search Integration

Prefer TokenSave tools for indexed repository exploration.

Do not interfere with legitimate filesystem operations.

Only enforce search restrictions through officially supported mechanisms.

Provide appropriate fallbacks when TokenSave is unavailable.

## Testing

Validate:

- Plugin manifest.
- Plugin installation and removal.
- MCP server discovery.
- Hook approval and execution.
- Sandbox compatibility.
- Restricted filesystem access.
- Offline execution.
- Missing TokenSave executable.
- Git worktree compatibility.
- Legacy configuration migration.
- Duplicate integration prevention.
- Cross-platform execution.

## Release Requirements

Maintain independent semantic versioning.

Document supported Codex and TokenSave Core versions.

Explicitly document differences between local and remote execution environments.

## Non-Goals

Do not modify Codex internals.

Do not bypass sandbox or approval mechanisms.

Do not duplicate TokenSave Core functionality.