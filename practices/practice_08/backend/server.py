#!/usr/bin/env python3
"""HTTP API bridge for Practice 8 frontend over the real study_tracker MCP server."""
import argparse
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import sys
import tempfile
from threading import Lock
from urllib.parse import parse_qs, urlparse
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "practices/practice_04/mcp"))
from client import Client  # noqa: E402

MCP_SERVER = "practices/practice_04/mcp/study_tracker/server.py"
ALLOWED_TOOLS = {
    "add_task",
    "list_tasks",
    "update_task_status",
    "update_task_deadline",
    "study_dashboard",
}
DIST_DIR = ROOT / "practices/practice_08/app/dist"


class StudyTrackerBridge:
    """Forwards HTTP requests to the real study_tracker MCP server via stdio."""

    def __init__(self, demo_db: Path, empty_db: Path):
        self.demo_db = str(demo_db)
        self.empty_db = str(empty_db)
        self.demo_seeded = False
        self.lock = Lock()
        self.history: list[dict] = []

    def env_for_mode(self, mode: str) -> dict[str, str]:
        if mode == "demo":
            return dict(os.environ, STUDY_TRACKER_DB=self.demo_db)
        if mode == "empty":
            return dict(os.environ, STUDY_TRACKER_DB=self.empty_db)
        return dict(os.environ)

    def call_tool(self, client: Client, mode: str, name: str, arguments: dict) -> dict:
        result = client.call(name, **arguments)
        entry = {
            "time": datetime.now(ZoneInfo("Europe/Moscow")).isoformat(),
            "mode": mode,
            "tool": name,
            "arguments": arguments,
            "result": result,
        }
        self.history.append(entry)
        self.history = self.history[-50:]
        return result

    @staticmethod
    def decode_mcp(result: dict) -> dict:
        if result.get("isError"):
            raise ValueError(result["content"][0]["text"])
        return json.loads(result["content"][0]["text"])

    def seed_demo(self, client: Client) -> None:
        if self.demo_seeded:
            return
        today = datetime.now(ZoneInfo("Europe/Moscow")).date()
        samples = [
            ("Написать рефлексию по AI-инструментам", "Технологии ИИ", -1, "todo"),
            ("Собрать витрину компонентов shadcn/ui", "Технологии ИИ", 2, "in_progress"),
            ("Подготовить расчётное задание по рядам", "Математика", 0, "todo"),
            ("Спроектировать индексы PostgreSQL", "Базы данных", 5, "in_progress"),
            ("Настроить сценарии n8n для GitHub Issues", "Технологии ИИ", -2, "done"),
        ]
        for title, course, offset, status in samples:
            created = self.decode_mcp(
                self.call_tool(
                    client,
                    "demo",
                    "add_task",
                    {
                        "title": title,
                        "course": course,
                        "deadline": (today + timedelta(days=offset)).isoformat(),
                    },
                )
            )
            if status != "todo":
                self.decode_mcp(
                    self.call_tool(
                        client,
                        "demo",
                        "update_task_status",
                        {"task_id": created["id"], "status": status},
                    )
                )
        self.demo_seeded = True

    def reset_empty(self) -> None:
        path = Path(self.empty_db)
        if path.exists():
            path.unlink()

    def execute(self, mode: str, tool_name: str | None = None, arguments: dict | None = None) -> dict:
        with self.lock, Client(MCP_SERVER, self.env_for_mode(mode)) as client:
            if mode == "demo":
                self.seed_demo(client)
            if tool_name:
                return self.call_tool(client, mode, tool_name, arguments or {})
            tasks = self.decode_mcp(self.call_tool(client, mode, "list_tasks", {}))
            dashboard = self.decode_mcp(self.call_tool(client, mode, "study_dashboard", {}))
            return {
                "tasks": tasks["tasks"],
                "dashboard": dashboard,
                "mode": mode,
                "history": [h for h in self.history if h["mode"] == mode][-10:],
            }


class RequestHandler(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def parse_mode(self) -> str:
        mode = parse_qs(urlparse(self.path).query).get("mode", ["demo"])[0]
        if mode not in {"demo", "real", "empty"}:
            raise ValueError("mode must be demo, real, or empty")
        return mode

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self.send_json({"ok": True})
            return
        if parsed.path == "/api/state":
            try:
                self.send_json(self.server.bridge.execute(self.parse_mode()))
            except ValueError as exc:
                self.send_json({"error": str(exc)}, 400)
            except (OSError, RuntimeError, TimeoutError) as exc:
                self.send_json({"error": f"MCP server unavailable: {exc}"}, 502)
            return

        target = DIST_DIR / "index.html" if parsed.path in {"/", "/index.html"} else (DIST_DIR / parsed.path.lstrip("/")).resolve()
        if not target.is_relative_to(DIST_DIR.resolve()) or not target.is_file():
            if not parsed.path.startswith("/api/"):
                fallback = DIST_DIR / "index.html"
                if fallback.is_file():
                    target = fallback
                else:
                    self.send_json({"error": "Frontend bundle not built yet. Run npm run build in practices/practice_08/app"}, 404)
                    return
            else:
                self.send_json({"error": "Not found"}, 404)
                return

        content = target.read_bytes()
        mime = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/reset-empty":
            self.server.bridge.reset_empty()
            self.send_json({"ok": True})
            return

        tool_name = parsed.path.removeprefix("/api/tools/")
        if not parsed.path.startswith("/api/tools/") or tool_name not in ALLOWED_TOOLS:
            self.send_json({"error": "Unknown MCP tool"}, 404)
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 16384:
                raise ValueError("Expected JSON body up to 16 KB")
            raw_body = self.rfile.read(length)
            arguments = json.loads(raw_body)
            if not isinstance(arguments, dict):
                raise ValueError("Tool arguments must be a JSON object")
            result = self.server.bridge.execute(self.parse_mode(), tool_name, arguments)
            self.send_json(result, 400 if result.get("isError") else 200)
        except ValueError as exc:
            self.send_json({"error": str(exc)}, 400)
        except (OSError, RuntimeError, TimeoutError) as exc:
            self.send_json({"error": f"MCP server unavailable: {exc}"}, 502)


def main() -> None:
    parser = argparse.ArgumentParser(description="Study Space Practice 8 HTTP/MCP server")
    parser.add_argument("--port", type=int, default=8788)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="practice08-study-space-") as tmp_dir:
        tmp = Path(tmp_dir)
        httpd = ThreadingHTTPServer(("127.0.0.1", args.port), RequestHandler)
        httpd.bridge = StudyTrackerBridge(tmp / "demo.sqlite3", tmp / "empty.sqlite3")
        print(f"Study Space (Practice 8) running on http://127.0.0.1:{httpd.server_port}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            httpd.server_close()


if __name__ == "__main__":
    main()
