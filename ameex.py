"""
🚚 AMEEX delivery (standard library only).

From the CMS, a confirmed order is sent to AMEEX in one tap: AMEEX creates the parcel and answers
with its tracking code, kept on the order. The parcel's status then comes back by itself: AMEEX
calls our webhook on every change, and the CMS also asks AMEEX now and then (no webhook needed).

* The API Id and key are pasted once in the CMS (⚙️ → 🚚 AMEEX) and kept on the server only
  (data/ameex.json, owner-only file), never in GitHub and never sent back to a browser.
  AMANI_AMEEX_API_ID / AMANI_AMEEX_API_KEY in .env work too.
* A key that starts with test_ reaches the AMEEX sandbox (fake SBX- parcels); the live key, the
  real deliveries. Nothing else changes.
* API: https://api.ameex.app/customer, headers C-Api-Id + C-Api-Key, form-encoded bodies.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger("amani.ameex")
BASE_URL = "https://api.ameex.app/customer"
API_ID_PATTERN = re.compile(r"^\d{1,12}$")
API_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_-]{10,200}$")
CODE_PATTERN = re.compile(r"^[A-Za-z0-9-]{3,40}$")
TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{20,80}$")
CITIES_TTL = 12 * 3600
REFRESH_EVERY = 15 * 60  # ask AMEEX for the statuses at most this often (when the CMS opens the orders)
# AMEEX statuses after which a parcel does not move any more (not asked again)
FINAL = frozenset({"DELIVERED", "RETURNED", "REFUNDED", "CANCELED", "CANCELED_TEAM"})
# AMEEX status -> the order's own status in the CMS (others leave it as it is: a returned or
# refused parcel is shown in red, and the owner decides whether the order is cancelled)
NOT_PICKED_YET = frozenset({"DRAFT", "NEW_PARCEL", "WAITING_PICKUP"})
# Label sizes chosen in the CMS -> (AMEEX's LabelType, its format when the answer has none,
# the paper for the printer, the label's width in AMEEX's own pixels)
LABELS = {
    # 10×15 roll (4×6 inch): AMEEX's tall 7×10 label, drawn the whole width of the roll (≈ 10×14.5 cm),
    # not the square 10×10 one (that leaves a third of the roll empty)
    "Label_100_150": ("Label_70_100", "70mm-Label", "101.6mm 152.4mm", 265),
    "Label_100_100": ("Label_100_100", "100mm-Label", "100mm 100mm", 378),
    "Label_70_100": ("Label_70_100", "70mm-Label", "70mm 100mm", 265),
    "Label_A4": ("Label_A4", "A4-Portrait-Label", "A4", 794),
    "Label_A4_8": ("Label_A4_8", "A4-Portrait-Label", "A4", 794),
}
DEFAULT_LABEL = "Label_100_100"


class AmeexError(Exception):
    """A message for the CMS (Darija, or AMEEX's own words)."""


class Ameex:
    def __init__(self, data_dir: Path) -> None:
        self.path = Path(data_dir) / "ameex.json"
        self._lock = threading.Lock()
        self._cities: tuple[float, list[dict[str, Any]]] = (0.0, [])
        self._refreshed = 0.0
        self._note_lock = threading.Lock()  # one delivery note at a time (two quick prints share it)
        self._settings = self._load()

    # ------------------------------------------------------------ settings
    def _load(self) -> dict[str, str]:
        saved: dict[str, Any] = {}
        try:
            saved = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            pass
        except (OSError, ValueError):
            LOGGER.exception("Could not read %s", self.path)
        settings = {key: str(saved.get(key) or "") for key in ("api_id", "api_key", "webhook_secret", "token", "label", "note_ref", "note_day")}
        if settings["label"] not in LABELS:
            settings["label"] = DEFAULT_LABEL
        if not settings["api_id"] and not settings["api_key"]:
            settings["api_id"] = os.getenv("AMANI_AMEEX_API_ID", "").strip()
            settings["api_key"] = os.getenv("AMANI_AMEEX_API_KEY", "").strip()
        if not TOKEN_PATTERN.fullmatch(settings["token"]):
            settings["token"] = secrets.token_urlsafe(24)  # our secret webhook address, kept from now on
            try:
                self._save(settings)
            except OSError:
                LOGGER.exception("Could not write %s", self.path)
        return settings

    def _save(self, settings: dict[str, str]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(settings, handle)
        os.replace(temporary, self.path)

    def configured(self) -> bool:
        return bool(self._settings["api_id"] and self._settings["api_key"])

    def summary(self, public_url: str) -> dict[str, Any]:
        """What the CMS may see: never the key itself."""
        key = self._settings["api_key"]
        return {
            "configured": self.configured(),
            "mode": ("test" if key.startswith("test_") else "live") if key else "",
            "api_id": self._settings["api_id"],
            "key_end": key[-4:] if key else "",
            "has_secret": bool(self._settings["webhook_secret"]),
            "label": self._settings["label"],
            "webhook_url": f"{public_url.rstrip('/')}/api/ameex/webhook/{self._settings['token']}" if public_url else "",
        }

    def save(self, api_id: Any, api_key: Any, webhook_secret: Any) -> None:
        """Checks the Id and key with AMEEX before keeping them. An empty key keeps the old one."""
        api_id, api_key = str(api_id or "").strip(), str(api_key or "").strip()
        secret = str(webhook_secret or "").strip()
        key = api_key or self._settings["api_key"]
        if not API_ID_PATTERN.fullmatch(api_id):
            raise AmeexError("API Id خاصو يكون غير أرقام (كتلقاه فـ AMEEX ← API).")
        if not API_KEY_PATTERN.fullmatch(key):
            raise AmeexError("المفتاح (API key) ماشي صحيح. نسخو كامل من AMEEX.")
        if len(secret) > 200:
            raise AmeexError("Webhook secret طويل بزاف.")
        self._call("GET", "Delivery/Parcels/Statuts", api_id=api_id, api_key=key)  # raises when refused
        with self._lock:
            settings = dict(self._settings, api_id=api_id, api_key=key)
            if secret:
                settings["webhook_secret"] = secret
            self._save(settings)
            self._settings = settings
            self._cities = (0.0, [])

    def set_label(self, label: Any) -> None:
        """The label size printed from the CMS (kept: chosen once for the printer)."""
        if label not in LABELS:
            raise AmeexError("ختار قياس الملصق من اللائحة.")
        with self._lock:
            settings = dict(self._settings, label=label)
            self._save(settings)
            self._settings = settings

    def forget(self) -> None:
        """Disconnect AMEEX (the parcels already sent keep their tracking codes)."""
        with self._lock:
            settings = dict(self._settings, api_id="", api_key="", webhook_secret="")
            self._save(settings)
            self._settings = settings
            self._cities = (0.0, [])

    # ------------------------------------------------------------ the API
    def _call(self, method: str, path: str, form: dict[str, Any] | None = None,
              api_id: str | None = None, api_key: str | None = None, any_type: bool = False,
              whole: bool = False) -> dict[str, Any]:
        api_id = self._settings["api_id"] if api_id is None else api_id
        api_key = self._settings["api_key"] if api_key is None else api_key
        if not api_id or not api_key:
            raise AmeexError("AMEEX ما مربوطش. حط API Id والمفتاح فـ ⚙️ ← 🚚 AMEEX.")
        body = urllib.parse.urlencode({k: v for k, v in (form or {}).items() if v not in (None, "")}).encode() if form else None
        request = urllib.request.Request(f"{BASE_URL}/{path}", data=body, method=method, headers={
            "C-Api-Id": api_id, "C-Api-Key": api_key, "Accept": "application/json",
            "User-Agent": "AmaniShop/1.0",
            **({"Content-Type": "application/x-www-form-urlencoded"} if body else {}),
        })
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                raw = response.read(5_000_000)
        except urllib.error.HTTPError as exc:
            raise AmeexError(f"AMEEX ما جاوبش (HTTP {exc.code}). عاود من بعد.") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise AmeexError("ما قدرناش نوصلو لـ AMEEX دابا. عاود من بعد.") from exc
        try:
            data = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError) as exc:
            raise AmeexError("AMEEX جاوب بشي حاجة ما مفهوماش. عاود من بعد.") from exc
        if not isinstance(data, dict) or data.get("login") != "success":
            raise AmeexError("AMEEX رفض API Id ولا المفتاح. تأكد منهم فـ ⚙️ ← 🚚 AMEEX.")
        if whole:
            return data  # the caller reads the whole answer (a label: its html is outside "api")
        api = data.get("api")
        if any_type and isinstance(api, dict):
            return api  # the caller reads the answer itself (a new parcel)
        if not isinstance(api, dict) or api.get("type") != "success":
            message = _reason(api if isinstance(api, dict) else data)
            LOGGER.warning("AMEEX refused %s: %s", path, raw[:1500].decode("utf-8", "replace"))
            raise AmeexError(f"AMEEX رفض: {message}" if message else "AMEEX رفض الطلب بلا ما يقول علاش.")
        return api

    def cities(self) -> list[dict[str, Any]]:
        """AMEEX's city list ({id, name}), kept 12 hours."""
        with self._lock:
            at, cities = self._cities
            if cities and time.time() - at < CITIES_TTL:
                return cities
        # The live API sends the list without type "success" (the sandbox adds it), so read it as is.
        api = self._call("GET", "Delivery/Cities", any_type=True)
        raw = api.get("cities") or api.get("data") or {}
        if isinstance(raw, dict) and isinstance(raw.get("cities"), (dict, list)):
            raw = raw["cities"]
        items = raw.values() if isinstance(raw, dict) else raw if isinstance(raw, list) else []
        cities = sorted(
            ({"id": int(c["id"]), "name": str(c.get("name") or "")[:80]} for c in items
             if isinstance(c, dict) and str(c.get("id", "")).isdigit()),
            key=lambda c: c["name"].lower())
        if not cities:
            LOGGER.warning("AMEEX cities: %s", json.dumps(api, ensure_ascii=False)[:1500])
            reason = _reason(api)
            raise AmeexError(f"AMEEX ما عطاناش المدن: {reason}" if reason else "AMEEX ما عطاناش المدن. عاود من بعد.")
        with self._lock:
            self._cities = (time.time(), cities)
        return cities

    def city_name(self, city_id: int) -> str:
        return next((c["name"] for c in self.cities() if c["id"] == city_id), "")

    def add_parcel(self, *, receiver: str, phone: str, city: int, cod: str, address: str,
                   product: str, comment: str, order_num: str) -> str:
        """Creates the parcel; returns its tracking code."""
        # AMEEX prints ' " & < > as HTML codes on the label (d&#039;hiver): send look-alike letters instead
        receiver, address, product, comment = (_label_text(t) for t in (receiver, address, product, comment))
        api = self._call("POST", "Delivery/Parcels/Action/Type/Add", {
            # "business" is the sender: AMEEX refuses with «Veuillez choisir l'expéditeur» without it.
            # The API Id shown on a business's API tab is that business's id.
            # "open": the customer may open the parcel before paying (fewer refused parcels)
            "type": "SIMPLE", "business": self._settings["api_id"], "open": "YES", "receiver": receiver, "phone": phone, "city": city, "cod": cod,
            "address": address, "product": product, "comment": comment, "order_num": order_num,
        }, any_type=True)
        code = _parcel_code(api)
        if code:  # created (the live answer can carry another "type" with the parcel in it)
            return code
        LOGGER.warning("AMEEX parcel not created: %s", json.dumps(api, ensure_ascii=False)[:1500])
        if api.get("type") == "success":
            raise AmeexError("AMEEX ما رجعش رقم التتبع. شوف فـ AMEEX واش تزاد الكولي قبل ما تعاود.")
        reason = _reason(api)
        raise AmeexError(f"AMEEX رفض ({api.get('type') or '?'}): {reason}" if reason else "AMEEX رفض الطلب بلا ما يقول علاش.")

    def label(self, code: str) -> dict[str, Any]:
        """AMEEX's own label for a parcel: {html, format, page, width}, at the size chosen in the CMS.
        AMEEX prints a parcel's label only once it is on a delivery note (bon de livraison): when it
        says so, the parcel goes on today's note (made by us, one a day) and the label is asked again."""
        if not CODE_PATTERN.fullmatch(code):
            raise AmeexError("رقم التتبع ماشي صحيح.")
        choice = self._settings["label"]
        size, default_format, page, width = LABELS[choice]
        answer = self._print(code, size)
        if not _with_html(answer) and _needs_note(answer):
            self.put_on_note(code)
            answer = self._print(code, size)
            if not _with_html(answer) and _needs_note(answer):
                self._save_note()  # some accounts print only from a saved note
                answer = self._print(code, size)
        found = _with_html(answer)
        if not found:
            LOGGER.warning("AMEEX label %s: %s", code, json.dumps(answer, ensure_ascii=False)[:1500])
            reason = _reason(answer.get("api") or answer.get("data") or {}) or str(answer.get("msg") or "")
            raise AmeexError(f"AMEEX ما عطاتش الملصق: {reason}" if reason else "AMEEX ما عطاتش الملصق. عاود من بعد.")
        pages = found.get("multi_data") if found.get("is_multi") and isinstance(found.get("multi_data"), list) else [found]
        html = "".join(str(p.get("html") or "") for p in pages if isinstance(p, dict))
        return {"html": html, "format": str(found.get("format") or default_format), "page": page, "width": width}

    def page_size(self) -> tuple[float, float]:
        """The paper (mm, width × height) of the label size chosen in the CMS."""
        page = LABELS[self._settings["label"]][2]
        if page == "A4":
            return 210.0, 297.0
        width, height = (float(part.removesuffix("mm")) for part in page.split())
        return width, height

    def _print(self, code: str, size: str) -> dict[str, Any]:
        return self._call("POST", f"Delivery/Parcels/Print/ParcelCode/{urllib.parse.quote(code)}?LabelType={size}",
                          whole=True)

    def put_on_note(self, code: str) -> str:
        """Adds the parcel to today's delivery note (a new note the first time of the day). Returns its ref."""
        with self._note_lock:
            today = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 3600))  # Morocco
            ref = self._settings["note_ref"] if self._settings["note_day"] == today else ""
            if ref and self._add_to_note(ref, code):
                return ref
            answer = self._call("POST", "Delivery/DeliveryNotes/Action/Type/Add",
                                {"business": self._settings["api_id"]}, whole=True)
            ref = _find_text(answer, "ref")
            if not ref:
                LOGGER.warning("AMEEX new delivery note: %s", json.dumps(answer, ensure_ascii=False)[:1500])
                reason = _reason(answer.get("api") or answer.get("data") or {})
                raise AmeexError(f"AMEEX ما صاوباتش وصل التسليم: {reason}" if reason else "AMEEX ما صاوباتش وصل التسليم.")
            self._keep_note(ref, today)
            if not self._add_to_note(ref, code, quiet=False):
                raise AmeexError("AMEEX ما زادتش الكولي لوصل التسليم.")
            return ref

    def _add_to_note(self, ref: str, code: str, quiet: bool = True) -> bool:
        answer = self._call("POST", f"Delivery/DeliveryNotes/Action/Type/AddParcels/Ref/{urllib.parse.quote(ref)}",
                            {"parcels[0]": code}, whole=True)
        if _answer_type(answer) == "success":
            return True
        LOGGER.warning("AMEEX add %s to note %s: %s", code, ref, json.dumps(answer, ensure_ascii=False)[:1500])
        if not quiet:
            reason = _reason(answer.get("api") or answer.get("data") or {})
            raise AmeexError(f"AMEEX ما زادتش الكولي لوصل التسليم: {reason}" if reason else "AMEEX ما زادتش الكولي لوصل التسليم.")
        return False

    def _save_note(self) -> None:
        """Saves today's note (it is then ready for pickup; the next parcel starts a new note)."""
        with self._note_lock:
            ref = self._settings["note_ref"]
            if not ref:
                return
            answer = self._call("POST", f"Delivery/DeliveryNotes/Action/Type/Save/Ref/{urllib.parse.quote(ref)}?PgFrom=Tbl",
                                {}, whole=True)
            LOGGER.info("AMEEX note %s saved: %s", ref, json.dumps(answer, ensure_ascii=False)[:500])
            self._keep_note("", "")

    def _keep_note(self, ref: str, day: str) -> None:
        with self._lock:
            settings = dict(self._settings, note_ref=ref, note_day=day)
            self._save(settings)
            self._settings = settings

    def statuses(self, codes: list[str]) -> dict[str, dict[str, str]]:
        """{code: {statut, name, color}} for up to 100 codes at a time."""
        found: dict[str, dict[str, str]] = {}
        codes = [c for c in codes if CODE_PATTERN.fullmatch(c)]
        for start in range(0, len(codes), 100):
            api = self._call("POST", "Delivery/Parcels/MassInfo", {"codes": ",".join(codes[start:start + 100])}, any_type=True)
            parcels = api.get("parcels") or {}
            for code, info in (parcels.items() if isinstance(parcels, dict) else []):
                if isinstance(info, dict) and info.get("statut"):
                    found[str(code)] = clean_status(info.get("statut"), info.get("statut_name"), info.get("statut_color"))
        return found

    def refresh_due(self) -> bool:
        """True (once) when it is time to ask AMEEX for the statuses again."""
        with self._lock:
            if not self.configured() or time.time() - self._refreshed < REFRESH_EVERY:
                return False
            self._refreshed = time.time()
            return True

    # ------------------------------------------------------------ the webhook
    def webhook_allowed(self, token: str, raw_body: bytes, signature: str) -> bool:
        """Our secret address, and AMEEX's signature when a webhook secret is set."""
        if not hmac.compare_digest(token.encode(), self._settings["token"].encode()):
            return False
        secret = self._settings["webhook_secret"]
        if not secret:
            return True
        match = re.fullmatch(r"\s*t=(\d+),\s*v1=([0-9a-fA-F]+)\s*", signature or "")
        if not match:
            return False
        expected = hmac.new(secret.encode(), match.group(1).encode() + b"." + raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, match.group(2).lower())


