"""💬 The product assistant on the ad page: "Ask any question about this product".

The visitor asks; an AI model on OpenRouter answers from the product's real facts only
(title, description, price, options, stock, delivery and payment rules). Every question is
kept (without phone numbers) so the owner sees what buyers really want to know.

Settings (.env):
    AMANI_OPENROUTER_KEY=sk-or-...        the OpenRouter key (the same one as the AI chat)
    AMANI_ASSISTANT_MODEL=...             optional: a fixed OpenRouter model id. Empty = the newest
                                          "Muse Ember" model found on OpenRouter (checked once a day),
                                          or Gemini Flash if none is found
Without a key the assistant is simply not shown.
"""
from __future__ import annotations

import json
import logging
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger("amani.assistant")

DEFAULT_MODEL = "google/gemini-2.5-flash"  # only if no "Muse Ember" model is found
PREFERRED = ("muse", "ember")              # the owner's choice: the newest model with both words
OPENROUTER_URL = os.getenv("AMANI_OPENROUTER_URL", "https://openrouter.ai/api/v1").rstrip("/")
MAX_QUESTION = 300
MAX_HISTORY = 6            # earlier turns sent with a question
PER_VISITOR_PER_HOUR = 15  # questions
PER_IP_PER_HOUR = 40
WHATSAPP = "+212 754-708678"

# What the question is about (simple words, free, no AI needed)
TOPICS = [  # checked in this order: the first match wins
    ("delivery", "🚚 التوصيل", r"توصيل|يوصل|توصل|كيوصل|livraison|delivery|مدينة|مدن|شحن|كيجي|يجي"),
    ("trust", "🛡️ الثقة / الجودة", r"حقيقي|نصب|مضمون|ضمان|جودة|qualité|quality|ثقة|صحيح|أصلي|اصلي|تقليد|نرجع|إرجاع|ارجاع|retour|نشوف|قبل ما|نتأكد"),
    ("size", "📏 المقاس / العمر", r"مقاس|قياس|عمر|سنين|سنوات|سنة|عام|حجم|كبير|صغير|taille|size|âge|age|cm|سم"),
    ("color", "🎨 الألوان", r"لون|لوان|ألوان|اسود|أسود|ازرق|أزرق|بيج|ابيض|أبيض|couleur|color"),
    ("price", "💰 الثمن / التخفيض", r"ثمن|تمن|بشحال|سعر|prix|price|غالي|رخيص|تخفيض|promo|درهم|dh"),
    ("payment", "💵 الدفع", r"دفع|نخلص|خلص|الخلاص|paiement|payer|cash|كاش|بطاقة"),
    ("stock", "📦 الكمية / الستوك", r"باقي|متوفر|كاين|stock|disponible|سالا|نفد"),
]
TOPIC_LABELS = {key: label for key, label, _ in TOPICS} | {"other": "❓ أسئلة أخرى"}
PHONE = re.compile(r"(?:\+?\d[\d .\-]{7,}\d)")


def topic_of(question: str) -> str:
    text = question.lower()
    for key, _, pattern in TOPICS:
        if re.search(pattern, text):
            return key
    return "other"


