"""📄 The confirmed orders in one PDF file (A4), made on the server with Python only.

Arabic is drawn with the shop's font (Alexandria, a small copy in assets/fonts/amani-pdf-*.ttf that keeps
the letters' joined forms), so the file opens the same on any phone or computer.
"""
from __future__ import annotations

import re
import struct
import zlib
from datetime import datetime
from pathlib import Path
from typing import Any

from analytics import SHOP_TZ

FONTS = Path(__file__).resolve().parent / "assets" / "fonts"
PAGE_W, PAGE_H, MARGIN = 595.28, 841.89, 30.0


# ------------------------------------------------------------------ the font
class Font:
    def __init__(self, path: Path) -> None:
        self.data = path.read_bytes()
        tables = {}
        count = struct.unpack(">H", self.data[4:6])[0]
        for i in range(count):
            tag, _, offset, length = struct.unpack(">4sIII", self.data[12 + 16 * i:28 + 16 * i])
            tables[tag.decode("latin-1")] = (offset, length)
        self.tables = tables
        head = self._table("head")
        self.units = struct.unpack(">H", head[18:20])[0]
        self.bbox = struct.unpack(">hhhh", head[36:44])
        hhea = self._table("hhea")
        self.ascent, self.descent = struct.unpack(">hh", hhea[4:8])
        metrics = struct.unpack(">H", hhea[34:36])[0]
        hmtx = self._table("hmtx")
        self.advances = [struct.unpack(">H", hmtx[4 * i:4 * i + 2])[0] for i in range(metrics)]
        self.cmap = self._read_cmap()

    def _table(self, tag: str) -> bytes:
        offset, length = self.tables[tag]
        return self.data[offset:offset + length]

    def _read_cmap(self) -> dict[int, int]:
        cmap = self._table("cmap")
        found: dict[int, int] = {}
        count = struct.unpack(">H", cmap[2:4])[0]
        subtables = [struct.unpack(">HHI", cmap[4 + 8 * i:12 + 8 * i]) for i in range(count)]
        for platform, encoding, offset in subtables:
            kind = struct.unpack(">H", cmap[offset:offset + 2])[0]
            if kind == 12 and platform in (0, 3):
                groups = struct.unpack(">I", cmap[offset + 12:offset + 16])[0]
                for g in range(groups):
                    start, end, glyph = struct.unpack(">III", cmap[offset + 16 + 12 * g:offset + 28 + 12 * g])
                    for code in range(start, end + 1):
                        found[code] = glyph + code - start
                return found
        for platform, encoding, offset in subtables:
            if struct.unpack(">H", cmap[offset:offset + 2])[0] != 4 or platform not in (0, 3):
                continue
            segments = struct.unpack(">H", cmap[offset + 6:offset + 8])[0] // 2
            base = offset + 14
            ends = struct.unpack(f">{segments}H", cmap[base:base + 2 * segments])
            starts_at = base + 2 * segments + 2
            starts = struct.unpack(f">{segments}H", cmap[starts_at:starts_at + 2 * segments])
            deltas = struct.unpack(f">{segments}h", cmap[starts_at + 2 * segments:starts_at + 4 * segments])
            ranges_at = starts_at + 4 * segments
            ranges = struct.unpack(f">{segments}H", cmap[ranges_at:ranges_at + 2 * segments])
            for s in range(segments):
                for code in range(starts[s], ends[s] + 1):
                    if code == 0xFFFF:
                        continue
                    if ranges[s] == 0:
                        glyph = (code + deltas[s]) & 0xFFFF
                    else:
                        at = ranges_at + 2 * s + ranges[s] + 2 * (code - starts[s])
                        glyph = struct.unpack(">H", cmap[at:at + 2])[0]
                        glyph = (glyph + deltas[s]) & 0xFFFF if glyph else 0
                    if glyph:
                        found[code] = glyph
            return found
        return found

    def glyph(self, char: str) -> int:
        return self.cmap.get(ord(char), self.cmap.get(0x3F, 0))

    def advance(self, glyph: int) -> int:
        return self.advances[min(glyph, len(self.advances) - 1)]

    def width(self, text: str, size: float) -> float:
        return sum(self.advance(self.glyph(c)) for c in text) * size / self.units


