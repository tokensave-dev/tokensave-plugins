# AGENTS.md — Claude Code Plugin

## Scope

This directory contains the official TokenSave plugin for Claude Code.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://code.claude.com/docs/en/plugins
- https://code.claude.com/docs/en/plugins-reference
- https://code.claude.com/docs/en/hooks

Verify current plugin specifications before implementing changes.

## Responsibilities

- Native Claude Code plugin registration.
- Marketplace distribution.
- MCP server integration.
- Lifecycle hooks.
- TokenSave-specific skills.
- Search tool enforcement.
- Repository initialization and synchronization.
- Migration from legacy `tokensave install` integrations.

## Implementation Rules

- Use the official Claude Code plugin manifest.
- Prefer declarative configuration over custom scripts.
- Use plugin-relative paths rather than absolute paths.
- Use officially supported hook events and input schemas.
- Keep MCP registration within the native plugin mechanism.
- Do not directly modify global Claude Code settings.
- Do not overwrite existing user-defined skills or hooks.
- Do not automatically install the TokenSave executable.
- Prevent duplicate MCP registrations and hook execution.

## Search Integration

Prefer `tokensave_search` when the repository is indexed.

Only intercept supported search operations when TokenSave can provide equivalent functionality.

Allow fallback searches when TokenSave is unavailable, the repository is excluded or the operation requires capabilities outside TokenSave's scope.

## Testing

Validate:

- Plugin manifest.
- Marketplace installation.
- Plugin enablement and disablement.
- MCP server discovery.
- Hook input and output formats.
- Session lifecycle behavior.
- Search enforcement and fallback.
- Migration from legacy integrations.
- Plugin updates and uninstallation.
- Linux, macOS and Windows compatibility.

Run `cargo audit --deny unsound --deny yanked` from `claude-code/native`
when changing native dependencies. The Linux native CI job enforces this policy.

## Release Requirements

Maintain independent semantic versioning.

Document supported Claude Code and TokenSave Core versions.

Never publish a plugin that has not passed the required validation.

## Non-Goals

Do not implement indexing, parsing, storage or search algorithms in this directory.

Do not introduce a custom plugin manager.
