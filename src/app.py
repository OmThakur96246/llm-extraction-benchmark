"""Local web page for the benchmark: python src/app.py"""
import json
import os
import subprocess
import sys
import threading
import urllib.error
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import data
import models
from schema import JobPost

PORT = 8765
LOCK = threading.Lock()
RUN_COMMAND = [sys.executable, "-u", str(data.ROOT / "src" / "run.py")]


class Run:
    """The benchmark, started from the page. One at a time."""

    process = None
    log = []

    @classmethod
    def status(cls):
        return {"running": cls.process is not None and cls.process.poll() is None, "log": cls.log[-60:]}

    @classmethod
    def start(cls):
        if cls.status()["running"]:
            raise ValueError("The benchmark is already running")
        cls.log = []
        cls.process = subprocess.Popen(
            RUN_COMMAND, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
        threading.Thread(target=cls.read, args=(cls.process, cls.log), daemon=True).start()

    @staticmethod
    def read(process, log):
        for line in process.stdout:
            log.append(line.rstrip())

    @classmethod
    def stop(cls):
        if cls.status()["running"]:
            cls.process.terminate()
            cls.log.append("Stopped. Finished replies are saved, so the next run continues from here.")


def test_model(body):
    from extract import try_model  # Slow to import, so only when needed.

    model, params = models.settings(models.clean(body, ("model",)))
    return try_model(model, params, next(iter(data.load_data()[0].values())))


def test_claude(body):
    from extract import try_model

    post = next(iter(data.load_data()[0].values()))
    return {"results": [
        {"name": name, **try_model(model, params, post)} for name, (model, params) in models.direct(models.claude_key(body)).items()
    ]}


def connection(name, model, custom):
    if name in custom:
        return models.PROVIDERS.get(custom[name].get("provider"), ("your URL" if custom[name]["url"] else "LiteLLM",))[0]
    return {"ollama_chat": "on your laptop", "anthropic": "Claude key"}.get(model.split("/")[0], "LiteLLM")


def rejects_bad_key(url):
    """Some servers list models for anyone. There, a model list says nothing about the key."""
    try:
        models.available(url or os.environ["LITELLM_PROXY_API_BASE"], "sk-not-a-real-key")
    except urllib.error.HTTPError as error:
        return error.code in (400, 401, 403)
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return False


def find_models(body):
    custom = models.clean(body, ())
    try:
        names = [n for n in models.available(custom["url"], custom["key"], custom["provider"]) if "*" not in n]
        checked = custom["provider"] or ((custom["key"] or not custom["url"]) and rejects_bad_key(custom["url"]))
        return {"models": names, "key_checked": bool(checked)}
    except urllib.error.HTTPError as error:
        raise ValueError("The API key was rejected" if error.code in (400, 401, 403) else f"The server replied with error {error.code}")
    except (OSError, ValueError, KeyError, TypeError):
        raise ValueError("Could not get a model list from this URL. Check the URL. You can still type a model name")


# Paths that change something hold the lock, so two quick clicks cannot overwrite each other.
ACTIONS = {
    "/api/answers": (True, lambda body: data.save_answer(body["id"], JobPost.model_validate(body["answer"]))),
    "/api/models/add": (True, models.add),
    "/api/models/remove": (True, models.remove),
    "/api/models/test": (False, test_model),
    "/api/models/find": (False, find_models),
    "/api/claude/test": (False, test_claude),
    "/api/claude/save": (True, models.save_claude_key),
    "/api/claude/remove": (True, models.remove_claude_key),
    "/api/run/start": (True, lambda body: Run.start()),
    "/api/run/stop": (True, lambda body: Run.stop()),
}


UI = "ui/llm-extraction-benchmark-ui"
FILES = {
    "/": ("index.html", "text/html"),
    "/style.css": ("style.css", "text/css"),
    "/script.js": ("script.js", "text/javascript"),
}


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, content_type="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def is_local(self):
        """Refuse other host names, so another website cannot reach this server through the browser."""
        if self.headers.get("Host", "").rsplit(":", 1)[0] in ("localhost", "127.0.0.1"):
            return True
        self.reply(403, {"error": "Open this page from localhost"})
        return False

    def do_GET(self):
        if not self.is_local():
            return
        if self.path in FILES:
            name, content_type = FILES[self.path]
            self.reply(200, (data.ROOT / UI / name).read_bytes(), content_type)
        elif self.path == "/results.json" and (data.RESULTS / "results.json").exists():
            self.reply(200, (data.RESULTS / "results.json").read_bytes())
        elif self.path == "/api/data":
            try:
                posts, answers = data.load_data()
            except (ValueError, OSError) as error:
                return self.reply(500, {"error": str(error)})
            self.reply(200, {"posts": posts, "answers": {i: a.model_dump() for i, a in answers.items()}})
        elif self.path == "/api/models":
            custom = {c["name"]: c for c in models.load_custom()}
            self.reply(200, [
                {"name": name, "model": model.split("/", 1)[1], "custom": name in custom,
                 "via": connection(name, model, custom)}
                for name, (model, _) in models.all_models().items()
            ])
        elif self.path == "/api/providers":
            self.reply(200, [
                {"id": i, "name": name, "keys": keys, "saved": bool(models.saved_key(i))}
                for i, (name, _, keys) in models.PROVIDERS.items()
            ])
        elif self.path == "/api/run":
            self.reply(200, Run.status())
        else:
            self.reply(404, {"error": "Not found"})

    def do_POST(self):
        # Read the body before any refusal, or Windows drops the connection and the reply is lost.
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if not self.is_local():
            return
        # Browsers do not let other sites send this content type without permission.
        if self.path not in ACTIONS or self.headers.get("Content-Type") != "application/json":
            return self.reply(404, {"error": "Not found"})
        try:
            body = json.loads(raw)
            locked, action = ACTIONS[self.path]
            if locked:
                with LOCK:
                    result = action(body)
            else:
                result = action(body)
        except (ValueError, KeyError, TypeError, AttributeError) as error:
            return self.reply(400, {"error": str(error)})
        except OSError as error:
            return self.reply(500, {"error": str(error)})
        self.reply(200, result or {"ok": True})

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    allow_reuse_address = False  # Otherwise Windows lets a second copy start while the old one still answers.


if __name__ == "__main__":
    url = f"http://localhost:{PORT}"
    try:
        server = Server(("127.0.0.1", PORT), Handler)
    except OSError:
        raise SystemExit(f"Port {PORT} is in use. The app may already be running: open {url}, or stop it first.")
    print(f"Open {url}  (press Ctrl+C to stop)")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