# ------------------------------------------------------------- Arabic letters
# letter: (isolated, final, initial, medial); a letter with only 2 forms does not join the next one
_FORMS: dict[str, tuple[int, ...]] = {}
for _code, _first, _joins in (
        (0x0621, 0xFE80, False), (0x0622, 0xFE81, False), (0x0623, 0xFE83, False), (0x0624, 0xFE85, False),
        (0x0625, 0xFE87, False), (0x0626, 0xFE89, True), (0x0627, 0xFE8D, False), (0x0628, 0xFE8F, True),
        (0x0629, 0xFE93, False), (0x062A, 0xFE95, True), (0x062B, 0xFE99, True), (0x062C, 0xFE9D, True),
        (0x062D, 0xFEA1, True), (0x062E, 0xFEA5, True), (0x062F, 0xFEA9, False), (0x0630, 0xFEAB, False),
        (0x0631, 0xFEAD, False), (0x0632, 0xFEAF, False), (0x0633, 0xFEB1, True), (0x0634, 0xFEB5, True),
        (0x0635, 0xFEB9, True), (0x0636, 0xFEBD, True), (0x0637, 0xFEC1, True), (0x0638, 0xFEC5, True),
        (0x0639, 0xFEC9, True), (0x063A, 0xFECD, True), (0x0641, 0xFED1, True), (0x0642, 0xFED5, True),
        (0x0643, 0xFED9, True), (0x0644, 0xFEDD, True), (0x0645, 0xFEE1, True), (0x0646, 0xFEE5, True),
        (0x0647, 0xFEE9, True), (0x0648, 0xFEED, False), (0x0649, 0xFEEF, False), (0x064A, 0xFEF1, True),
        (0x067E, 0xFB56, True), (0x0686, 0xFB7A, True), (0x0698, 0xFB8A, False), (0x06A4, 0xFB6A, True),
        (0x06A9, 0xFB8E, True), (0x06AF, 0xFB92, True), (0x06CC, 0xFBFC, True)):
    _FORMS[chr(_code)] = tuple(range(_first, _first + (4 if _joins else 2)))
# lam + alef: one letter (isolated, final)
_LAM_ALEF = {"آ": (0xFEF5, 0xFEF6), "أ": (0xFEF7, 0xFEF8), "إ": (0xFEF9, 0xFEFA), "ا": (0xFEFB, 0xFEFC)}
_MARKS = re.compile("[ً-ٰٟۖ-ۭـ]")  # short vowels and tatweel: left out
_ARABIC = re.compile("[؀-ۿﭐ-﷿ﹰ-﻿]")
_MIRROR = str.maketrans("()[]{}<>«»", ")(][}{><»«")


def _shape(word: str, font: Font) -> str:
    """Arabic letters in their joined forms (logical order)."""
    letters = list(_MARKS.sub("", word))
    out: list[str] = []
    i = 0
    joins_next = lambda ch: ch in _FORMS and len(_FORMS[ch]) == 4  # noqa: E731
    while i < len(letters):
        ch = letters[i]
        before = letters[i - 1] if i and out else ""
        joined_before = bool(before) and joins_next(before) and not (before == "ل" and ch in _LAM_ALEF and False)
        if ch == "ل" and i + 1 < len(letters) and letters[i + 1] in _LAM_ALEF:
            pair = _LAM_ALEF[letters[i + 1]]
            out.append(chr(pair[1] if joined_before else pair[0]))
            i += 2
            continue
        forms = _FORMS.get(ch)
        if not forms:
            out.append(ch)
            i += 1
            continue
        after = letters[i + 1] if i + 1 < len(letters) else ""
        joined_after = len(forms) == 4 and after in _FORMS
        index = (3 if joined_after else 1) if joined_before else (2 if joined_after else 0)
        form = chr(forms[index])
        out.append(form if index else ch)  # the isolated form is the plain letter
        i += 1
    # a form the font does not have: its plain letter
    return "".join(c if ord(c) in font.cmap else (next((k for k, f in _FORMS.items() if ord(c) in f), c)) for c in out)