def _parcel_code(answer: Any, depth: int = 0) -> str:
    """The new parcel's tracking code anywhere in AMEEX's answer (a "code" with letters and digits,
    not a 3-letter city code like MRK)."""
    if depth > 4:
        return ""
    if isinstance(answer, dict):
        for key in ("code", "parcel_code", "parcel", "tracking", "data"):
            value = answer.get(key)
            if isinstance(value, str) and CODE_PATTERN.fullmatch(value) and len(value) >= 6 and re.search(r"\d", value):
                return value
            if isinstance(value, (dict, list)):
                found = _parcel_code(value, depth + 1)
                if found:
                    return found
    elif isinstance(answer, list):
        for item in answer[:5]:
            found = _parcel_code(item, depth + 1)
            if found:
                return found
    return ""


ASSET_HOSTS = ("ameex.app", "ameex.ma")
_asset_cache: dict[str, tuple[float, str]] = {}


def _asset_allowed(url: str) -> bool:
    host = (urllib.parse.urlsplit(url).hostname or "").lower()
    return url.startswith("https://") and any(host == h or host.endswith("." + h) for h in ASSET_HOSTS)


def _fetch_asset(url: str, limit: int) -> tuple[bytes, str] | None:
    """An image or stylesheet of AMEEX's label (only from AMEEX's own sites, small, 25 s at most)."""
    if not _asset_allowed(url):
        return None
    try:
        request = urllib.request.Request(url, headers={"User-Agent": "AmaniShop/1.0"})
        with urllib.request.urlopen(request, timeout=25) as response:
            data = response.read(limit + 1)
            kind = (response.headers.get("Content-Type") or "").split(";")[0].strip().lower()
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        return None
    return (data, kind) if len(data) <= limit else None


