# AGENTS.md — GitHub Copilot Plugin

## Scope

This directory contains the official TokenSave plugin for GitHub Copilot CLI.

All instructions in the root `AGENTS.md` apply.

## Official Documentation

- https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/plugins-creating

Verify current plugin specifications before implementing changes.

## Responsibilities

- Native Copilot CLI plugin registration.
- MCP server configuration.
- Lifecycle hooks.
- TokenSave-specific skills.
- Repository onboarding.
- Plugin distribution.
- Migration from legacy integrations.

## Implementation Rules

- Use an officially supported Copilot CLI plugin manifest.
- Prefer declarative configuration.
- Use native hooks, skills and MCP configuration mechanisms.
- Preserve existing Copilot user settings.
- Respect organization and enterprise policies.
- Respect tool permissions and approval requirements.
- Do not bypass MCP server restrictions.
- Do not modify IDE-specific configuration files unnecessarily.
- Do not assume that Copilot CLI and IDE integrations expose equivalent capabilities.
- Do not require GitHub authentication beyond what the host agent requires.
- Prevent duplicate MCP registrations and hook execution.

## Compatibility

Treat the following environments independently:

- GitHub Copilot CLI.
- GitHub Copilot in Visual Studio Code.
- GitHub Copilot in other IDEs.
- Remote execution environments.

Only advertise support for environments that have been implemented and tested.

Copilot CLI is the initial implementation target.

## Testing

Validate:

- Plugin manifest.
- Native plugin installation.
- MCP tool availability.
- Hook execution.
- Skill discovery.
- Organization policy restrictions.
- Missing TokenSave executable.
- Plugin upgrades.
- Plugin uninstallation.
- Legacy integration migration.
- Cross-platform compatibility.

## Release Requirements

Maintain independent semantic versioning.

Document supported Copilot CLI versions and TokenSave compatibility.

Clearly distinguish supported CLI and IDE environments.

## Non-Goals

Do not implement a separate Copilot client.

Do not bypass enterprise restrictions.

Do not duplicate TokenSave Core functionality.