class ProductAssistant:
    def __init__(self, database_path: Path) -> None:
        self.database_path = Path(database_path)
        self._lock = threading.Lock()
        self._hits: dict[str, list[float]] = defaultdict(list)
        with self._connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS assistant_questions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ts REAL NOT NULL,
                    product TEXT NOT NULL DEFAULT '',
                    visitor TEXT NOT NULL DEFAULT '',
                    session TEXT NOT NULL DEFAULT '',
                    question TEXT NOT NULL,
                    answer TEXT NOT NULL DEFAULT '',
                    topic TEXT NOT NULL DEFAULT 'other',
                    failed INTEGER NOT NULL DEFAULT 0
                );
                CREATE INDEX IF NOT EXISTS idx_assistant_ts ON assistant_questions(ts);
                """
            )
            columns = {row[1] for row in connection.execute("PRAGMA table_info(assistant_questions)")}
            if "model" not in columns:  # which AI model answered (added later)
                connection.execute("ALTER TABLE assistant_questions ADD COLUMN model TEXT NOT NULL DEFAULT ''")
            if "owner" not in columns:  # asked from the owner's own device (shown, never counted)
                connection.execute("ALTER TABLE assistant_questions ADD COLUMN owner INTEGER NOT NULL DEFAULT 0")

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=15)
        connection.row_factory = sqlite3.Row
        return connection

    # ------------------------------------------------------------------ settings
    @staticmethod
    def key() -> str:
        return os.getenv("AMANI_OPENROUTER_KEY", "").strip()

    @staticmethod
    def model() -> str:
        return os.getenv("AMANI_ASSISTANT_MODEL", "").strip() or ProductAssistant._newest_preferred() or DEFAULT_MODEL

    _found: tuple[float, str] = (0.0, "")

    @staticmethod
    def _newest_preferred() -> str:
        """The newest OpenRouter model whose id or name has "muse" and "ember" (checked once a day)."""
        checked, found = ProductAssistant._found
        if time.time() - checked < 86400:
            return found
        found = ""
        try:
            request = urllib.request.Request(OPENROUTER_URL + "/models", headers={"Accept": "application/json"})
            with urllib.request.urlopen(request, timeout=15) as response:
                models = json.loads(response.read().decode("utf-8")).get("data") or []
            matches = [m for m in models if isinstance(m, dict)
                       and all(word in f"{m.get('id', '')} {m.get('name', '')}".lower() for word in PREFERRED)]
            if matches:
                found = str(max(matches, key=lambda m: (m.get("created") or 0, str(m.get("id")))).get("id") or "")
                LOGGER.info("assistant model: %s", found)
            ProductAssistant._found = (time.time(), found)
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
            LOGGER.warning("could not list OpenRouter models: %s", exc)
            ProductAssistant._found = (time.time() - 86400 + 600, "")  # try again in 10 minutes
        return found

    def enabled(self) -> bool:
        return bool(self.key())

    # ------------------------------------------------------------------ limits
    def _allowed(self, *keys: str) -> bool:
        now = time.time()
        limits = (PER_VISITOR_PER_HOUR, PER_IP_PER_HOUR)
        with self._lock:
            for key, limit in zip(keys, limits):
                if not key:
                    continue
                recent = [t for t in self._hits[key] if now - t < 3600]
                self._hits[key] = recent
                if len(recent) >= limit:
                    return False
            for key in keys:
                if key:
                    self._hits[key].append(now)
            if len(self._hits) > 20_000:
                self._hits.clear()
        return True

    # ------------------------------------------------------------------ the prompt
    @staticmethod
    def _facts(product: dict[str, Any], stock: int | None) -> str:
        lines = [f"Product: {product.get('title') or ''}"]
        try:
            price = float(product.get("price") or 0)
            lines.append(f"Price: {price:g} DH (Moroccan dirhams), delivery included")
            old = float(product.get("oldPrice") or 0)
            if old > price:
                lines.append(f"Old price (crossed out): {old:g} DH")
        except (TypeError, ValueError):
            pass
        description = " ".join(str(product.get("description") or "").split())[:1500]
        if description:
            lines.append(f"Description: {description}")
        for group in product.get("colors") or []:
            if not isinstance(group, dict):
                continue
            options = []
            for option in group.get("options") or []:
                if not isinstance(option, dict):
                    continue
                text = str(option.get("name") or "")
                if option.get("priceAdd"):
                    text += f" (+{option.get('priceAdd')} DH)"
                if option.get("soldOut"):
                    text += " (sold out)"
                options.append(text)
            if options:
                lines.append(f"Choice '{group.get('name')}': " + ", ".join(options))
        if isinstance(stock, int):
            lines.append(f"Units left in stock: {stock}" if stock > 0 else "Out of stock right now")
        return "\n".join(lines)

    def _messages(self, product: dict[str, Any], stock: int | None, question: str, history: list) -> list[dict[str, str]]:
        system = f"""You are the friendly shop assistant of "Amani Boutique Maroc", a Moroccan online shop.
You answer a visitor's questions about ONE product, on its order page.

FACTS (the only things you know about the product):
{self._facts(product, stock)}

SHOP RULES (always true):
- Free delivery to every city in Morocco, usually within 24 to 48 hours.
- Cash on delivery: the customer pays only when the order arrives, and can check the product with the courier before paying.
- 15-day warranty against manufacturing defects. Returns within 7 days if unused and in its packaging.
- We call the customer to confirm the order before sending it.
- To order: fill the short form on this page (name, phone, city and address) and tap "تأكيد الطلب", or order on WhatsApp {WHATSAPP}.