def inline_label(html_text: str, css_url: str) -> tuple[str, str]:
    """AMEEX's label with its pictures (QR codes, logo) put inside it, and its stylesheet's text.
    The browser can then draw it into a PDF itself (it may not read pictures from another site)."""
    import base64

    def picture(match: re.Match) -> str:
        url = html_unescape(match.group(2))
        cached = _asset_cache.get(url)
        if cached and time.time() - cached[0] < 3600:
            return f"{match.group(1)}{cached[1]}{match.group(3)}"
        found = _fetch_asset(url, 700_000)
        if not found or not found[1].startswith("image/"):
            return match.group(0)
        data_url = f"data:{found[1]};base64,{base64.b64encode(found[0]).decode()}"
        if len(_asset_cache) > 200:
            _asset_cache.clear()
        _asset_cache[url] = (time.time(), data_url)
        return f"{match.group(1)}{data_url}{match.group(3)}"

    html_text = re.sub(r"""(<img\b[^>]*?\bsrc=["'])(https://[^"']+)(["'])""", picture, html_text, count=20, flags=re.I)
    css_text = ""
    cached = _asset_cache.get(css_url)
    if cached and time.time() - cached[0] < 12 * 3600:
        css_text = cached[1]
    else:
        found = _fetch_asset(css_url, 1_500_000)
        if found and "css" in found[1]:
            css_text = found[0].decode("utf-8", "replace")
            css_text = re.sub(r"""url\(\s*(['"]?)(?!data:|https?:|#)([^'")]+)\1\s*\)""",
                              lambda m: f"url('{urllib.parse.urljoin(css_url, m.group(2))}')", css_text)
            css_text = re.sub(r"(?i)</style", "<\\/style", css_text)
            _asset_cache[css_url] = (time.time(), css_text)
    return html_text, css_text


