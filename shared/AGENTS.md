# AGENTS.md — Shared Integration Layer

## Scope

This directory contains reusable integration functionality shared by multiple TokenSave plugins.

All instructions in the root `AGENTS.md` apply.

## Responsibilities

- TokenSave executable detection.
- CLI version validation.
- Compatibility checks.
- Repository detection.
- Cross-platform path handling.
- Configuration validation.
- Error handling conventions.
- Logging conventions.
- Integration migration contracts.
- Shared test utilities.

## Architectural Rules

- Keep shared functionality independent of specific AI agents.
- Introduce shared abstractions only when required by multiple integrations.
- Never depend on an agent-specific SDK.
- Avoid circular dependencies.
- Define stable and documented interfaces.
- Keep platform-specific functionality isolated.
- Prefer composition over inheritance.
- Avoid unnecessary runtime dependencies.
- Do not force a common runtime on otherwise declarative plugins.

## Source of Truth

TokenSave Core remains the source of truth for:

- CLI commands.
- MCP interfaces.
- Repository configuration.
- Indexing behavior.
- Search behavior.
- Repository tracking.
- Exclusion rules.
- Storage formats.

Never duplicate these definitions when they can be obtained or validated through supported public interfaces.

## Constants and Configuration

- Centralize constants in dedicated modules.
- Maintain a single source of truth for shared configuration keys.
- Avoid duplicated executable names, environment variables and path definitions.
- Avoid hardcoded version requirements across multiple files.
- Keep agent-specific settings outside the shared layer.

## Process Execution

- Prefer structured process arguments.
- Never concatenate untrusted input into shell commands.
- Support paths containing spaces and Unicode characters.
- Apply appropriate timeouts.
- Handle process termination correctly.
- Capture exit codes and diagnostic output.
- Avoid leaking sensitive environment variables.
- Keep MCP protocol output separate from diagnostics.

## Compatibility

Support Linux, macOS and Windows.

Do not assume that Bash, PowerShell, Node.js or Python is universally available.

Handle Git worktrees, symbolic links, concurrent sessions and filesystem permission differences.

## Testing

Shared functionality must have comprehensive unit tests.

Validate:

- Executable discovery.
- Version parsing.
- Compatibility checks.
- Missing dependencies.
- Invalid input.
- Path normalization.
- Process timeouts.
- Process failures.
- Repository detection.
- Git worktrees.
- Concurrent execution.
- Windows-specific behavior.
- Error sanitization.

Changes to shared interfaces must be validated against every dependent plugin.

## Versioning

Shared interfaces must remain backward compatible whenever possible.

Breaking changes require coordinated updates to all affected plugins.

Do not publish the shared layer as an independent package unless there is a demonstrated distribution requirement.

## Non-Goals

Do not implement indexing, parsing, search or storage.

Do not introduce a universal agent abstraction that hides important differences between native plugin APIs.

The shared layer must reduce complexity, not introduce it.