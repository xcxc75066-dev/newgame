"""
AI Chat - a private chat website powered by OpenRouter (standard library only).

It is completely separate from the shop: its own folder, its own service,
its own port and its own settings file. It only shares the domain: Caddy sends
https://<domain>/<secret-path>/... here and everything else to the shop.

The whole site lives under one long random path (CHAT_SECRET_PATH). Any other
address answers 404, so nobody can find it without the exact link.
The OpenRouter key never leaves the server: the browser only talks to this file.

Settings (.env next to this file, or --env /path/to/.env):
    OPENROUTER_API_KEY=sk-or-...
    CHAT_SECRET_PATH=long-random-text
    CHAT_DATA_DIR=./data          (optional, chat history lives here)
    OPENROUTER_BASE_URL=...       (optional, only for tests)

Run:
    python3 server.py --host 127.0.0.1 --port 5100
"""

from __future__ import annotations

import argparse
import json
import logging
import mimetypes
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

LOGGER = logging.getLogger("aichat")
APP_DIR = Path(__file__).resolve().parent
STATIC_DIR = APP_DIR / "static"

MAX_BODY_BYTES = 25 * 1024 * 1024  # images are sent inside the JSON
MAX_CHAT_BYTES = 40 * 1024 * 1024
MODELS_CACHE_SECONDS = 30 * 60
CREDITS_CACHE_SECONDS = 10
SECRET_PATTERN = re.compile(r"^[A-Za-z0-9_-]{24,128}$")
CHAT_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
MODEL_ID_PATTERN = re.compile(r"^[A-Za-z0-9._:/~@+-]{1,200}$")
IMAGE_DATA_URL = re.compile(r"^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$")
ALLOWED_ROLES = frozenset({"system", "user", "assistant"})

SECURITY_HEADERS = {
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self'; "
        "script-src 'self'; connect-src 'self'; font-src 'self'; "
        "base-uri 'self'; form-action 'none'; frame-ancestors 'none'"
    ),
}


# --------------------------------------------------------------------------- settings