def html_unescape(text: str) -> str:
    import html as html_module
    return html_module.unescape(text)


def _label_text(text: str) -> str:
    return (str(text or "").replace("'", "’").replace('"', "”").replace("&", "+")
            .replace("<", "‹").replace(">", "›"))


def _needs_note(answer: Any) -> bool:
    """AMEEX refuses a label until the parcel is on a delivery note («ajouter ce colis à un bon de livraison»)."""
    return bool(re.search(r"bon de livraison|delivery note|وصل ال?تسليم", json.dumps(answer, ensure_ascii=False), re.I))


def _answer_type(answer: Any) -> str:
    """AMEEX's "type" (success / error ...) wherever it sits (api, data.api)."""
    for part in (answer.get("api"), (answer.get("data") or {}).get("api") if isinstance(answer.get("data"), dict) else None, answer):
        if isinstance(part, dict) and part.get("type"):
            return str(part["type"])
    return ""


def _find_text(answer: Any, key: str, depth: int = 0) -> str:
    """The first non-empty text (or number) under this key, anywhere in AMEEX's answer."""
    if depth > 5:
        return ""
    if isinstance(answer, dict):
        value = answer.get(key)
        if isinstance(value, (str, int)) and str(value).strip() and re.fullmatch(r"[A-Za-z0-9_-]{1,60}", str(value).strip()):
            return str(value).strip()
        for item in answer.values():
            found = _find_text(item, key, depth + 1)
            if found:
                return found
    elif isinstance(answer, list):
        for item in answer[:10]:
            found = _find_text(item, key, depth + 1)
            if found:
                return found
    return ""


