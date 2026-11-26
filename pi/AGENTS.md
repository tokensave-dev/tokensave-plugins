# AGENTS.md — Pi Extension

## Scope

This directory contains the official TokenSave extension for the Pi coding agent.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://docs.pi.dev/latest/extensions
- https://docs.pi.dev/latest/packages

Verify the current Pi extension API before implementing changes.

## Technology

- TypeScript.
- Pi's official extension API.
- Native Pi package distribution.
- NPM packaging where appropriate.

## Responsibilities

- Native Pi extension registration.
- TokenSave tool discovery.
- MCP integration where supported.
- Session lifecycle integration.
- Repository initialization and synchronization.
- TokenSave-specific instructions.
- Extension packaging and distribution.

## Implementation Rules

- Enable strict TypeScript checking.
- Use the official Pi extension API.
- Prefer typed interfaces over loosely typed objects.
- Avoid `any` unless explicitly justified.
- Validate external input at runtime.
- Use asynchronous APIs for process execution and filesystem operations.
- Never block the interactive terminal unnecessarily.
- Register tools through documented Pi interfaces.
- Prefer native MCP support where available.
- Do not create a custom MCP bridge unless required.
- Do not silently override existing Pi tools or extensions.
- Avoid unnecessary runtime dependencies.
- Handle extension reloads safely.
- Clean up resources when a session ends or the extension is unloaded.

## Packaging

- Declare extension entry points using the supported Pi package format.
- Keep package contents minimal.
- Exclude development-only files from published packages.
- Avoid bundling TokenSave binaries.
- Document the required TokenSave CLI version.
- Never run unapproved binary installation scripts during package installation.

## Testing

Validate:

- TypeScript compilation.
- Extension registration.
- Tool discovery.
- Session lifecycle events.
- Extension reload behavior.
- Package installation and removal.
- Missing TokenSave executable.
- Concurrent sessions.
- Git worktree compatibility.
- Cross-platform process execution.

## Release Requirements

Maintain independent semantic versioning.

Document supported Pi API and TokenSave Core versions.

Validate package contents before publication.

## Non-Goals

Do not implement a separate indexing engine.

Do not replace Pi's native extension manager.

Do not duplicate TokenSave Core functionality.