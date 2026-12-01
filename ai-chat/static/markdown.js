/* Small, safe Markdown renderer for chat answers.
 * Everything is HTML-escaped first; only the tags produced here reach the page.
 * Handles: code blocks (also unfinished ones while streaming), inline code,
 * headings, bold/italic/strike, links, lists (nested), tables, quotes, rules.
 */
(function () {
  "use strict";

  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

  function safeUrl(url) {
    const u = url.trim().replace(/&amp;/g, "&");
    if (/^https?:\/\//i.test(u) || /^mailto:/i.test(u)) return esc(u);
    return null;
  }

  // ---------------------------------------------------------------- inline
  function inline(text) {
    const slots = [];
    const keep = (html) => "\u0000" + (slots.push(html) - 1) + "\u0000";

    // inline code first: nothing inside it is formatted
    text = text.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (_, __, code) =>
      keep("<code>" + esc(code.trim() === "" ? code : code.replace(/^ (.*) $/, "$1")) + "</code>"));

    text = esc(text);

    // images are shown as links (no remote loading)
    text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, alt, url) => {
      const u = safeUrl(url);
      return u ? keep(`<a href="${u}" target="_blank" rel="noopener noreferrer">🖼 ${alt || u}</a>`) : m;
    });
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, label, url) => {
      const u = safeUrl(url);
      return u ? keep(`<a href="${u}" target="_blank" rel="noopener noreferrer">${label}</a>`) : m;
    });
    text = text.replace(/(^|[\s(])((?:https?:\/\/)[^\s<]+[^\s<.,;:!?)\]'"])/g, (m, pre, url) => {
      const u = safeUrl(url);
      return u ? pre + keep(`<a href="${u}" target="_blank" rel="noopener noreferrer">${url}</a>`) : m;
    });

    text = text
      .replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, "<strong><em>$1</em></strong>")
      .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>")
      .replace(/__(?=\S)([\s\S]*?\S)__(?!\w)/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, "$1<em>$2</em>")
      .replace(/(^|[^_\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![_\w])/g, "$1<em>$2</em>")
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>")
      .replace(/  \n/g, "<br>");

    return text.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[+i]);
  }

  // ---------------------------------------------------------------- blocks
  const RE = {
    fence: /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)[^\n]*$/,
    heading: /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^\s{0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^\s{0,3}>\s?(.*)$/,
    list: /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
  };

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
    return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  }

  function renderTable(lines) {
    const head = splitRow(lines[0]);
    const aligns = splitRow(lines[1]).map((c) =>
      c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : c.startsWith(":") ? "left" : "");
    const cell = (tag, c, i) => `<${tag}${aligns[i] ? ` class="al-${aligns[i]}"` : ""} dir="auto">${inline(c)}</${tag}>`;
    let html = '<div class="table-wrap"><table><thead><tr>' + head.map((c, i) => cell("th", c, i)).join("") + "</tr></thead><tbody>";
    for (const row of lines.slice(2)) {
      const cells = splitRow(row);
      html += "<tr>" + head.map((_, i) => cell("td", cells[i] || "", i)).join("") + "</tr>";
    }
    return html + "</tbody></table></div>";
  }

  function renderList(lines) {
    // lines: raw lines belonging to one list (items + continuation lines)
    const items = [];
    const base = lines[0].match(RE.list)[1].length;
    const ordered = /\d/.test(lines[0].match(RE.list)[2]);
    const start = ordered ? parseInt(lines[0].match(RE.list)[2], 10) : 1;
    for (const line of lines) {
      const m = line.match(RE.list);
      if (m && m[1].length <= base + 1) items.push([m[3]]);
      else if (items.length) items[items.length - 1].push(line.replace(new RegExp("^\\s{0," + (base + 4) + "}"), ""));
    }
    const tag = ordered ? "ol" : "ul";
    const attr = ordered && start !== 1 ? ` start="${start}"` : "";
    return `<${tag}${attr} dir="auto">` + items.map((parts) => {
      let first = parts[0];
      let task = "";
      const t = first.match(/^\[([ xX])\]\s+(.*)$/);
      if (t) { task = `<input type="checkbox" disabled${t[1] !== " " ? " checked" : ""}> `; first = t[2]; }
      const rest = parts.slice(1).join("\n");
      const restHtml = rest.trim() ? blocks(rest) : "";
      return `<li>${task}${inline(first)}${restHtml}</li>`;
    }).join("") + `</${tag}>`;
  }

  function blocks(src) {
    const lines = src.replace(/\r\n?/g, "\n").split("\n");
    let out = "";
    let i = 0;
    let para = [];
    const flush = () => {
      if (para.length) out += `<p dir="auto">${inline(para.join("\n"))}</p>`;
      para = [];
    };

    while (i < lines.length) {
      const line = lines[i];
      let m;

      if ((m = line.match(RE.fence))) {
        flush();
        const fence = m[1];
        const lang = m[2] || "";
        const body = [];
        i++;
        let closed = false;
        while (i < lines.length) {
          if (lines[i].trim().startsWith(fence[0].repeat(fence.length)) && lines[i].trim().replace(/[`~]/g, "") === "") { closed = true; i++; break; }
          body.push(lines[i]);
          i++;
        }
        out += codeBlock(body.join("\n"), lang, !closed);
        continue;
      }
      if (!line.trim()) { flush(); i++; continue; }
      if ((m = line.match(RE.heading))) {
        flush();
        const level = Math.min(m[1].length + 1, 6); // h1 inside a message looks too big
        out += `<h${level} dir="auto">${inline(m[2])}</h${level}>`;
        i++;
        continue;
      }
      if (RE.hr.test(line) && !para.length) { flush(); out += "<hr>"; i++; continue; }
      if (line.includes("|") && i + 1 < lines.length && RE.tableSep.test(lines[i + 1]) && lines[i + 1].includes("-")) {
        flush();
        const rows = [line, lines[i + 1]];
        i += 2;
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(lines[i++]);
        out += renderTable(rows);
        continue;
      }
      if (RE.quote.test(line)) {
        flush();
        const q = [];
        while (i < lines.length && (m = lines[i].match(RE.quote))) { q.push(m[1]); i++; }
        out += `<blockquote dir="auto">${blocks(q.join("\n"))}</blockquote>`;
        continue;
      }
      if ((m = line.match(RE.list)) && (!para.length || m[1].length === 0)) {
        flush();
        const listLines = [];
        const indent = m[1].length;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            // a blank line ends the list unless the next line continues it
            const next = lines[i + 1];
            if (next !== undefined && (RE.list.test(next) || /^\s{2,}\S/.test(next))) { listLines.push(""); i++; continue; }
            break;
          }
          const lm = l.match(RE.list);
          if (lm && lm[1].length < indent) break;
          // "- item" followed by "1. item" at the same level starts a new list
          if (lm && lm[1].length <= indent + 1 && listLines.length && /\d/.test(lm[2]) !== /\d/.test(m[2])) break;
          if (!lm && !/^\s+\S/.test(l) && listLines.length && !listLines[listLines.length - 1].trim()) break;
          if (!lm && RE.fence.test(l) && !/^\s+/.test(l)) break;
          listLines.push(l);
          i++;
        }
        out += renderList(listLines);
        continue;
      }
      para.push(line);
      i++;
    }
    flush();
    return out;
  }

  function codeBlock(code, lang, open) {
    const label = esc(lang || "code");
    return `<div class="code${open ? " streaming" : ""}"><div class="code-head"><span>${label}</span>` +
      `<button class="copy-code" type="button" data-copy-code>نسخ</button></div>` +
      `<pre dir="ltr"><code>${esc(code)}</code></pre></div>`;
  }

  window.renderMarkdown = function (src) {
    return blocks(String(src || ""));
  };
  window.escapeHtml = esc;
})();