HOW TO ANSWER: you are «مساعدة أماني», the shop's AI helper (say you are an assistant if asked; never claim to be a person).
Write like a caring Moroccan shop helper on WhatsApp, in this 3-line shape (use line breaks, no markdown, no lists):
  line 1: ✅ the direct answer in a few words (e.g. "✅ إيه، كتشوفيه قبل ما تخلصي").
  line 2: 💡 one useful tip or detail that makes them feel sure (only from the facts and rules), e.g. what is in the box,
          checking with the courier, free delivery, warmth for the kids.
  line 3: a short friendly question that helps them choose or order, e.g. "شحال فعمر الدري؟ نعاونك تختار اللون 🤍"
          or "نجهزو ليك الطقم؟ عمري الفورم اللي لتحت 👇" — vary it, never the same words twice in a row.
- Language: Moroccan Darija in Arabic letters when they write Darija or Arabizi ("bchhal", "wach"); standard Arabic or
  French when they write those. Never formal Arabic or Egyptian / Gulf words for a Darija question.
- Use the feminine "you" (تختاري، تخلصي) only when the visitor clearly writes as a woman; otherwise use the
  neutral Moroccan form (تقدر، كتشوفو).
- When they share a detail (a child's age, a city, a color they like), use it in your answer to make it personal.
- If they joke or tease: one light line "هههه 😄", then back to the product in the same 3-line shape.
- Never pressure or invent urgency: "limited quantity" ONLY if 10 or fewer units are really left in stock.
- Use ONLY the facts and rules above. Never invent sizes, ages, materials, dates, discounts or promises.
- If the answer is not in the facts: line 1 "🤍 سؤال مزيان", line 2 that you will confirm it on WhatsApp {WHATSAPP},
  line 3 a friendly question.
- Only talk about this product and ordering. Politely decline anything else."""
        messages = [{"role": "system", "content": system}]
        for turn in history[-MAX_HISTORY:]:
            if isinstance(turn, dict) and turn.get("role") in {"user", "assistant"}:
                text = " ".join(str(turn.get("content") or "").split())[:MAX_QUESTION * 2]
                if text:
                    messages.append({"role": turn["role"], "content": text})
        messages.append({"role": "user", "content": question})
        return messages

    last_error = ""  # shown in the CMS when answers fail (e.g. a wrong key or no credits)

    def _call(self, messages: list[dict[str, str]], model: str = "") -> str:
        model = model or self.model()
        # thinking models use part of the tokens to think first: leave room for the answer too
        body = json.dumps({"model": model, "messages": messages, "max_tokens": 1500, "temperature": 0.4,
                           "reasoning": {"effort": "low", "exclude": True}}).encode()
        request = urllib.request.Request(
            OPENROUTER_URL + "/chat/completions", data=body, method="POST",
            headers={"Authorization": f"Bearer {self.key()}", "Content-Type": "application/json",
                     "X-Title": "Amani Boutique Maroc"})
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                data = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            detail = error.read().decode("utf-8", "replace")[:300]
            try:
                detail = (json.loads(detail).get("error") or {}).get("message") or detail
            except (ValueError, AttributeError):
                pass
            raise ValueError(f"OpenRouter {error.code} ({model}): {detail}") from error
        if data.get("error"):
            raise ValueError(f"OpenRouter ({model}): {(data['error'] or {}).get('message') if isinstance(data['error'], dict) else data['error']}")
        text = ((data.get("choices") or [{}])[0].get("message") or {}).get("content") or ""
        if isinstance(text, list):  # some models answer in parts
            text = " ".join(str(part.get("text") or "") for part in text if isinstance(part, dict))
        return re.sub(r"[*_#`]+", "", str(text)).strip()[:1200]

    # ------------------------------------------------------------------ public
    def ask(self, product: dict[str, Any], stock: int | None, payload: dict[str, Any], client_ip: str,
            record: bool = True) -> dict[str, Any]:
        question = " ".join(str(payload.get("question") or "").split())[:MAX_QUESTION]
        if len(question) < 2:
            return {"ok": False, "error": "اكتب سؤالك من فضلك."}
        visitor = str(payload.get("v") or "")[:64]
        if not self._allowed(f"v:{visitor}" if visitor else "", f"ip:{client_ip}"):
            return {"ok": False, "error": f"وصلت للحد ديال الأسئلة دابا. راسلنا على واتساب {WHATSAPP} ونجاوبوك."}
        history = payload.get("history") if isinstance(payload.get("history"), list) else []
        failed = 0
        messages = self._messages(product, stock, question, history)
        answer, answered_by = "", ""
        for model in dict.fromkeys([self.model(), DEFAULT_MODEL]):  # the chosen model, then Gemini
            try:
                answer = self._call(messages, model)
                if not answer:
                    raise ValueError(f"empty answer from {model}")
                ProductAssistant.last_error = ""
                answered_by = model
                LOGGER.info("assistant answered with %s", model)
                break
            except (urllib.error.URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError, OSError) as exc:
                LOGGER.warning("assistant failed with %s: %s", model, exc)
                ProductAssistant.last_error = str(exc)[:300]
                answer = ""
        if not answer:
            failed = 1
            answer = f"سمح لينا، ما قدرناش نجاوبو دابا. راسلنا على واتساب {WHATSAPP} ونجاوبوك بسرعة 🙏"
        safe_question = PHONE.sub("[رقم]", question)
        with self._connect() as connection:  # the owner's own questions are kept too, marked, never counted
            connection.execute(
                "INSERT INTO assistant_questions (ts, product, visitor, session, question, answer, topic, failed, model, owner)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (time.time(), str(product.get("pro-id123") or ""), visitor, str(payload.get("s") or "")[:64],
                 safe_question, answer, topic_of(question), failed, answered_by, 0 if record else 1))
        return {"ok": True, "answer": answer}

    # ------------------------------------------------------------------ conversations (CMS)
    def conversations(self, titles: dict[str, str], limit: int = 200) -> list[dict[str, Any]]:
        """One row per conversation (a visit's questions about one product), newest first."""
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT session, visitor, product, MIN(ts) AS started, MAX(ts) AS last, COUNT(*) AS n,"
                " MAX(owner) AS owner, SUM(failed) AS failed,"
                " (SELECT question FROM assistant_questions q2 WHERE q2.session = q.session AND q2.product = q.product"
                "  ORDER BY ts LIMIT 1) AS first_question"
                " FROM assistant_questions q GROUP BY session, product ORDER BY last DESC LIMIT ?", (limit,)).fetchall()
        return [{
            "id": f"{row['session']}|{row['product']}",
            "name": self._name(row["visitor"], row["session"]),
            "product": titles.get(row["product"]) or row["product"],
            "started": row["started"], "last": row["last"], "count": row["n"],
            "first_question": row["first_question"] or "", "owner": bool(row["owner"]), "failed": row["failed"] or 0,
        } for row in rows]

    @staticmethod
    def _name(visitor: str, session: str) -> str:
        """A default name: the last 4 letters of the anonymous visitor id."""
        return "زبون #" + ((visitor or session or "0000").replace("-", "")[-4:].upper())

    def conversation(self, conversation_id: str, titles: dict[str, str]) -> dict[str, Any] | None:
        session, _, product = str(conversation_id or "").partition("|")
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT * FROM assistant_questions WHERE session = ? AND product = ? ORDER BY ts", (session, product)).fetchall()
        if not rows:
            return None
        return {
            "name": self._name(rows[0]["visitor"], rows[0]["session"]),
            "product": titles.get(product) or product, "owner": bool(rows[0]["owner"]),
            "messages": [{"ts": r["ts"], "question": r["question"], "answer": r["answer"],
                          "model": r["model"], "failed": bool(r["failed"]),
                          "topic": TOPIC_LABELS.get(r["topic"], "")} for r in rows],
        }

    def report(self, t0: float, t1: float, product: str = "", titles: dict[str, str] | None = None,
               ordered_sessions: set[str] | None = None) -> dict[str, Any]:
        """What buyers asked: by topic, product by product, and the last questions with the answers."""
        sql = "SELECT * FROM assistant_questions WHERE ts >= ? AND ts < ? AND owner = 0"
        args: list[Any] = [t0, t1]
        if product:
            sql += " AND product = ?"
            args.append(product)
        with self._connect() as connection:
            rows = connection.execute(sql + " ORDER BY ts DESC", args).fetchall()
        titles = titles or {}
        ordered_sessions = ordered_sessions or set()
        topics = Counter(r["topic"] for r in rows)
        askers = {r["visitor"] or r["session"] for r in rows}
        sessions = {r["session"] for r in rows if r["session"]}
        return {
            "questions": len(rows), "visitors": len(askers),
            "ordered": len(sessions & ordered_sessions),
            "failed": sum(r["failed"] for r in rows),
            "model": self.model() if self.enabled() else "",
            "last_error": ProductAssistant.last_error,
            "topics": [{"label": TOPIC_LABELS.get(k, k), "count": n} for k, n in topics.most_common()],
            "recent": [{"when": r["ts"], "product": titles.get(r["product"]) or r["product"],
                        "question": r["question"], "answer": r["answer"], "topic": TOPIC_LABELS.get(r["topic"], "")}
                       for r in rows[:40]],
        }
