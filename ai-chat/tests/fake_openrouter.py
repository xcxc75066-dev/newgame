"""A tiny fake OpenRouter API for local testing (no key, no network).

    python3 tests/fake_openrouter.py 5199
    OPENROUTER_BASE_URL=http://127.0.0.1:5199/api/v1 python3 server.py ...
"""

import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODELS = [
    ("anthropic/claude-sonnet-4.5", "Anthropic: Claude Sonnet 4.5", 1_000_000, "0.000003", "0.000015", ["text", "image"], ["reasoning"]),
    ("anthropic/claude-haiku-4.5", "Anthropic: Claude Haiku 4.5", 200_000, "0.000001", "0.000005", ["text", "image"], []),
    ("openai/gpt-5", "OpenAI: GPT-5", 400_000, "0.00000125", "0.00001", ["text", "image"], ["reasoning"]),
    ("openai/gpt-4o-mini", "OpenAI: GPT-4o-mini", 128_000, "0.00000015", "0.0000006", ["text", "image"], []),
    ("google/gemini-2.5-pro", "Google: Gemini 2.5 Pro", 1_048_576, "0.00000125", "0.00001", ["text", "image"], ["reasoning"]),
    ("google/gemini-2.5-flash", "Google: Gemini 2.5 Flash", 1_048_576, "0.0000003", "0.0000025", ["text", "image"], ["reasoning"]),
    ("deepseek/deepseek-chat-v3.1:free", "DeepSeek: DeepSeek V3.1 (free)", 163_840, "0", "0", ["text"], []),
    ("deepseek/deepseek-r1", "DeepSeek: R1", 163_840, "0.0000004", "0.000002", ["text"], ["reasoning"]),
    ("meta-llama/llama-3.3-70b-instruct", "Meta: Llama 3.3 70B Instruct", 131_072, "0.00000013", "0.0000004", ["text"], []),
    ("mistralai/mistral-large", "Mistral Large", 128_000, "0.000002", "0.000006", ["text"], []),
    ("x-ai/grok-4", "xAI: Grok 4", 256_000, "0.000003", "0.000015", ["text", "image"], ["reasoning"]),
    ("google/gemini-2.5-flash-image", "Google: Nano Banana (Gemini 2.5 Flash Image)", 32_768, "0.0000003", "0.0000025", ["text", "image"], []),
    ("qwen/qwen3-coder", "Qwen: Qwen3 Coder", 262_144, "0.0000002", "0.0000008", ["text"], []),
]

# a 64x64 gradient PNG, built at start
def _png():
    import base64, struct, zlib
    w = h = 64
    raw = b"".join(b"\x00" + bytes(v for x in range(w) for v in (x * 4, y * 4, 200)) for y in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode()


PNG = _png()

ANSWER = """أهلاً! هذا **رد تجريبي** من الخادم الوهمي لاختبار الواجهة.

## مثال على قائمة
- النقطة الأولى مع `كود صغير`
- النقطة الثانية
  - نقطة فرعية
1. خطوة أولى
2. خطوة ثانية

| النموذج | السعر | السياق |
|---|---:|:---:|
| Claude | $3 | 1M |
| GPT-5 | $1.25 | 400K |

```python
def hello(name: str) -> str:
    return f"Hello, {name}!"
```

> اقتباس قصير للتجربة.

رابط: https://openrouter.ai/models
"""


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, data, status=200):
        b = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.endswith("/models"):
            self._json({"data": [
                {"id": i, "name": n, "context_length": c, "created": 1750000000 + k,
                 "pricing": {"prompt": p, "completion": o},
                 "architecture": {"input_modalities": mods, "output_modalities": ["image", "text"] if "image" in i else ["text"]},
                 "supported_parameters": ["temperature", *extra], "description": n + " test model"}
                for k, (i, n, c, p, o, mods, extra) in enumerate(MODELS)]})
        elif self.path.endswith("/credits"):
            self._json({"data": {"total_credits": 20, "total_usage": 7.6543}})
        else:
            self._json({"error": {"message": "nope"}}, 404)

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.headers.get("Authorization") != "Bearer test-key":
            return self._json({"error": {"message": "bad key"}}, 401)
        if body["model"] == "mistralai/mistral-large":
            return self._json({"error": {"message": "Insufficient credits"}}, 402)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        self.wfile.write(b": OPENROUTER PROCESSING\n\n")
        if "image" in body.get("modalities", []):
            last = body["messages"][-1]["content"]
            got = isinstance(last, list) and any(p.get("type") == "image_url" for p in last)
            print("IMAGE REQUEST, input image attached:", got, flush=True)
            self._chunk({"choices": [{"delta": {"content": "تفضل، هذه الصورة:"}}]})
            self._chunk({"choices": [{"delta": {"images": [{"type": "image_url", "image_url": {"url": PNG}}]}}]})
            self._chunk({"choices": [{"delta": {}, "finish_reason": "stop"}], "usage": {"prompt_tokens": 20, "completion_tokens": 1290, "cost": 0.039}})
            self.wfile.write(b"data: [DONE]\n\n")
            return
        if body.get("reasoning"):
            for w in "أفكر في السؤال خطوة بخطوة قبل الإجابة...".split(" "):
                self._chunk({"choices": [{"delta": {"reasoning": w + " "}}]})
        for i in range(0, len(ANSWER), 6):
            self._chunk({"model": body["model"], "choices": [{"delta": {"content": ANSWER[i:i + 6]}}]})
        self._chunk({"choices": [{"delta": {}, "finish_reason": "stop"}],
                     "usage": {"prompt_tokens": 412, "completion_tokens": 238, "cost": 0.004806}})
        self.wfile.write(b"data: [DONE]\n\n")

    def _chunk(self, obj):
        self.wfile.write(b"data: " + json.dumps(obj, ensure_ascii=False).encode() + b"\n\n")
        self.wfile.flush()
        time.sleep(0.01)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 5199), H).serve_forever()