def load_dotenv(path: Path) -> None:
    """Reads KEY=VALUE lines into os.environ (values already set win)."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        os.environ.setdefault(key, value)


class Settings:
    def __init__(self) -> None:
        self.api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
        self.secret = os.environ.get("CHAT_SECRET_PATH", "").strip().strip("/")
        self.base_url = os.environ.get("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1").rstrip("/")
        self.data_dir = Path(os.environ.get("CHAT_DATA_DIR", str(APP_DIR / "data"))).resolve()
        self.title = os.environ.get("CHAT_APP_TITLE", "Private AI Chat")
        if not SECRET_PATTERN.match(self.secret):
            raise SystemExit(
                "CHAT_SECRET_PATH is missing or too short: use 24+ letters, digits, - or _ "
                "(python3 -c 'import secrets;print(secrets.token_urlsafe(36))')"
            )
        if not self.api_key:
            LOGGER.warning("OPENROUTER_API_KEY is empty: chatting will not work until it is set")


# --------------------------------------------------------------------------- OpenRouter

class OpenRouter:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.Lock()
        self._models: tuple[float, list[dict[str, Any]]] | None = None
        self._credits: tuple[float, dict[str, Any]] | None = None

    def _request(self, method: str, path: str, body: dict[str, Any] | None = None,
                 timeout: float = 30) -> urllib.request.Request:
        headers = {
            "Authorization": f"Bearer {self.settings.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "X-Title": self.settings.title,
        }
        data = json.dumps(body).encode("utf-8") if body is not None else None
        return urllib.request.Request(self.settings.base_url + path, data=data, headers=headers, method=method)

    def _get_json(self, path: str, timeout: float = 20) -> dict[str, Any]:
        with urllib.request.urlopen(self._request("GET", path), timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    # ---- models
    def models(self, force: bool = False) -> list[dict[str, Any]]:
        with self._lock:
            cached = self._models
        if cached and not force and time.time() - cached[0] < MODELS_CACHE_SECONDS:
            return cached[1]
        raw = self._get_json("/models").get("data") or []
        models = [m for m in (self._slim_model(x) for x in raw) if m]
        models.sort(key=lambda m: (m["provider"].lower(), m["name"].lower()))
        with self._lock:
            self._models = (time.time(), models)
        return models

    @staticmethod
    def _price(value: Any) -> float | None:
        try:
            number = float(value)
        except (TypeError, ValueError):
            return None
        return number if number >= 0 else None

    @classmethod
    def _slim_model(cls, raw: Any) -> dict[str, Any] | None:
        if not isinstance(raw, dict) or not isinstance(raw.get("id"), str):
            return None
        model_id = raw["id"]
        pricing = raw.get("pricing") or {}
        arch = raw.get("architecture") or {}
        inputs = arch.get("input_modalities") or []
        if not inputs and isinstance(arch.get("modality"), str):
            inputs = arch["modality"].split("->")[0].split("+")
        outputs = arch.get("output_modalities") or ["text"]
        if "text" not in outputs:
            return None  # image/audio-only generators don't fit a chat
        name = str(raw.get("name") or model_id)
        provider = model_id.split("/")[0] if "/" in model_id else ""
        if ": " in name:
            name = name.split(": ", 1)[1]
        prompt = cls._price(pricing.get("prompt"))
        completion = cls._price(pricing.get("completion"))
        params = raw.get("supported_parameters") or []
        return {
            "id": model_id,
            "name": name,
            "provider": provider,
            "context": int(raw.get("context_length") or 0),
            "prompt": prompt,
            "completion": completion,
            "free": model_id.endswith(":free") or (prompt == 0 and completion == 0),
            "vision": "image" in inputs,
            "reasoning": "reasoning" in params or "include_reasoning" in params,
            "image_out": "image" in outputs and not model_id.startswith("openrouter/"),
            "created": int(raw.get("created") or 0),
            "description": str(raw.get("description") or "")[:600],
        }

    # ---- credits
    def credits(self, force: bool = False) -> dict[str, Any]:
        with self._lock:
            cached = self._credits
        if cached and not force and time.time() - cached[0] < CREDITS_CACHE_SECONDS:
            return cached[1]
        result: dict[str, Any]
        try:
            data = self._get_json("/credits").get("data") or {}
            total = float(data.get("total_credits") or 0)
            used = float(data.get("total_usage") or 0)
            result = {"remaining": round(total - used, 6), "total": total, "used": used, "source": "credits"}
        except Exception:  # some keys can't read /credits: fall back to the key's own limit
            data = self._get_json("/key").get("data") or {}
            remaining = data.get("limit_remaining")
            result = {
                "remaining": float(remaining) if remaining is not None else None,
                "total": float(data["limit"]) if data.get("limit") is not None else None,
                "used": float(data.get("usage") or 0),
                "source": "key",
            }
        with self._lock:
            self._credits = (time.time(), result)
        return result

    def forget_credits(self) -> None:
        with self._lock:
            self._credits = None

    # ---- chat (streaming)
    def open_chat_stream(self, body: dict[str, Any]):
        req = self._request("POST", "/chat/completions", body)
        req.add_header("Accept", "text/event-stream")
        return urllib.request.urlopen(req, timeout=300)


# --------------------------------------------------------------------------- chat history

class ChatStore:
    def __init__(self, data_dir: Path) -> None:
        data_dir.mkdir(parents=True, exist_ok=True)
        self.path = data_dir / "chats.sqlite3"
        with self._connect() as db:
            db.execute(
                """CREATE TABLE IF NOT EXISTS chats (
                       id TEXT PRIMARY KEY,
                       title TEXT NOT NULL,
                       model TEXT NOT NULL DEFAULT '',
                       pinned INTEGER NOT NULL DEFAULT 0,
                       created_at INTEGER NOT NULL,
                       updated_at INTEGER NOT NULL,
                       messages TEXT NOT NULL)"""
            )
            db.execute("CREATE INDEX IF NOT EXISTS chats_updated ON chats(updated_at DESC)")

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA journal_mode=WAL")
        return db

    def list(self) -> list[dict[str, Any]]:
        with self._connect() as db:
            rows = db.execute(
                "SELECT id, title, model, pinned, created_at, updated_at FROM chats "
                "ORDER BY pinned DESC, updated_at DESC LIMIT 1000"
            ).fetchall()
        return [dict(r) for r in rows]

    def get(self, chat_id: str) -> dict[str, Any] | None:
        with self._connect() as db:
            row = db.execute("SELECT * FROM chats WHERE id = ?", (chat_id,)).fetchone()
        if not row:
            return None
        chat = dict(row)
        chat["messages"] = json.loads(chat["messages"])
        return chat

    def save(self, chat_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        now = int(time.time() * 1000)
        title = str(payload.get("title") or "محادثة جديدة").strip()[:120] or "محادثة جديدة"
        model = str(payload.get("model") or "")[:200]
        pinned = 1 if payload.get("pinned") else 0
        messages = payload.get("messages")
        if not isinstance(messages, list):
            raise ValueError("messages must be a list")
        encoded = json.dumps(messages, ensure_ascii=False)
        if len(encoded.encode("utf-8")) > MAX_CHAT_BYTES:
            raise ValueError("chat is too large")
        with self._connect() as db:
            db.execute(
                """INSERT INTO chats (id, title, model, pinned, created_at, updated_at, messages)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(id) DO UPDATE SET title=excluded.title, model=excluded.model,
                       pinned=excluded.pinned, updated_at=excluded.updated_at, messages=excluded.messages""",
                (chat_id, title, model, pinned, now, now, encoded),
            )
        return {"id": chat_id, "title": title, "model": model, "pinned": pinned, "updated_at": now}

    def patch(self, chat_id: str, payload: dict[str, Any]) -> bool:
        fields, values = [], []
        if "title" in payload:
            fields.append("title = ?")
            values.append(str(payload["title"] or "").strip()[:120] or "محادثة جديدة")
        if "pinned" in payload:
            fields.append("pinned = ?")
            values.append(1 if payload["pinned"] else 0)
        if not fields:
            return False
        with self._connect() as db:
            cur = db.execute(f"UPDATE chats SET {', '.join(fields)} WHERE id = ?", (*values, chat_id))
        return cur.rowcount > 0

    def delete(self, chat_id: str) -> None:
        with self._connect() as db:
            db.execute("DELETE FROM chats WHERE id = ?", (chat_id,))

    def delete_all(self) -> None:
        with self._connect() as db:
            db.execute("DELETE FROM chats")


# --------------------------------------------------------------------------- validation

class BadRequest(Exception):
    pass


def clean_messages(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list) or not value:
        raise BadRequest("messages are missing")
    if len(value) > 500:
        raise BadRequest("too many messages")
    cleaned: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict) or item.get("role") not in ALLOWED_ROLES:
            raise BadRequest("bad message")
        content = item.get("content")
        if isinstance(content, str):
            cleaned.append({"role": item["role"], "content": content})
            continue
        if not isinstance(content, list):
            raise BadRequest("bad message content")
        parts: list[dict[str, Any]] = []
        for part in content:
            if not isinstance(part, dict):
                raise BadRequest("bad message part")
            if part.get("type") == "text" and isinstance(part.get("text"), str):
                parts.append({"type": "text", "text": part["text"]})
            elif part.get("type") == "image_url":
                url = (part.get("image_url") or {}).get("url")
                if not isinstance(url, str) or not IMAGE_DATA_URL.match(url):
                    raise BadRequest("images must be png, jpeg, webp or gif")
                parts.append({"type": "image_url", "image_url": {"url": url}})
            else:
                raise BadRequest("bad message part")
        cleaned.append({"role": item["role"], "content": parts})
    return cleaned


def build_chat_body(payload: dict[str, Any]) -> dict[str, Any]:
    model = payload.get("model")
    if not isinstance(model, str) or not MODEL_ID_PATTERN.match(model):
        raise BadRequest("choose a model")
    body: dict[str, Any] = {
        "model": model,
        "messages": clean_messages(payload.get("messages")),
        "stream": True,
        "usage": {"include": True},
    }
    temperature = payload.get("temperature")
    if temperature is not None:
        try:
            t = float(temperature)
        except (TypeError, ValueError):
            raise BadRequest("bad temperature") from None
        if not 0 <= t <= 2:
            raise BadRequest("bad temperature")
        body["temperature"] = t
    effort = payload.get("reasoning_effort")
    if effort in {"low", "medium", "high"}:
        body["reasoning"] = {"effort": effort}
    if payload.get("image_output"):
        body["modalities"] = ["image", "text"]
    if payload.get("web_search"):
        body["plugins"] = [{"id": "web"}]
    return body


# --------------------------------------------------------------------------- HTTP

class App:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.router = OpenRouter(settings)
        self.store = ChatStore(settings.data_dir)
        self.prefix = "/" + settings.secret


class Handler(BaseHTTPRequestHandler):
    server_version = "nginx"
    sys_version = ""
    app: App  # set in main()

    # ---- helpers
    def log_message(self, fmt: str, *args: Any) -> None:  # never write the secret path to logs
        LOGGER.info("%s %s", self.command, "<chat>" if self.app.prefix in self.path else self.path[:60])

    def _headers(self, status: int, content_type: str, length: int | None = None,
                 extra: dict[str, str] | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if length is not None:
            self.send_header("Content-Length", str(length))
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()

    def _json(self, status: int, data: Any) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self._headers(status, "application/json; charset=utf-8", len(body), {"Cache-Control": "no-store"})
        self.wfile.write(body)

    def _error(self, status: int, message: str) -> None:
        self._json(status, {"error": message})

    def _not_found(self) -> None:
        body = b"404 Not Found"
        self.send_response(404)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            raise BadRequest("bad length") from None
        if length <= 0 or length > MAX_BODY_BYTES:
            raise BadRequest("request is empty or too large")
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise BadRequest("bad JSON") from None
        if not isinstance(data, dict):
            raise BadRequest("bad JSON")
        return data

    def _route(self) -> str | None:
        """Returns the path inside the secret prefix ('' for the page), or None."""
        path = urlparse(self.path).path
        prefix = self.app.prefix
        if path == prefix:
            return ""
        if path.startswith(prefix + "/"):
            return path[len(prefix) + 1:]
        return None

    def _same_origin(self) -> bool:
        origin = self.headers.get("Origin")
        if not origin:
            return True
        host = self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
        return urlparse(origin).netloc == host

    # ---- verbs
    def do_GET(self) -> None:  # noqa: N802
        if urlparse(self.path).path == "/healthz":
            self._json(200, {"ok": True})
            return
        route = self._route()
        if route is None:
            self._not_found()
            return
        if route == "" and not urlparse(self.path).path.endswith("/"):
            self.send_response(301)
            self.send_header("Location", self.app.prefix + "/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        try:
            if route in ("", "index.html"):
                self._static("index.html")
            elif route.startswith("static/"):
                self._static(route[len("static/"):])
            elif route == "api/models":
                force = "refresh=1" in (urlparse(self.path).query or "")
                self._json(200, {"models": self.app.router.models(force)})
            elif route == "api/credits":
                force = "refresh=1" in (urlparse(self.path).query or "")
                self._json(200, self.app.router.credits(force))
            elif route == "api/chats":
                self._json(200, {"chats": self.app.store.list()})
            elif route.startswith("api/chats/"):
                chat_id = route[len("api/chats/"):]
                if not CHAT_ID_PATTERN.match(chat_id):
                    raise BadRequest("bad chat id")
                chat = self.app.store.get(chat_id)
                if chat is None:
                    self._error(404, "chat not found")
                else:
                    self._json(200, chat)
            else:
                self._not_found()
        except BadRequest as exc:
            self._error(400, str(exc))
        except urllib.error.HTTPError as exc:
            self._error(502, upstream_error_message(exc))
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            LOGGER.warning("OpenRouter unreachable: %s", exc)
            self._error(502, "تعذر الاتصال بـ OpenRouter")

    def do_POST(self) -> None:  # noqa: N802
        route = self._route()
        if route is None:
            self._not_found()
            return
        if not self._same_origin():
            self._error(403, "forbidden")
            return
        try:
            if route == "api/chat":
                self._chat(self._read_json())
            else:
                self._not_found()
        except BadRequest as exc:
            self._error(400, str(exc))

    def do_PUT(self) -> None:  # noqa: N802
        self._write_chat("PUT")

    def do_PATCH(self) -> None:  # noqa: N802
        self._write_chat("PATCH")

    def do_DELETE(self) -> None:  # noqa: N802
        route = self._route()
        if route is None:
            self._not_found()
            return
        if not self._same_origin():
            self._error(403, "forbidden")
            return
        if route == "api/chats":
            self.app.store.delete_all()
            self._json(200, {"ok": True})
            return
        chat_id = route[len("api/chats/"):] if route.startswith("api/chats/") else ""
        if not CHAT_ID_PATTERN.match(chat_id):
            self._not_found()
            return
        self.app.store.delete(chat_id)
        self._json(200, {"ok": True})

    def _write_chat(self, verb: str) -> None:
        route = self._route()
        if route is None:
            self._not_found()
            return
        if not self._same_origin():
            self._error(403, "forbidden")
            return
        chat_id = route[len("api/chats/"):] if route.startswith("api/chats/") else ""
        if not CHAT_ID_PATTERN.match(chat_id):
            self._not_found()
            return
        try:
            payload = self._read_json()
            if verb == "PUT":
                self._json(200, self.app.store.save(chat_id, payload))
            elif self.app.store.patch(chat_id, payload):
                self._json(200, {"ok": True})
            else:
                self._error(404, "chat not found")
        except (BadRequest, ValueError) as exc:
            self._error(400, str(exc))

    # ---- static files
    def _static(self, name: str) -> None:
        target = (STATIC_DIR / name).resolve()
        if STATIC_DIR not in target.parents or not target.is_file():
            self._not_found()
            return
        body = target.read_bytes()
        if name == "index.html":
            # Version every css/js link so a phone never keeps an old copy after an update.
            version = static_version()
            body = re.sub(rb'(static/[A-Za-z0-9_.-]+\.(?:js|css))"', lambda m: m.group(1) + b"?v=" + version + b'"', body)
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "image/svg+xml"):
            ctype += "; charset=utf-8"
        versioned = "v=" in (urlparse(self.path).query or "")
        cache = "public, max-age=31536000, immutable" if versioned else "no-cache"
        self._headers(200, ctype, len(body), {"Cache-Control": cache})
        self.wfile.write(body)

    # ---- the chat stream
    def _chat(self, payload: dict[str, Any]) -> None:
        body = build_chat_body(payload)
        if not self.app.settings.api_key:
            self._error(503, "مفتاح OpenRouter غير مضبوط على الخادم")
            return
        try:
            upstream = self.app.router.open_chat_stream(body)
        except urllib.error.HTTPError as exc:
            self._error(exc.code if 400 <= exc.code < 600 else 502, upstream_error_message(exc))
            return
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            LOGGER.warning("OpenRouter unreachable: %s", exc)
            self._error(502, "تعذر الاتصال بـ OpenRouter")
            return

        # HTTP/1.0 style: no length, the stream ends when the connection closes.
        self.close_connection = True
        self._headers(200, "text/event-stream; charset=utf-8", None, {
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        })
        try:
            with upstream:
                for raw in upstream:
                    line = raw.rstrip(b"\r\n")
                    if not line.startswith(b"data:"):
                        continue  # keep-alive comments and blank separators
                    self.wfile.write(line + b"\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            LOGGER.info("browser stopped the answer")
        except Exception as exc:  # upstream dropped mid-answer
            LOGGER.warning("stream broke: %s", exc)
            try:
                err = json.dumps({"error": {"message": "انقطع الاتصال أثناء الرد"}}, ensure_ascii=False)
                self.wfile.write(f"data: {err}\n\n".encode("utf-8"))
            except OSError:
                pass
        finally:
            self.app.router.forget_credits()


def static_version() -> bytes:
    """A short fingerprint of the front-end files; changes whenever one of them changes."""
    import hashlib
    digest = hashlib.sha256()
    for path in sorted(STATIC_DIR.glob("*")):
        if path.suffix in (".js", ".css"):
            digest.update(path.name.encode() + b"\0" + path.read_bytes())
    return digest.hexdigest()[:12].encode()


def upstream_error_message(exc: urllib.error.HTTPError) -> str:
    try:
        data = json.loads(exc.read().decode("utf-8"))
        message = (data.get("error") or {}).get("message") or ""
    except Exception:
        message = ""
    known = {
        401: "مفتاح OpenRouter غير صالح",
        402: "الرصيد غير كافٍ في OpenRouter",
        429: "طلبات كثيرة، حاول بعد لحظات",
    }
    return known.get(exc.code) or message or f"OpenRouter error {exc.code}"


# --------------------------------------------------------------------------- main

def main() -> None:
    parser = argparse.ArgumentParser(description="Private AI chat (OpenRouter)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5100)
    parser.add_argument("--env", default=str(APP_DIR / ".env"), help="settings file")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    load_dotenv(Path(args.env))
    settings = Settings()
    Handler.app = App(settings)
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    server.daemon_threads = True
    LOGGER.info("AI chat listening on %s:%s", args.host, args.port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