def visual(text: str, font: Font) -> tuple[str, bool]:
    """The line as drawn from left to right, and whether it reads right to left."""
    text = re.sub(r"\s+", " ", text).strip()
    if not _ARABIC.search(text):
        return text, False
    words = text.split(" ")
    # per word: "r" Arabic, "l" Latin letters or digits, "n" neither (like "-" or "×")
    kinds = ["r" if _ARABIC.search(w) else "l" if re.search(r"[A-Za-z0-9À-ÖØ-öø-ÿ]", w)
             else "n" for w in words]
    for i, kind in enumerate(kinds):  # a neutral word between two Latin words stays with them
        if kind == "n":
            after = next((k for k in kinds[i + 1:] if k != "n"), "r")
            before = next((k for k in reversed(kinds[:i]) if k != "n"), "r")
            kinds[i] = "l" if before == after == "l" else "r"
    runs: list[tuple[bool, list[str]]] = []
    for word, kind in zip(words, kinds):
        rtl = kind == "r"
        if runs and runs[-1][0] == rtl:
            runs[-1][1].append(word)
        else:
            runs.append((rtl, [word]))
    parts = []
    for rtl, words in reversed(runs):
        if rtl:
            parts.append(" ".join(_shape(w, font)[::-1].translate(_MIRROR) for w in reversed(words)))
        else:
            parts.append(" ".join(words))
    return " ".join(parts), True


