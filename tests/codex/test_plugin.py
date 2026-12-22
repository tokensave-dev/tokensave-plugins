"""Exercise the local marketplace and MCP discovery with an isolated Codex home."""

import json
import os
from pathlib import Path
import queue
import shutil
import subprocess
import tempfile
import threading
import time
import unittest


ROOT = Path(__file__).resolve().parents[2]
PLUGIN = "tokensave@tokensave"
CODEX = shutil.which("codex")


class ManifestTests(unittest.TestCase):
    def test_marketplace_plugin_paths(self):
        catalog = json.loads((ROOT / ".agents/plugins/marketplace.json").read_text())
        entry, = catalog["plugins"]
        self.assertEqual(f"{entry['name']}@{catalog['name']}", PLUGIN)
        self.assertEqual(entry["source"], {"source": "local", "path": "./codex"})
        plugin = ROOT / entry["source"]["path"]
        manifest = json.loads((plugin / ".codex-plugin/plugin.json").read_text())
        self.assertEqual(manifest["name"], entry["name"])
        self.assertTrue(manifest["requires_local_executor"])
        self.assertTrue((plugin / manifest["skills"] / "code-exploration/SKILL.md").is_file())
        server = json.loads((plugin / manifest["mcpServers"]).read_text())
        self.assertEqual(server, {"mcpServers": {"tokensave": {"command": "tokensave-codex", "args": []}}})


@unittest.skipUnless(CODEX, "Codex CLI is required")
class CodexTests(unittest.TestCase):
    def setUp(self):
        work = Path(self.enterContext(tempfile.TemporaryDirectory(prefix="tokensave codex ")))
        self.project = work / "project with spaces"
        self.project.mkdir()
        codex_home = work / "codex-home"
        codex_home.mkdir()
        self.env = {
            **os.environ,
            "CODEX_HOME": str(codex_home),
            "HOME": str(work),
            "USERPROFILE": str(work),
            "XDG_CONFIG_HOME": str(work / "config"),
            "TOKENSAVE_DISABLE_SERVER": "false",
        }
        self.codex("plugin", "marketplace", "add", str(ROOT), "--json")

    def codex(self, *args):
        result = subprocess.run(
            [CODEX, *args], env=self.env, cwd=self.project,
            text=True, capture_output=True, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        if "--json" in args:
            return json.loads(result.stdout)

    def test_install_reinstall_legacy_precedence_and_remove(self):
        for _ in range(2):
            self.codex("plugin", "add", PLUGIN, "--json")
            server, = self.codex("mcp", "list", "--json")
            self.assertEqual(server["name"], "tokensave")
            self.assertEqual(server["transport"]["command"], "tokensave-codex")

        self.codex("mcp", "add", "tokensave", "--", "tokensave", "serve")
        marker = self.project / ".tokensave"
        marker.mkdir()
        server, = self.codex("mcp", "list", "--json")
        self.assertEqual(server["transport"]["command"], "tokensave")
        self.codex("plugin", "remove", PLUGIN, "--json")
        self.assertEqual(self.codex("plugin", "list", "--json")["installed"], [])
        self.assertEqual(self.codex("mcp", "list", "--json"), [server])
        self.assertTrue(marker.is_dir())

    @unittest.skipUnless(shutil.which("tokensave-codex"), "native MCP server is required")
    def test_codex_discovers_mcp_tools_and_skill(self):
        self.codex("plugin", "add", PLUGIN, "--json")
        subprocess.run(["git", "init", "--quiet"], cwd=self.project, env=self.env,
                       check=True, timeout=30)
        (self.project / ".gitignore").write_text(".tokensave/\n", encoding="utf-8")
        (self.project / "example.py").write_text("def sample_symbol():\n    return 42\n", encoding="utf-8")
        with tempfile.TemporaryFile(mode="w+") as errors, subprocess.Popen(
            [CODEX, "app-server", "--listen", "stdio://"], cwd=self.project.parent, env=self.env,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors, text=True,
            encoding="utf-8",
        ) as process:
            messages = queue.Queue()

            def receive():
                for line in process.stdout:
                    messages.put(line)
                messages.put(None)

            reader = threading.Thread(target=receive, daemon=True)
            reader.start()

            def send(message):
                process.stdin.write(json.dumps(message) + "\n")
                process.stdin.flush()

            def request(request_id, method, params):
                send({"id": request_id, "method": method, "params": params})
                deadline = time.monotonic() + 40
                while True:
                    try:
                        line = messages.get(timeout=max(0, deadline - time.monotonic()))
                    except queue.Empty:
                        errors.seek(0)
                        self.fail(f"Codex timed out on request {request_id} ({method})\n{errors.read()}")
                    self.assertIsNotNone(line, "Codex app-server exited")
                    message = json.loads(line)
                    if message.get("id") == request_id:
                        self.assertNotIn("error", message)
                        return message["result"]

            try:
                request(1, "initialize", {"clientInfo": {"name": "tokensave-tests", "version": "0.1"}})
                send({"method": "initialized"})
                inventory = request(2, "mcpServerStatus/list", {"serverName": "tokensave"})
                server, = inventory["data"]
                self.assertEqual(server["name"], "tokensave")
                self.assertIn("tokensave_search", server["tools"])
                self.assertIn("tokensave_context", server["tools"])
                skills = request(3, "skills/list", {"cwds": [str(self.project)]})
                skill_names = {skill["name"] for skill in skills["data"][0]["skills"]}
                self.assertIn("tokensave:code-exploration", skill_names)
                self.assertFalse((self.project / ".tokensave").exists())
                thread = request(4, "thread/start", {"cwd": str(self.project), "ephemeral": True})
                tool_call = {"threadId": thread["thread"]["id"], "server": "tokensave"}
                outside = request(5, "mcpServer/tool/call", {
                    **tool_call, "tool": "tokensave_init",
                    "arguments": {"path": str(self.project.parent), "allow_non_git": True},
                })
                self.assertEqual(outside["structuredContent"]["error"]["code"], "UNAUTHORIZED_TARGET")
                init = request(6, "mcpServer/tool/call", {
                    **tool_call, "tool": "tokensave_init",
                    "arguments": {"path": str(self.project)},
                })
                self.assertFalse(init.get("isError"), init)
                search = request(7, "mcpServer/tool/call", {
                    **tool_call, "tool": "tokensave_search",
                    "arguments": {"graph_root": str(self.project), "query": "sample_symbol"},
                })
                self.assertFalse(search.get("isError"), search)
                self.assertIn("example.py", json.dumps(search))
            finally:
                process.kill()
                reader.join(timeout=10)


if __name__ == "__main__":
    unittest.main()