def _with_html(answer: Any, depth: int = 0) -> dict[str, Any] | None:
    """The part of AMEEX's answer that carries the label's html (it can sit in data, api or data.api)."""
    if depth > 4 or not isinstance(answer, dict):
        return None
    if isinstance(answer.get("html"), str) and answer["html"].strip():
        return answer
    if answer.get("is_multi") and isinstance(answer.get("multi_data"), list):
        return answer
    for key in ("data", "api", "print", "label"):
        found = _with_html(answer.get(key), depth + 1)
        if found:
            return found
    return None


def _reason(answer: Any) -> str:
    """AMEEX's own words on why it refused (msg, errors, any field it sent), short; never our key."""
    found: list[str] = []
    named = ("msg", "message", "messages", "error", "errors", "detail", "details", "reason")

    def walk(value: Any, label: str = "", depth: int = 0) -> None:
        if depth > 4 or len(found) >= 6:
            return
        if isinstance(value, dict):
            keys = [k for k in named if k in value] + [k for k in value if k not in named and k not in {"type", "sandbox", "login"}]
            for key in keys:
                walk(value[key], "" if key in named else str(key)[:30], depth + 1)
        elif isinstance(value, list):
            for item in value[:6]:
                walk(item, label, depth + 1)
        elif value not in (None, "", 0, False):
            text = " ".join(str(value).split())[:160]
            item = f"{label}: {text}" if label else text
            if item not in found:
                found.append(item)

    walk(answer)
    return " · ".join(found)[:300]


def clean_status(statut: Any, name: Any, color: Any) -> dict[str, str]:
    statut = re.sub(r"[^A-Z_]", "", str(statut or "").upper())[:40]
    color = str(color or "")
    return {
        "statut": statut,
        "name": str(name or statut).strip()[:80],
        "color": color if re.fullmatch(r"#[0-9a-fA-F]{3,8}", color) else "",
    }


def order_status_for(statut: str, current: str) -> str | None:
    """The order's CMS status that follows an AMEEX status (None: leave it)."""
    if current in {"cancelled", "delivered"}:
        return None
    if statut == "DELIVERED":
        return "delivered"
    if statut in NOT_PICKED_YET:
        return "processing" if current in {"pending", "confirmed"} else None
    if statut in FINAL or statut.startswith("CANCEL") or statut in {"REFUSE", "RETURNED", "PREPAR_RETURN"}:
        return None
    return "shipped" if current in {"pending", "confirmed", "processing"} else None
