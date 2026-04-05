import json
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / "static"
DATA_DIR = APP_DIR / "local_data"
DATA_FILE = DATA_DIR / "tasks.json"
HOST = "127.0.0.1"
PORT = 8080

MATRIX_TEMPLATES = {
    "eisenhower": {
        "name": "Eisenhower Matrix",
        "x_axis": "Urgency",
        "y_axis": "Importance",
        "quadrants": {
            "q1": "Do Now",
            "q2": "Schedule",
            "q3": "Delegate",
            "q4": "Eliminate",
        },
    },
    "work": {
        "name": "Work Matrix",
        "x_axis": "Impact",
        "y_axis": "Effort",
        "quadrants": {
            "q1": "High Impact, Low Effort",
            "q2": "High Impact, High Effort",
            "q3": "Low Impact, Low Effort",
            "q4": "Low Impact, High Effort",
        },
    },
    "career": {
        "name": "Career Matrix",
        "x_axis": "Career Growth",
        "y_axis": "Immediate Value",
        "quadrants": {
            "q1": "Grow + Deliver",
            "q2": "Grow Later",
            "q3": "Maintain",
            "q4": "Drop",
        },
    },
    "fitness": {
        "name": "Fitness Matrix",
        "x_axis": "Intensity",
        "y_axis": "Benefit",
        "quadrants": {
            "q1": "High Benefit, High Intensity",
            "q2": "High Benefit, Low Intensity",
            "q3": "Low Benefit, Low Intensity",
            "q4": "Low Benefit, High Intensity",
        },
    },
    "shopping": {
        "name": "Shopping Matrix",
        "x_axis": "Need",
        "y_axis": "Budget Fit",
        "quadrants": {
            "q1": "Need + Fits Budget",
            "q2": "Need + Costly",
            "q3": "Want + Affordable",
            "q4": "Want + Costly",
        },
    },
    "study": {
        "name": "Study Matrix",
        "x_axis": "Exam Priority",
        "y_axis": "Concept Clarity",
        "quadrants": {
            "q1": "High Priority, Low Clarity",
            "q2": "High Priority, High Clarity",
            "q3": "Low Priority, Low Clarity",
            "q4": "Low Priority, High Clarity",
        },
    },
}


def ensure_data_file():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not DATA_FILE.exists():
        DATA_FILE.write_text(json.dumps({"tasks": []}, indent=2), encoding="utf-8")


def read_tasks():
    ensure_data_file()
    content = DATA_FILE.read_text(encoding="utf-8")
    data = json.loads(content)
    return data.get("tasks", [])


def write_tasks(tasks):
    DATA_FILE.write_text(json.dumps({"tasks": tasks}, indent=2), encoding="utf-8")


def json_response(handler, status_code, payload):
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status_code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def text_response(handler, status_code, body, content_type="text/plain; charset=utf-8"):
    data = body.encode("utf-8")
    handler.send_response(status_code)
    handler.send_header("Content-Type", content_type)
    handler.send_header("Content-Length", str(len(data)))
    handler.end_headers()
    handler.wfile.write(data)


def parse_json(handler):
    length = int(handler.headers.get("Content-Length", "0"))
    raw = handler.rfile.read(length) if length > 0 else b"{}"
    try:
        return json.loads(raw.decode("utf-8"))
    except json.JSONDecodeError:
        return None


def validate_task_input(payload, partial=False):
    if payload is None:
        return "Invalid JSON payload"

    required = ["title", "matrix_key", "quadrant"]
    if not partial:
        for field in required:
            if field not in payload:
                return f"Missing required field: {field}"

    if "title" in payload and not str(payload["title"]).strip():
        return "Title cannot be empty"

    if "matrix_key" in payload and payload["matrix_key"] not in MATRIX_TEMPLATES:
        return "Invalid matrix_key"

    if "quadrant" in payload:
        matrix_key = payload.get("matrix_key")
        if matrix_key is None:
            return "matrix_key is required when updating quadrant"
        if payload["quadrant"] not in MATRIX_TEMPLATES[matrix_key]["quadrants"]:
            return "Invalid quadrant for selected matrix"

    return None


