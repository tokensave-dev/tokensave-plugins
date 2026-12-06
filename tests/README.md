# Tests

Tests use the Python standard library only (`unittest`), so they run on Linux, macOS and Windows without installing packages. Python is used only for tests; no plugin depends on it at runtime.

The Claude Code native binary is the exception: its Rust tests live beside it in [`claude-code/native/tests/`](../claude-code/native/tests/) and run with `cargo test --locked` from `claude-code/native/`.

Each plugin has its own folder, for example `tests/claude-code/`. Tests are grouped by how much of the real environment they use:

| Level | Needs | What it shows |
|---|---|---|
| Static | Nothing | Plugin files are well-formed and match the contract the plugin relies on |
| Host validation | The agent's CLI on `PATH` (e.g. `claude`) | The agent's own validator accepts the plugin |
| Smoke | `tokensave` on `PATH` | Hook commands run as declared against the real TokenSave CLI |
| End-to-end | A signed-in agent session | Not automated yet |

Tests whose tool is missing are skipped, not failed. Smoke tests run in temporary directories with an isolated `HOME`, and never read or write your real agent configuration.

```bash
python3 -m unittest discover -s tests/claude-code -p 'test_*.py' -v
```