# ------------------------------------------------------------------- the PDF
class Pdf:
    def __init__(self) -> None:
        self.fonts = {"R": Font(FONTS / "amani-pdf-400.ttf"), "B": Font(FONTS / "amani-pdf-700.ttf")}
        self.used = {"R": set(), "B": set()}
        self.pages: list[list[str]] = []
        self.page: list[str] = []

    def new_page(self) -> None:
        self.page = []
        self.pages.append(self.page)

    def text(self, x: float, y: float, value: str, size: float = 10, bold: bool = False,
             align: str = "auto", color: tuple[float, float, float] = (0, 0, 0), right: float | None = None) -> float:
        """Draws one line. y is the baseline from the top. align auto: Arabic to the right edge, else the left.
        Returns the drawn width."""
        key = "B" if bold else "R"
        font = self.fonts[key]
        line, rtl = visual(value, font)
        width = font.width(line, size)
        if align == "auto":
            align = "right" if rtl else "left"
        edge = right if right is not None else PAGE_W - MARGIN
        left = edge - width if align == "right" else (x + (edge - x - width) / 2 if align == "center" else x)
        glyphs = [font.glyph(c) for c in line]
        self.used[key].update(glyphs)
        hexed = "".join(f"{g:04X}" for g in glyphs)
        self.page.append(f"BT {color[0]:.3f} {color[1]:.3f} {color[2]:.3f} rg /F{key} {size:.2f} Tf "
                         f"{left:.2f} {PAGE_H - y:.2f} Td <{hexed}> Tj ET")
        return width

    def wrap(self, value: str, size: float, width: float, bold: bool = False) -> list[str]:
        font = self.fonts["B" if bold else "R"]
        lines, line = [], ""
        for word in re.sub(r"\s+", " ", value).strip().split(" "):
            test = f"{line} {word}".strip()
            if line and font.width(visual(test, font)[0], size) > width:
                lines.append(line)
                line = word
            else:
                line = test
        if line:
            lines.append(line)
        return lines or [""]

    def rect(self, x: float, y: float, w: float, h: float, stroke: tuple[float, float, float] | None = (0, 0, 0),
             fill: tuple[float, float, float] | None = None, width: float = 0.8) -> None:
        ops = f"{width:.2f} w "
        if stroke:
            ops += f"{stroke[0]:.3f} {stroke[1]:.3f} {stroke[2]:.3f} RG "
        if fill:
            ops += f"{fill[0]:.3f} {fill[1]:.3f} {fill[2]:.3f} rg "
        ops += f"{x:.2f} {PAGE_H - y - h:.2f} {w:.2f} {h:.2f} re " + ("B" if fill and stroke else "f" if fill else "S")
        self.page.append(ops)

    def line(self, x1: float, y1: float, x2: float, y2: float, color=(0.75, 0.75, 0.75), width: float = 0.6) -> None:
        self.page.append(f"{width:.2f} w {color[0]:.3f} {color[1]:.3f} {color[2]:.3f} RG "
                         f"{x1:.2f} {PAGE_H - y1:.2f} m {x2:.2f} {PAGE_H - y2:.2f} l S")

    def output(self) -> bytes:
        objects: list[bytes] = []

        def add(body: bytes) -> int:
            objects.append(body)
            return len(objects)

        def stream(data: bytes, extra: str = "") -> bytes:
            packed = zlib.compress(data, 9)
            return f"<< /Length {len(packed)} /Filter /FlateDecode{extra} >>\nstream\n".encode() + packed + b"\nendstream"

        font_refs = {}
        for key, font in self.fonts.items():
            file_ref = add(stream(font.data, f" /Length1 {len(font.data)}"))
            scale = 1000 / font.units
            bbox = " ".join(str(round(v * scale)) for v in font.bbox)
            descriptor = add((f"<< /Type /FontDescriptor /FontName /Alexandria-{key} /Flags 4 /FontBBox [{bbox}] "
                              f"/ItalicAngle 0 /Ascent {round(font.ascent * scale)} /Descent {round(font.descent * scale)} "
                              f"/CapHeight {round(font.ascent * scale)} /StemV 80 /FontFile2 {file_ref} 0 R >>").encode())
            widths = " ".join(f"{g} [{round(font.advance(g) * scale)}]" for g in sorted(self.used[key]))
            cid = add((f"<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Alexandria-{key} "
                       f"/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> "
                       f"/FontDescriptor {descriptor} 0 R /W [{widths}] /DW 500 /CIDToGIDMap /Identity >>").encode())
            back = {}
            for code, glyph in font.cmap.items():
                if glyph in self.used[key] and glyph not in back and code < 0x10000:
                    back[glyph] = code
            entries = "".join(f"<{g:04X}> <{c:04X}>\n" for g, c in sorted(back.items()))
            cmap = ("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) "
                    "/Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def "
                    "1 begincodespacerange <0000> <FFFF> endcodespacerange\n"
                    f"{len(back)} beginbfchar\n{entries}endbfchar endcmap CMapName currentdict /CMap defineresource pop end end")
            to_unicode = add(stream(cmap.encode()))
            font_refs[key] = add((f"<< /Type /Font /Subtype /Type0 /BaseFont /Alexandria-{key} /Encoding /Identity-H "
                                  f"/DescendantFonts [{cid} 0 R] /ToUnicode {to_unicode} 0 R >>").encode())
        pages_ref = len(objects) + 2 * len(self.pages) + 1
        kids = []
        for page in self.pages:
            content = add(stream("\n".join(page).encode()))
            kids.append(add((f"<< /Type /Page /Parent {pages_ref} 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
                             f"/Resources << /Font << /FR {font_refs['R']} 0 R /FB {font_refs['B']} 0 R >> >> "
                             f"/Contents {content} 0 R >>").encode()))
        add(f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>".encode())
        catalog = add(f"<< /Type /Catalog /Pages {pages_ref} 0 R >>".encode())
        out = bytearray(b"%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")
        offsets = []
        for number, body in enumerate(objects, 1):
            offsets.append(len(out))
            out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
        xref = len(out)
        out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
        out += "".join(f"{o:010d} 00000 n \n" for o in offsets).encode()
        out += f"trailer\n<< /Size {len(objects) + 1} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
        return bytes(out)


# --------------------------------------------------------------- the orders
GREEN, GOLD, GREY = (0.039, 0.227, 0.165), (0.773, 0.627, 0.349), (0.4, 0.4, 0.4)


def _money(value: Any) -> str:
    amount = float(value or 0)
    return (f"{amount:,.2f}".rstrip("0").rstrip(".")).replace(",", " ") + " DH"


def _when(iso: str) -> str:
    try:
        return datetime.fromisoformat(str(iso).replace("Z", "+00:00")).astimezone(SHOP_TZ).strftime("%d/%m/%Y %H:%M")
    except ValueError:
        return ""


def confirmed_orders_pdf(orders: list[dict[str, Any]], made_at: datetime) -> bytes:
    pdf = Pdf()
    pdf.new_page()
    inner = PAGE_W - 2 * MARGIN
    total = sum(float(o.get("total") or 0) for o in orders)
    # the header
    pdf.text(MARGIN, 52, "AMANI", size=24, bold=True, color=GREEN)
    pdf.text(MARGIN, 66, "Boutique Amani", size=10, bold=True, color=GOLD)
    pdf.text(0, 44, "الطلبات المؤكدة", size=18, bold=True, color=GREEN)
    pdf.text(0, 62, f"{len(orders)} طلب · المجموع {_money(total)}", size=11)
    pdf.text(0, 77, made_at.strftime("%d/%m/%Y %H:%M"), size=9, color=GREY, align="right")
    pdf.rect(MARGIN, 86, inner / 2, 2.2, stroke=None, fill=(0.757, 0.153, 0.176))
    pdf.rect(MARGIN + inner / 2, 86, inner / 2, 2.2, stroke=None, fill=(0, 0.384, 0.2))
    y = 102.0
    if not orders:
        pdf.text(MARGIN, y + 30, "ما كاين حتى طلب مؤكد دابا.", size=13, align="center")
    for number, order in enumerate(orders, 1):
        customer, draft = order.get("customer") or {}, order.get("ameex_draft") or {}
        name = customer.get("name") or ""
        latin = draft.get("name") or ""
        address_lines = pdf.wrap(customer.get("address") or "", 10, inner - 24)
        items = []
        for item in order.get("items") or []:
            variants = " ".join(v.get("option", "") for v in item.get("variants") or [] if v.get("option"))
            items.extend(pdf.wrap(f"{item.get('quantity', 1)} × {item.get('title', '')}{(' - ' + variants) if variants else ''}"
                                  f" : {_money(item.get('line_total'))}", 10, inner - 24))
        height = 64 + 14 * len(address_lines) + 14 * len(items) + (12 if draft.get("city") else 0)
        if y + height > PAGE_H - 40:
            pdf.new_page()
            y = 40.0
        pdf.rect(MARGIN, y, inner, height, stroke=(0.2, 0.2, 0.2), width=0.9)
        right = PAGE_W - MARGIN - 12
        # first row: the number in the list, the order number and its time
        pdf.rect(MARGIN, y, inner, 22, stroke=None, fill=(0.94, 0.96, 0.95))
        pdf.text(MARGIN + 12, y + 15, f"#{number}   {order.get('order_number', '')}", size=10, bold=True, color=GREEN)
        pdf.text(0, y + 15, _when(order.get("created_at", "")), size=9, color=GREY, align="right", right=right)
        row = y + 40
        pdf.text(0, row, name + (f"  ({latin})" if latin and latin.lower() != name.lower() else ""), size=12, bold=True, right=right, align="right")
        pdf.text(MARGIN + 12, row, str(customer.get("phone") or ""), size=13, bold=True, align="left")
        row += 15
        if draft.get("city"):
            pdf.text(0, row, f"المدينة: {draft['city']}", size=10, bold=True, right=right, align="right")
            row += 12
        for line in address_lines:
            pdf.text(0, row, line, size=10, right=right, align="right")
            row += 14
        pdf.line(MARGIN + 12, row - 6, PAGE_W - MARGIN - 12, row - 6)
        row += 6
        for line in items:
            pdf.text(0, row, line, size=10, right=right, align="right")
            row += 14
        pdf.text(MARGIN + 12, y + height - 10, f"المبلغ: {_money(order.get('total'))}", size=12, bold=True, color=GREEN, align="left")
        y += height + 10
    for index, page in enumerate(pdf.pages, 1):
        pdf.page = page
        pdf.text(MARGIN, PAGE_H - 18, f"{index} / {len(pdf.pages)}", size=8, color=GREY, align="center")
        pdf.text(MARGIN, PAGE_H - 18, "boutiqueamani-maroc.com", size=8, color=GREY, align="left")
    return pdf.output()