class TaskMatrixHandler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/templates":
            return json_response(self, 200, {"templates": MATRIX_TEMPLATES})

        if parsed.path == "/api/tasks":
            params = parse_qs(parsed.query)
            matrix_key = params.get("matrix", [None])[0]
            tasks = read_tasks()
            if matrix_key:
                tasks = [task for task in tasks if task["matrix_key"] == matrix_key]
            return json_response(self, 200, {"tasks": tasks})

        if parsed.path == "/" or parsed.path == "/index.html":
            return self.serve_static("index.html")

        if parsed.path.startswith("/static/"):
            filename = parsed.path.removeprefix("/static/")
            return self.serve_static(filename)

        return text_response(self, 404, "Not found")

    def do_POST(self):
        if self.path != "/api/tasks":
            return text_response(self, 404, "Not found")

        payload = parse_json(self)
        error = validate_task_input(payload)
        if error:
            return json_response(self, 400, {"error": error})

        tasks = read_tasks()
        now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
        task = {
            "id": str(uuid.uuid4()),
            "title": str(payload["title"]).strip(),
            "description": str(payload.get("description", "")).strip(),
            "matrix_key": payload["matrix_key"],
            "quadrant": payload["quadrant"],
            "created_at": now,
            "updated_at": now,
            "done": bool(payload.get("done", False)),
        }
        tasks.append(task)
        write_tasks(tasks)
        return json_response(self, 201, {"task": task})

    def do_PUT(self):
        if not self.path.startswith("/api/tasks/"):
            return text_response(self, 404, "Not found")

        task_id = self.path.removeprefix("/api/tasks/").strip()
        payload = parse_json(self)
        if payload is None:
            return json_response(self, 400, {"error": "Invalid JSON payload"})

        tasks = read_tasks()
        idx = next((i for i, task in enumerate(tasks) if task["id"] == task_id), None)
        if idx is None:
            return json_response(self, 404, {"error": "Task not found"})

        updated = dict(tasks[idx])

        if "matrix_key" in payload:
            if payload["matrix_key"] not in MATRIX_TEMPLATES:
                return json_response(self, 400, {"error": "Invalid matrix_key"})
            updated["matrix_key"] = payload["matrix_key"]

        if "quadrant" in payload:
            matrix_key = payload.get("matrix_key", updated["matrix_key"])
            if payload["quadrant"] not in MATRIX_TEMPLATES[matrix_key]["quadrants"]:
                return json_response(self, 400, {"error": "Invalid quadrant for selected matrix"})
            updated["quadrant"] = payload["quadrant"]

        if "title" in payload:
            title = str(payload["title"]).strip()
            if not title:
                return json_response(self, 400, {"error": "Title cannot be empty"})
            updated["title"] = title

        if "description" in payload:
            updated["description"] = str(payload["description"]).strip()

        if "done" in payload:
            updated["done"] = bool(payload["done"])

        updated["updated_at"] = datetime.utcnow().isoformat(timespec="seconds") + "Z"
        tasks[idx] = updated
        write_tasks(tasks)
        return json_response(self, 200, {"task": updated})

    def do_DELETE(self):
        if not self.path.startswith("/api/tasks/"):
            return text_response(self, 404, "Not found")

        task_id = self.path.removeprefix("/api/tasks/").strip()
        tasks = read_tasks()
        new_tasks = [task for task in tasks if task["id"] != task_id]

        if len(new_tasks) == len(tasks):
            return json_response(self, 404, {"error": "Task not found"})

        write_tasks(new_tasks)
        return json_response(self, 200, {"deleted": True})

    def log_message(self, format, *args):
        return

    def serve_static(self, filename):
        file_path = (STATIC_DIR / filename).resolve()
        if not str(file_path).startswith(str(STATIC_DIR.resolve())):
            return text_response(self, 403, "Forbidden")

        if not file_path.exists() or not file_path.is_file():
            return text_response(self, 404, "Not found")

        ext = file_path.suffix.lower()
        content_type = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".json": "application/json; charset=utf-8",
        }.get(ext, "application/octet-stream")

        body = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def run():
    ensure_data_file()
    server = HTTPServer((HOST, PORT), TaskMatrixHandler)
    print(f"Server running at http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run()
