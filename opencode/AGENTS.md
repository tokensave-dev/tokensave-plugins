# AGENTS.md — OpenCode Plugin

## Scope

This directory contains the official TokenSave plugin for OpenCode.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://opencode.ai/docs/plugins/
- https://opencode.ai/docs/config/
- https://opencode.ai/docs/mcp-servers/

Verify the current OpenCode plugin API before implementing changes.

## Technology

- TypeScript.
- OpenCode's official plugin API.
- NPM packaging where appropriate.

## Responsibilities

- Native OpenCode plugin registration.
- MCP server integration.
- Lifecycle event handling.
- Repository onboarding.
- Repository synchronization.
- TokenSave-specific tool integration.
- Plugin packaging and distribution.

## Implementation Rules

- Enable strict TypeScript checking.
- Use the official OpenCode plugin SDK where required.
- Prefer documented plugin events and interfaces.
- Avoid undocumented internal APIs.
- Preserve existing OpenCode configuration.
- Respect tool permission settings.
- Do not automatically grant additional permissions.
- Respect user-defined MCP servers and plugins.
- Avoid overriding existing tools unnecessarily.
- Use asynchronous process execution.
- Handle concurrent sessions safely.
- Prevent recursive event execution.
- Validate all external input.
- Clean up resources when the plugin is unloaded.

## Configuration

- Prefer native OpenCode plugin configuration.
- Preserve unrelated configuration entries.
- Respect global and repository-level configuration precedence.
- Avoid duplicate MCP registration.
- Do not introduce settings already provided by TokenSave Core.

## Packaging

- Publish only required runtime files.
- Keep dependencies minimal.
- Validate dependency compatibility.
- Do not bundle TokenSave binaries.
- Do not silently install additional executables.

## Testing

Validate:

- TypeScript compilation.
- Plugin registration.
- Lifecycle events.
- MCP tool availability.
- Tool permission enforcement.
- Plugin configuration precedence.
- Concurrent sessions.
- Git worktrees.
- Missing TokenSave executable.
- Package installation and removal.
- Cross-platform compatibility.

## Release Requirements

Maintain independent semantic versioning.

Document supported OpenCode and TokenSave Core versions.

Validate published package contents.

## Non-Goals

Do not implement a separate OpenCode client.

Do not override provider configurations.

Do not duplicate TokenSave Core functionality.