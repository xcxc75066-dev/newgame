/* AI Chat — front end (no framework, no outside scripts). */
(function () {
  "use strict";

  // ------------------------------------------------------------------ helpers
  const $ = (id) => document.getElementById(id);
  const esc = window.escapeHtml;
  const md = window.renderMarkdown;
  const uid = () => {
    const a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  };
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem("aichat." + key); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem("aichat." + key, JSON.stringify(value)); } catch { /* private mode */ } },
  };
  const ICON = {
    copy: '<svg viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7.5a2 2 0 002 2h2.5"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    retry: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0113.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.7 5.6L4 15.5M4 20v-4.5h4.5"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 4 3v2H6v-2l4-3-1-6zM12 15v5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4.5h6V7"/></svg>',
    rename: '<svg viewBox="0 0 24 24"><path d="M4 20h16M6 16l9.5-9.5a2 2 0 013 3L9 19H6v-3z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    alert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/></svg>',
    chevron: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
  };
  const PROVIDER_COLORS = {
    openai: "#10a37f", anthropic: "#d97757", google: "#4285f4", "meta-llama": "#0866ff",
    mistralai: "#fa520f", deepseek: "#4d6bfe", "x-ai": "#5b5b66", qwen: "#615ced",
    cohere: "#39594d", perplexity: "#20808d", microsoft: "#00a4ef", nvidia: "#76b900",
    amazon: "#ff9900", moonshotai: "#16191e", "z-ai": "#3859ff", minimax: "#e2167e",
  };
  const PROVIDER_NAMES = {
    openai: "OpenAI", anthropic: "Anthropic", google: "Google", "meta-llama": "Meta",
    mistralai: "Mistral", deepseek: "DeepSeek", "x-ai": "xAI", qwen: "Qwen", cohere: "Cohere",
    perplexity: "Perplexity", microsoft: "Microsoft", nvidia: "NVIDIA", amazon: "Amazon",
    moonshotai: "Moonshot", "z-ai": "Z.ai", minimax: "MiniMax", openrouter: "OpenRouter",
  };
  const PREFERRED_DEFAULTS = [
    "anthropic/claude-sonnet-4.5", "anthropic/claude-sonnet-4", "openai/gpt-5", "google/gemini-2.5-pro",
    "openai/gpt-4o", "openai/gpt-4o-mini",
  ];

  function providerColor(p) {
    if (PROVIDER_COLORS[p]) return PROVIDER_COLORS[p];
    let h = 0;
    for (const c of p || "?") h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h} 55% 48%)`;
  }
  const providerName = (p) => PROVIDER_NAMES[p] || (p ? p.replace(/[-_]/g, " ") : "");
  // The CSP forbids inline style attributes, so colours are set through the DOM.
  function setLogo(el, model) {
    el.style.setProperty("--logo", providerColor(model ? model.provider : ""));
    el.textContent = (providerName(model ? model.provider : "") || model?.name || "·").trim().charAt(0);
  }
  function logoEl(model) {
    const span = document.createElement("span");
    span.className = "model-logo";
    setLogo(span, model);
    return span;
  }

  const fmtPrice = (perToken) => {
    if (perToken == null) return "—";
    const m = perToken * 1e6;
    if (m === 0) return "0";
    if (m < 0.01) return "$" + m.toFixed(4);
    if (m < 1) return "$" + m.toFixed(2);
    return "$" + (Math.round(m * 100) / 100).toString();
  };
  const fmtCtx = (n) => !n ? "" : n >= 1e6 ? (n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "M" : Math.round(n / 1000) + "K";
  const fmtMoney = (v) => {
    if (v == null || isNaN(v)) return "—";
    const abs = Math.abs(v);
    const digits = abs >= 100 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 3 : 4;
    return (v < 0 ? "-$" : "$") + abs.toFixed(digits);
  };
  const fmtCost = (v) => (v == null ? "" : v === 0 ? "$0" : v < 0.0001 ? "<$0.0001" : "$" + v.toFixed(v < 0.01 ? 4 : 3));

  function toast(text, type = "") {
    const t = document.createElement("div");
    t.className = "toast " + type;
    t.textContent = text;
    $("toasts").appendChild(t);
    setTimeout(() => t.remove(), type === "error" ? 5000 : 2200);
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
      body: opts.body && typeof opts.body !== "string" ? JSON.stringify(opts.body) : opts.body,
      credentials: "same-origin",
      cache: "no-store",
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    if (!res.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
    return data;
  }

  async function copyText(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    if (btn) {
      const old = btn.innerHTML;
      btn.innerHTML = btn.classList.contains("copy-code") ? "تم النسخ ✓" : ICON.check;
      setTimeout(() => { btn.innerHTML = old; }, 1400);
    } else toast("تم النسخ");
  }

  // ------------------------------------------------------------------ state
  const S = {
    models: [],
    modelMap: new Map(),
    model: store.get("model", ""),
    favs: new Set(store.get("favs", [])),
    recent: store.get("recent", []),
    system: store.get("system", ""),
    temperature: store.get("temperature", null),
    theme: store.get("theme", "auto"),
    web: store.get("web", false),
    think: store.get("think", false),
    chats: [],
    chat: null,          // { id, title, model, pinned, messages, saved }
    controller: null,
    attachments: [],     // data URLs waiting in the composer
    credits: null,
    pickerFilter: "all",
    pickerSort: store.get("sort", "provider"),
    pickerIndex: 0,
    pickerRows: [],
  };
  const currentModel = () => S.modelMap.get(S.model) || null;

  // ------------------------------------------------------------------ theme
  function applyTheme() {
    if (S.theme === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", S.theme);
    document.querySelectorAll("#themeSeg button").forEach((b) => b.classList.toggle("active", b.dataset.theme === S.theme));
  }

  // ------------------------------------------------------------------ credits
  async function loadCredits(force) {
    const btn = $("credits");
    btn.classList.add("loading");
    try {
      const c = await api("api/credits" + (force ? "?refresh=1" : ""));
      const before = S.credits && S.credits.remaining;
      S.credits = c;
      const value = c.remaining != null ? c.remaining : null;
      $("creditsValue").textContent = value != null ? fmtMoney(value) : "−" + fmtMoney(c.used);
      btn.classList.remove("ok", "low", "empty");
      if (value != null) btn.classList.add(value <= 0 ? "empty" : value < 1 ? "low" : "ok");
      else btn.classList.add("ok");
      btn.title = value != null
        ? `الرصيد المتبقي: ${fmtMoney(value)} — المستعمل: ${fmtMoney(c.used)}`
        : `المستعمل: ${fmtMoney(c.used)} (بدون حد)`;
      if (before != null && value != null && before !== value) {
        btn.classList.remove("bump"); void btn.offsetWidth; btn.classList.add("bump");
      }
      renderCreditCard();
    } catch (e) {
      $("creditsValue").textContent = "—";
      btn.title = "تعذر قراءة الرصيد: " + e.message;
      if (force) toast("تعذر قراءة الرصيد: " + e.message, "error");
    } finally {
      btn.classList.remove("loading");
    }
  }
  function renderCreditCard() {
    const c = S.credits;
    if (!c) return;
    $("creditCard").innerHTML =
      `<div class="c"><span>المتبقي</span><b>${fmtMoney(c.remaining)}</b></div>` +
      `<div class="c"><span>المستعمل</span><b>${fmtMoney(c.used)}</b></div>` +
      `<div class="c"><span>الإجمالي</span><b>${c.total != null ? fmtMoney(c.total) : "∞"}</b></div>`;
  }

  // ------------------------------------------------------------------ models
  async function loadModels(force) {
    try {
      const data = await api("api/models" + (force ? "?refresh=1" : ""));
      S.models = data.models || [];
      S.modelMap = new Map(S.models.map((m) => [m.id, m]));
      if (!S.modelMap.has(S.model)) {
        S.model = PREFERRED_DEFAULTS.find((id) => S.modelMap.has(id)) || (S.models[0] && S.models[0].id) || "";
      }
      renderModelButton();
      if ($("picker").open) renderPicker();
    } catch (e) {
      $("modelSub").textContent = "تعذر تحميل النماذج";
      toast("تعذر تحميل النماذج: " + e.message, "error");
    }
  }

  function selectModel(id) {
    if (!S.modelMap.has(id)) return;
    S.model = id;
    store.set("model", id);
    S.recent = [id, ...S.recent.filter((x) => x !== id)].slice(0, 6);
    store.set("recent", S.recent);
    renderModelButton();
  }

  function renderModelButton() {
    const m = currentModel();
    setLogo($("modelLogo"), m);
    $("modelName").textContent = m ? m.name : (S.model || "اختر النموذج");
    if (m) {
      const bits = [providerName(m.provider)];
      if (m.free) bits.push("مجاني");
      else bits.push(`${fmtPrice(m.prompt)} / ${fmtPrice(m.completion)}`);
      if (m.context) bits.push(fmtCtx(m.context));
      $("modelSub").textContent = bits.join(" · ");
      $("welcomeModel").textContent = `${m.name} · ${providerName(m.provider)}`;
    }
    const vision = !!(m && m.vision);
    $("attachBtn").disabled = !vision;
    $("attachBtn").title = vision ? "إرفاق صورة" : "هذا النموذج لا يدعم الصور";
    const reasoning = !!(m && m.reasoning);
    $("thinkBtn").disabled = !reasoning;
    $("thinkBtn").title = reasoning ? "تفكير أعمق" : "هذا النموذج لا يدعم التفكير";
    $("input").placeholder = m && m.image_out ? "صِف الصورة التي تريدها، أو أرفق صورة لتعديلها…" : "اكتب رسالتك…";
  }

  function modelMatches(m, q) {
    if (!q) return true;
    const hay = (m.id + " " + m.name + " " + providerName(m.provider)).toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }

  function renderPicker() {
    const q = $("modelSearch").value.trim();
    const f = S.pickerFilter;
    let list = S.models.filter((m) => modelMatches(m, q) &&
      (f === "all" || (f === "fav" && S.favs.has(m.id)) || (f === "vision" && m.vision) ||
       (f === "reasoning" && m.reasoning) || (f === "free" && m.free) || (f === "image" && m.image_out)));

    const sort = S.pickerSort;
    const price = (m) => (m.prompt || 0) + (m.completion || 0);
    if (sort === "new") list.sort((a, b) => b.created - a.created);
    else if (sort === "cheap") list.sort((a, b) => price(a) - price(b));
    else if (sort === "context") list.sort((a, b) => b.context - a.context);

    const groups = [];
    if (!q && f === "all" && sort === "provider") {
      const favs = list.filter((m) => S.favs.has(m.id));
      if (favs.length) groups.push(["★ المفضلة", favs]);
      const recent = S.recent.map((id) => S.modelMap.get(id)).filter((m) => m && !S.favs.has(m.id)).slice(0, 4);
      if (recent.length) groups.push(["استُعملت مؤخراً", recent]);
      const byProvider = new Map();
      for (const m of list) {
        if (!byProvider.has(m.provider)) byProvider.set(m.provider, []);
        byProvider.get(m.provider).push(m);
      }
      for (const [p, ms] of byProvider) groups.push([providerName(p), ms]);
    } else {
      groups.push(["", list]);
    }

    const box = $("pickerList");
    box.textContent = "";
    S.pickerRows = [];
    const frag = document.createDocumentFragment();
    for (const [title, ms] of groups) {
      if (!ms.length) continue;
      if (title) {
        const g = document.createElement("div");
        g.className = "p-group";
        g.textContent = title;
        frag.appendChild(g);
      }
      for (const m of ms) {
        const row = document.createElement("div");
        row.className = "p-row" + (m.id === S.model ? " selected" : "");
        row.setAttribute("role", "option");
        row.dataset.id = m.id;
        const tags = [];
        if (m.free) tags.push('<span class="tag free">FREE</span>');
        if (m.vision) tags.push('<span class="tag vision">صور</span>');
        if (m.reasoning) tags.push('<span class="tag think">تفكير</span>');
        if (m.image_out) tags.push('<span class="tag gen">يولّد صور</span>');
        if (m.context) tags.push(`<span class="tag">${fmtCtx(m.context)}</span>`);
        row.innerHTML =
          `<span class="slot"></span>` +
          `<div class="p-main"><div class="p-name">${tags.join("")}<span class="n">${esc(m.name)}</span></div>` +
          `<div class="p-id">${esc(m.id)}</div></div>` +
          `<div class="p-price">${m.free ? '<span class="free-label">مجاني</span>' : `${fmtPrice(m.prompt)} / ${fmtPrice(m.completion)}<small>per 1M tokens</small>`}</div>` +
          `<button class="star${S.favs.has(m.id) ? " on" : ""}" title="مفضلة" aria-label="مفضلة">${ICON.star}</button>`;
        row.querySelector(".slot").replaceWith(logoEl(m));
        row.title = m.description || m.id;
        frag.appendChild(row);
        S.pickerRows.push(row);
      }
    }
    box.appendChild(frag);
    if (!S.pickerRows.length) {
      box.innerHTML = `<div class="p-empty">${S.models.length ? "لا توجد نتائج" : "جارٍ تحميل النماذج…"}</div>`;
    }
    const sel = S.pickerRows.findIndex((r) => r.dataset.id === S.model);
    S.pickerIndex = q ? 0 : Math.max(0, sel);
    highlightPicker(!q);
    const n = list.length;
    $("pickerCount").textContent = `${n} نموذج`;
  }

  function highlightPicker(scroll) {
    S.pickerRows.forEach((r, i) => r.classList.toggle("kb", i === S.pickerIndex));
    const r = S.pickerRows[S.pickerIndex];
    if (r && scroll) r.scrollIntoView({ block: "nearest" });
  }

  function openPicker() {
    $("modelSearch").value = "";
    document.querySelectorAll("#pickerFilters .chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === S.pickerFilter));
    $("modelSort").value = S.pickerSort;
    renderPicker();
    $("picker").showModal();
    setTimeout(() => $("modelSearch").focus(), 30);
    if (!S.models.length) loadModels(false);
  }

  // ------------------------------------------------------------------ chat list
  async function loadChats() {
    try {
      const data = await api("api/chats");
      S.chats = data.chats || [];
    } catch (e) {
      toast("تعذر تحميل المحادثات: " + e.message, "error");
    }
    renderChatList();
  }

  function groupLabel(ts) {
    const d = new Date(ts);
    const now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 864e5);
    if (diff <= 0) return "اليوم";
    if (diff === 1) return "أمس";
    if (diff < 7) return "آخر 7 أيام";
    if (diff < 30) return "آخر 30 يوماً";
    return d.toLocaleDateString("ar-MA", { year: "numeric", month: "long" });
  }

  function renderChatList() {
    const q = $("chatSearch").value.trim().toLowerCase();
    const list = S.chats.filter((c) => !q || c.title.toLowerCase().includes(q));
    const box = $("chatList");
    box.textContent = "";
    if (!list.length) {
      box.innerHTML = `<div class="chat-empty">${q ? "لا توجد نتائج" : "لا توجد محادثات بعد"}</div>`;
      return;
    }
    let lastGroup = null;
    let groupEl = null;
    for (const c of list) {
      const label = c.pinned ? "مثبّتة" : groupLabel(c.updated_at);
      if (label !== lastGroup) {
        groupEl = document.createElement("div");
        groupEl.className = "chat-group";
        groupEl.innerHTML = `<div class="chat-group-title">${esc(label)}</div>`;
        box.appendChild(groupEl);
        lastGroup = label;
      }
      const item = document.createElement("div");
      item.className = "chat-item" + (S.chat && S.chat.id === c.id ? " active" : "");
      item.dataset.id = c.id;
      item.innerHTML = `<span class="title" dir="auto">${esc(c.title)}</span>` +
        (c.pinned ? '<span class="pin">●</span>' : "") +
        `<button class="more" title="خيارات" aria-label="خيارات">${ICON.more}</button>`;
      groupEl.appendChild(item);
    }
  }

  function closeMenu() { document.querySelectorAll(".menu").forEach((m) => m.remove()); }

  function chatMenu(chatId, anchor) {
    closeMenu();
    const c = S.chats.find((x) => x.id === chatId);
    if (!c) return;
    const menu = document.createElement("div");
    menu.className = "menu";
    menu.innerHTML =
      `<button data-act="rename">${ICON.rename}<span>إعادة التسمية</span></button>` +
      `<button data-act="pin">${ICON.pin}<span>${c.pinned ? "إلغاء التثبيت" : "تثبيت"}</span></button>` +
      `<button data-act="delete" class="danger">${ICON.trash}<span>حذف</span></button>`;
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const top = Math.min(r.bottom + 4, innerHeight - menu.offsetHeight - 8);
    menu.style.top = top + "px";
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + "px";
    menu.addEventListener("click", async (e) => {
      const act = e.target.closest("button")?.dataset.act;
      closeMenu();
      if (act === "rename") startRename(chatId);
      if (act === "pin") {
        c.pinned = c.pinned ? 0 : 1;
        if (S.chat && S.chat.id === chatId) S.chat.pinned = c.pinned;
        S.chats.sort((a, b) => b.pinned - a.pinned || b.updated_at - a.updated_at);
        renderChatList();
        api("api/chats/" + chatId, { method: "PATCH", body: { pinned: c.pinned } }).catch((er) => toast(er.message, "error"));
      }
      if (act === "delete") {
        if (!confirm("حذف هذه المحادثة نهائياً؟")) return;
        await api("api/chats/" + chatId, { method: "DELETE" }).catch((er) => toast(er.message, "error"));
        S.chats = S.chats.filter((x) => x.id !== chatId);
        if (S.chat && S.chat.id === chatId) newChat();
        renderChatList();
      }
    });
  }

  function startRename(chatId) {
    const item = document.querySelector(`.chat-item[data-id="${chatId}"]`);
    const c = S.chats.find((x) => x.id === chatId);
    if (!item || !c) return;
    const input = document.createElement("input");
    input.className = "rename";
    input.value = c.title;
    input.dir = "auto";
    item.querySelector(".title").replaceWith(input);
    input.focus(); input.select();
    let done = false;
    const finish = (save) => {
      if (done) return; done = true;
      const title = input.value.trim();
      if (save && title && title !== c.title) {
        c.title = title;
        if (S.chat && S.chat.id === chatId) S.chat.title = title;
        api("api/chats/" + chatId, { method: "PATCH", body: { title } }).catch((e) => toast(e.message, "error"));
      }
      renderChatList();
    };
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("click", (e) => e.stopPropagation());
  }

  // ------------------------------------------------------------------ open / new chat
  function newChat() {
    if (S.controller) stopStream();
    S.chat = { id: uid(), title: "", model: S.model, pinned: 0, messages: [], saved: false };
    history.replaceState(null, "", location.pathname);
    renderThread();
    renderChatList();
    closeSidebarMobile();
    $("input").focus();
  }

  async function openChat(id) {
    if (S.controller) stopStream();
    try {
      const c = await api("api/chats/" + id);
      S.chat = { ...c, saved: true };
      if (c.model && S.modelMap.has(c.model)) selectModel(c.model);
      history.replaceState(null, "", "#c=" + id);
      renderThread();
      renderChatList();
      closeSidebarMobile();
      scrollToBottom(true);
    } catch (e) {
      toast("تعذر فتح المحادثة: " + e.message, "error");
      newChat();
    }
  }

  async function saveChat() {
    const c = S.chat;
    if (!c || !c.messages.length) return;
    if (!c.title) {
      const first = c.messages.find((m) => m.role === "user");
      const text = (first && first.content || "صورة").replace(/\s+/g, " ").trim();
      c.title = text.length > 60 ? text.slice(0, 57) + "…" : text || "محادثة جديدة";
    }
    c.model = S.model;
    try {
      const saved = await api("api/chats/" + c.id, {
        method: "PUT",
        body: { title: c.title, model: c.model, pinned: c.pinned, messages: c.messages },
      });
      c.saved = true;
      const existing = S.chats.find((x) => x.id === c.id);
      if (existing) Object.assign(existing, saved);
      else S.chats.unshift({ ...saved, created_at: saved.updated_at });
      S.chats.sort((a, b) => b.pinned - a.pinned || b.updated_at - a.updated_at);
      if (location.hash !== "#c=" + c.id) history.replaceState(null, "", "#c=" + c.id);
      renderChatList();
    } catch (e) {
      toast("تعذر حفظ المحادثة: " + e.message, "error");
    }
  }

  // ------------------------------------------------------------------ rendering messages
  function renderThread() {
    const box = $("messages");
    box.textContent = "";
    for (const m of S.chat.messages) box.appendChild(messageEl(m));
    $("thread").classList.toggle("has-messages", S.chat.messages.length > 0);
    updateComposer();
  }

  function messageEl(m) {
    const el = document.createElement("div");
    el.className = "msg " + m.role;
    el.dataset.id = m.id;
    if (m.role === "user") {
      let html = "";
      if (m.images && m.images.length) {
        html += '<div class="msg-images">' + m.images.map((src) => `<img src="${esc(src)}" alt="">`).join("") + "</div>";
      }
      if (m.content) html += `<div class="bubble" dir="auto">${esc(m.content)}</div>`;
      html += `<div class="msg-actions">` +
        `<button class="act" data-act="copy" title="نسخ">${ICON.copy}</button>` +
        `<button class="act" data-act="edit" title="تعديل">${ICON.edit}</button></div>`;
      el.innerHTML = html;
    } else {
      el.innerHTML =
        `<div class="head"><span class="slot"></span><span class="who"></span></div>` +
        `<div class="reasoning-slot"></div><div class="md" dir="auto"></div><div class="gen-slot"></div><div class="err-slot"></div>` +
        `<div class="msg-actions"></div>`;
      const model = S.modelMap.get(m.model) || { provider: (m.model || "").split("/")[0], name: m.model };
      el.querySelector(".slot").replaceWith(logoEl(model));
      el.querySelector(".who").textContent = model.name || m.model || "";
      updateAssistant(el, m, false);
    }
    return el;
  }

  function updateAssistant(el, m, live) {
    // reasoning
    const rs = el.querySelector(".reasoning-slot");
    if ((m.reasoning || "").trim()) {
      let det = rs.querySelector("details");
      if (!det) {
        det = document.createElement("details");
        det.className = "reasoning";
        det.innerHTML = `<summary>${ICON.chevron}<span class="r-label"></span></summary><div class="r-body" dir="auto"></div>`;
        det.open = live;
        rs.appendChild(det);
      }
      const thinking = live && !m.content;
      det.classList.toggle("thinking-live", thinking);
      det.querySelector(".r-label").textContent = thinking ? "يفكّر…" : "عرض التفكير";
      const body = det.querySelector(".r-body");
      body.textContent = m.reasoning;
      if (thinking) body.scrollTop = body.scrollHeight;
      if (!live && det.dataset.auto !== "1") { det.open = false; det.dataset.auto = "1"; }
    }
    // content
    const gen = m.gen || [];
    const box = el.querySelector(".md");
    if (m.content) {
      box.innerHTML = md(m.content);
      box.classList.toggle("cursor-host", live);
      if (live) {
        const last = box.lastElementChild;
        box.querySelectorAll(".cursor").forEach((x) => x.classList.remove("cursor"));
        if (last && !last.classList.contains("code") && !last.classList.contains("table-wrap")) {
          let target = last;
          while (target.lastElementChild && /^(UL|OL|LI|BLOCKQUOTE)$/.test(target.tagName)) target = target.lastElementChild;
          target.classList.add("cursor");
        }
      }
    } else if (live && !(m.reasoning || "").trim() && !gen.length) {
      const cmod = S.modelMap.get(m.model);
      box.innerHTML = cmod && cmod.image_out
        ? '<span class="gen-wait"><span class="dots"><i></i><i></i><i></i></span> جارٍ توليد الصورة… قد يأخذ دقيقة</span>'
        : '<span class="dots"><i></i><i></i><i></i></span>';
    } else {
      box.innerHTML = "";
    }
    // generated images
    const gs = el.querySelector(".gen-slot");
    if (gs.childElementCount !== gen.length) {
      gs.textContent = "";
      gen.forEach((src, i) => {
        const fig = document.createElement("figure");
        fig.className = "gen-image";
        const img = document.createElement("img");
        img.src = src; img.alt = ""; img.loading = "lazy";
        const a = document.createElement("a");
        a.href = src; a.download = `image-${m.id.slice(0, 6)}-${i + 1}.png`;
        a.className = "gen-download"; a.textContent = "⬇ تحميل";
        fig.append(img, a);
        gs.appendChild(fig);
      });
    }
    // error
    const es = el.querySelector(".err-slot");
    es.innerHTML = m.error
      ? `<div class="msg-error">${ICON.alert}<span>${esc(m.error)}</span><button data-act="retry">إعادة المحاولة</button></div>`
      : m.stopped ? '<div class="stopped-note">⏹ تم الإيقاف</div>' : "";
    // actions
    const acts = el.querySelector(".msg-actions");
    if (live) { acts.innerHTML = ""; return; }
    let meta = "";
    if (m.usage) {
      const u = m.usage;
      const bits = [];
      if (u.prompt_tokens != null) bits.push(`${u.prompt_tokens.toLocaleString("en")} → ${(u.completion_tokens || 0).toLocaleString("en")} tokens`);
      if (u.cost != null) bits.push(fmtCost(u.cost));
      if (m.seconds) bits.push(m.seconds.toFixed(1) + "s");
      meta = bits.join(" · ");
    }
    acts.innerHTML =
      (m.content ? `<button class="act" data-act="copy" title="نسخ">${ICON.copy}</button>` : "") +
      `<button class="act" data-act="regen" title="إعادة التوليد">${ICON.retry}</button>` +
      (meta ? `<span class="meta">${esc(meta)}</span>` : "");
  }

  // ------------------------------------------------------------------ scrolling
  let stick = true;
  function nearBottom() {
    const t = $("thread");
    return t.scrollHeight - t.scrollTop - t.clientHeight < 80;
  }
  function scrollToBottom(force) {
    const t = $("thread");
    if (force || stick) t.scrollTop = t.scrollHeight;
  }

  // ------------------------------------------------------------------ sending
  function apiMessages(upTo) {
    const m = currentModel();
    const out = [];
    const sys = (S.system || "").trim();
    if (sys) out.push({ role: "system", content: sys });
    let lastGen = null;
    for (const msg of upTo) {
      if (msg.role === "assistant") {
        if (msg.content || (msg.gen && msg.gen.length)) {
          out.push({ role: "assistant", content: msg.content || "[صورة]" });
        }
        if (msg.gen && msg.gen.length) lastGen = msg.gen[msg.gen.length - 1];
        continue;
      }
      let imgs = (m && m.vision && msg.images) ? msg.images : [];
      if (!imgs.length && lastGen && m && m.vision && lastGen.startsWith("data:image/")) imgs = [lastGen];
      lastGen = null;
      if (imgs.length) {
        const parts = [];
        if (msg.content) parts.push({ type: "text", text: msg.content });
        for (const url of imgs) parts.push({ type: "image_url", image_url: { url } });
        out.push({ role: "user", content: parts });
      } else {
        const note = msg.images && msg.images.length && !(m && m.vision) ? "\n\n[صورة مرفقة — هذا النموذج لا يقرأ الصور]" : "";
        out.push({ role: "user", content: (msg.content || "") + note });
      }
    }
    // the API wants alternating turns: merge accidental user/user pairs
    const merged = [];
    for (const x of out) {
      const prev = merged[merged.length - 1];
      if (prev && prev.role === "user" && x.role === "user" && typeof prev.content === "string" && typeof x.content === "string") {
        prev.content += "\n\n" + x.content;
      } else merged.push(x);
    }
    return merged;
  }

  const WANTS_IMAGE = /((ولد|ولّد|ارسم|رسم|صاوب|صايب|اصنع|أنشئ|انشئ|صمم|دير)[^.\n]{0,20}(صور|تصويرة|تصاور|لوحة|لوكو|logo))|generate (an? )?(image|picture|photo)|draw (me )?(an? )?|create (an? )?(image|picture|logo)|dessine|g[ée]n[èe]re (une )?image/i;
  const IMAGE_PREFERRED = ["google/gemini-2.5-flash-image", "google/gemini-3.1-flash-image", "google/gemini-3-pro-image"];

  function bestImageModel() {
    const id = IMAGE_PREFERRED.find((x) => S.modelMap.has(x));
    if (id) return S.modelMap.get(id);
    return S.models.find((m) => m.image_out) || null;
  }

  function hideSuggest() { const b = $("suggestBar"); if (b) b.remove(); }

  // Asking a text-only model for a picture: offer an image model instead.
  function offerImageModel(text) {
    const cm = currentModel();
    if (!cm || cm.image_out || !WANTS_IMAGE.test(text)) return false;
    const target = bestImageModel();
    if (!target) return false;
    hideSuggest();
    const bar = document.createElement("div");
    bar.id = "suggestBar";
    bar.className = "suggest-bar";
    bar.innerHTML = `<span>🎨 <b></b> لا يرسم الصور. تبدّل لـ <b></b>؟</span>` +
      `<button type="button" class="primary" data-s="switch">بدّل وأرسل</button>` +
      `<button type="button" data-s="keep">أرسل كما هو</button>`;
    const bs = bar.querySelectorAll("b");
    bs[0].textContent = cm.name;
    bs[1].textContent = target.name;
    bar.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.s;
      if (!act) return;
      hideSuggest();
      if (act === "switch") selectModel(target.id);
      send(true);
    });
    $("composer").before(bar);
    return true;
  }

  async function send(skipCheck) {
    if (S.controller) return;
    const text = $("input").value.trim();
    const images = S.attachments.slice();
    if (!text && !images.length) return;
    if (!S.model) { openPicker(); return; }
    if (skipCheck !== true && offerImageModel(text)) return;
    hideSuggest();
    const userMsg = { id: uid(), role: "user", content: text, created: Date.now() };
    if (images.length) userMsg.images = images;
    S.chat.messages.push(userMsg);
    $("input").value = "";
    S.attachments = [];
    renderAttachments();
    autoGrow();
    $("messages").appendChild(messageEl(userMsg));
    $("thread").classList.add("has-messages");
    stick = true;
    scrollToBottom(true);
    saveChat();
    await generate();
  }

  async function generate() {
    const history = S.chat.messages.slice();
    const model = S.model;
    const msg = { id: uid(), role: "assistant", content: "", reasoning: "", model, created: Date.now() };
    S.chat.messages.push(msg);
    const el = messageEl(msg);
    $("messages").appendChild(el);
    updateAssistant(el, msg, true);
    scrollToBottom();

    const controller = new AbortController();
    S.controller = controller;
    $("app").classList.add("busy");
    updateComposer();

    const t0 = performance.now();
    let pending = false;
    const paint = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        updateAssistant(el, msg, !!S.controller);
        scrollToBottom();
      });
    };

    const body = { model, messages: apiMessages(history) };
    if (S.temperature != null) body.temperature = S.temperature;
    const cm = currentModel();
    if (S.think && cm && cm.reasoning) body.reasoning_effort = "high";
    if (S.web) body.web_search = true;
    if (cm && cm.image_out) body.image_output = true;

    try {
      const res = await fetch("api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
        credentials: "same-origin",
      });
      if (!res.ok) {
        let err = `HTTP ${res.status}`;
        try { err = (await res.json()).error || err; } catch { /* not JSON */ }
        throw new Error(err);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let cut;
        while ((cut = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, cut);
          buf = buf.slice(cut + 2);
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            let j;
            try { j = JSON.parse(data); } catch { continue; }
            if (j.error) throw new Error(j.error.message || "خطأ من المزود");
            const choice = j.choices && j.choices[0];
            if (choice) {
              const d = choice.delta || {};
              if (d.reasoning) msg.reasoning += d.reasoning;
              if (d.content) msg.content += d.content;
              if (Array.isArray(d.images)) {
                for (const im of d.images) {
                  const url = im && im.image_url && im.image_url.url;
                  if (typeof url === "string" && /^data:image\/|^https:\/\//.test(url)) (msg.gen = msg.gen || []).push(url);
                }
              }
              if (choice.error) throw new Error(choice.error.message || "خطأ من المزود");
            }
            if (j.usage) msg.usage = { prompt_tokens: j.usage.prompt_tokens, completion_tokens: j.usage.completion_tokens, cost: j.usage.cost };
            if (j.model && !msg.realModel) msg.realModel = j.model;
            paint();
          }
        }
      }
      if (!msg.content && !(msg.gen && msg.gen.length) && !(msg.reasoning || "").trim()) msg.error = "لم يصل أي رد من النموذج";
    } catch (e) {
      if (e.name === "AbortError") msg.stopped = true;
      else msg.error = e.message || "حدث خطأ";
    } finally {
      msg.seconds = (performance.now() - t0) / 1000;
      if (!(msg.reasoning || "").trim()) delete msg.reasoning;
      S.controller = null;
      $("app").classList.remove("busy");
      updateAssistant(el, msg, false);
      updateComposer();
      scrollToBottom();
      saveChat();
      setTimeout(() => loadCredits(true), 1500);
    }
  }

  function stopStream() {
    if (S.controller) S.controller.abort();
  }

  function regenerate(fromId) {
    if (S.controller) return;
    const idx = S.chat.messages.findIndex((m) => m.id === fromId);
    if (idx < 0) return;
    S.chat.messages = S.chat.messages.slice(0, idx);
    renderThread();
    generate();
  }

  function editMessage(id) {
    if (S.controller) return;
    const idx = S.chat.messages.findIndex((m) => m.id === id);
    if (idx < 0) return;
    const m = S.chat.messages[idx];
    if (S.chat.messages.length - idx > 1 && !confirm("سيتم حذف ما بعد هذه الرسالة لتعديلها. متابعة؟")) return;
    S.chat.messages = S.chat.messages.slice(0, idx);
    $("input").value = m.content || "";
    S.attachments = (m.images || []).slice();
    renderAttachments();
    renderThread();
    autoGrow();
    $("input").focus();
    saveChat();
  }

  // ------------------------------------------------------------------ composer
  function autoGrow() {
    const ta = $("input");
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, innerHeight * 0.4) + "px";
    updateComposer();
  }
  function updateComposer() {
    const has = $("input").value.trim() || S.attachments.length;
    $("sendBtn").disabled = !S.controller && !has;
    $("sendBtn").title = S.controller ? "إيقاف" : "إرسال";
  }

  function renderAttachments() {
    const box = $("attachments");
    box.textContent = "";
    S.attachments.forEach((src, i) => {
      const d = document.createElement("div");
      d.className = "att";
      d.innerHTML = `<img src="${esc(src)}" alt=""><button type="button" title="إزالة" data-i="${i}">${ICON.x}</button>`;
      box.appendChild(d);
    });
    updateComposer();
  }

  async function addFiles(files) {
    const m = currentModel();
    if (!m || !m.vision) { toast("النموذج الحالي لا يدعم الصور — اختر نموذجاً يدعمها", "error"); return; }
    for (const f of files) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { toast("الصيغ المدعومة: PNG, JPG, WEBP, GIF", "error"); continue; }
      if (S.attachments.length >= 6) { toast("6 صور كحد أقصى", "error"); break; }
      try { S.attachments.push(await shrinkImage(f)); } catch { toast("تعذر قراءة الصورة", "error"); }
    }
    renderAttachments();
  }

  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1600;
        let { width: w, height: h } = img;
        const scale = Math.min(1, max / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
      img.src = url;
    });
  }

  // ------------------------------------------------------------------ sidebar
  const isMobile = () => matchMedia("(max-width: 860px)").matches;
  function toggleSidebar() {
    if (isMobile()) $("app").classList.toggle("sidebar-open");
    else {
      $("app").classList.toggle("collapsed");
      store.set("collapsed", $("app").classList.contains("collapsed"));
    }
  }
  function closeSidebarMobile() { $("app").classList.remove("sidebar-open"); }

  // ------------------------------------------------------------------ settings
  function openSettings() {
    $("systemPrompt").value = S.system;
    const t = S.temperature;
    $("temperature").value = t == null ? -0.1 : t;
    $("tempOut").textContent = t == null ? "افتراضي" : t.toFixed(1);
    applyTheme();
    renderCreditCard();
    $("settings").showModal();
    loadCredits(true);
  }

  // ------------------------------------------------------------------ events
  function bind() {
    $("composer").addEventListener("submit", (e) => {
      e.preventDefault();
      if (S.controller) stopStream(); else send();
    });
    $("input").addEventListener("input", autoGrow);
    $("input").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !(isMobile() && "ontouchstart" in window)) {
        e.preventDefault();
        if (!S.controller) send();
      }
    });
    $("input").addEventListener("paste", (e) => {
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
      if (files.length) { e.preventDefault(); addFiles(files); }
    });
    $("attachBtn").addEventListener("click", () => $("fileInput").click());
    $("fileInput").addEventListener("change", (e) => { addFiles(Array.from(e.target.files)); e.target.value = ""; });
    $("attachments").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (b) { S.attachments.splice(+b.dataset.i, 1); renderAttachments(); }
    });

    const setToggle = (id, key) => {
      const b = $(id);
      b.setAttribute("aria-pressed", String(!!S[key]));
      b.addEventListener("click", () => {
        S[key] = !S[key];
        store.set(key, S[key]);
        b.setAttribute("aria-pressed", String(S[key]));
        if (key === "web" && S[key]) toast("البحث في الإنترنت مفعّل (تكلفة إضافية لكل رسالة)");
      });
    };
    setToggle("webBtn", "web");
    setToggle("thinkBtn", "think");

    // drag & drop
    let dragDepth = 0;
    const main = document.querySelector(".main");
    main.addEventListener("dragenter", (e) => { if (e.dataTransfer?.types.includes("Files")) { dragDepth++; $("dropOverlay").classList.add("show"); } });
    main.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("dropOverlay").classList.remove("show"); } });
    main.addEventListener("dragover", (e) => e.preventDefault());
    main.addEventListener("drop", (e) => {
      e.preventDefault(); dragDepth = 0; $("dropOverlay").classList.remove("show");
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) addFiles(files);
    });

    // thread interactions
    $("thread").addEventListener("scroll", () => {
      stick = nearBottom();
      $("toBottom").classList.toggle("show", !stick);
      document.querySelector(".topbar").classList.toggle("scrolled", $("thread").scrollTop > 4);
    });
    $("toBottom").addEventListener("click", () => { stick = true; $("thread").scrollTo({ top: $("thread").scrollHeight, behavior: "smooth" }); });
    $("messages").addEventListener("click", (e) => {
      const codeBtn = e.target.closest("[data-copy-code]");
      if (codeBtn) { copyText(codeBtn.closest(".code").querySelector("code").textContent, codeBtn); return; }
      const img = e.target.closest(".msg-images img, .gen-image img");
      if (img) { $("viewerImg").src = img.src; $("viewer").showModal(); return; }
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const msgEl = btn.closest(".msg");
      const m = S.chat.messages.find((x) => x.id === msgEl.dataset.id);
      if (!m) return;
      const act = btn.dataset.act;
      if (act === "copy") copyText(m.content, btn);
      if (act === "edit") editMessage(m.id);
      if (act === "regen" || act === "retry") regenerate(m.id);
    });
    $("viewer").addEventListener("click", () => $("viewer").close());

    $("suggestions").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-prompt]");
      if (!b) return;
      $("input").value = b.dataset.prompt;
      autoGrow();
      $("input").focus();
      $("input").setSelectionRange($("input").value.length, $("input").value.length);
    });

    // sidebar
    $("toggleSidebar").addEventListener("click", toggleSidebar);
    $("closeSidebar").addEventListener("click", closeSidebarMobile);
    $("scrim").addEventListener("click", closeSidebarMobile);
    $("newChat").addEventListener("click", newChat);
    $("chatSearch").addEventListener("input", renderChatList);
    $("chatList").addEventListener("click", (e) => {
      const item = e.target.closest(".chat-item");
      if (!item) return;
      if (e.target.closest(".more")) { e.stopPropagation(); chatMenu(item.dataset.id, e.target.closest(".more")); return; }
      if (e.target.closest("input")) return;
      if (!S.chat || S.chat.id !== item.dataset.id) openChat(item.dataset.id);
      else closeSidebarMobile();
    });
    $("chatList").addEventListener("dblclick", (e) => {
      const item = e.target.closest(".chat-item");
      if (item) startRename(item.dataset.id);
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".menu")) closeMenu(); });

    // model picker
    $("modelBtn").addEventListener("click", openPicker);
    $("modelSearch").addEventListener("input", renderPicker);
    $("modelSearch").addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const n = S.pickerRows.length;
        if (!n) return;
        S.pickerIndex = (S.pickerIndex + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
        highlightPicker(true);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const r = S.pickerRows[S.pickerIndex];
        if (r) { selectModel(r.dataset.id); $("picker").close(); $("input").focus(); }
      }
    });
    $("pickerFilters").addEventListener("click", (e) => {
      const c = e.target.closest(".chip");
      if (!c) return;
      S.pickerFilter = c.dataset.filter;
      document.querySelectorAll("#pickerFilters .chip").forEach((x) => x.classList.toggle("active", x === c));
      renderPicker();
      $("modelSearch").focus();
    });
    $("modelSort").addEventListener("change", (e) => { S.pickerSort = e.target.value; store.set("sort", S.pickerSort); renderPicker(); });
    $("pickerList").addEventListener("click", (e) => {
      const row = e.target.closest(".p-row");
      if (!row) return;
      if (e.target.closest(".star")) {
        const id = row.dataset.id;
        if (S.favs.has(id)) S.favs.delete(id); else S.favs.add(id);
        store.set("favs", [...S.favs]);
        e.target.closest(".star").classList.toggle("on", S.favs.has(id));
        return;
      }
      selectModel(row.dataset.id);
      $("picker").close();
      $("input").focus();
    });

    // dialogs: close buttons and click outside
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
      d.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => d.close()));
    });

    // credits
    $("credits").addEventListener("click", () => loadCredits(true));

    // settings
    $("openSettings").addEventListener("click", () => { closeSidebarMobile(); openSettings(); });
    $("systemPrompt").addEventListener("input", (e) => { S.system = e.target.value; store.set("system", S.system); });
    $("temperature").addEventListener("input", (e) => {
      const v = parseFloat(e.target.value);
      S.temperature = v < 0 ? null : Math.round(v * 10) / 10;
      store.set("temperature", S.temperature);
      $("tempOut").textContent = S.temperature == null ? "افتراضي" : S.temperature.toFixed(1);
    });
    $("tempReset").addEventListener("click", () => {
      S.temperature = null; store.set("temperature", null);
      $("temperature").value = -0.1; $("tempOut").textContent = "افتراضي";
    });
    $("themeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-theme]");
      if (!b) return;
      S.theme = b.dataset.theme; store.set("theme", S.theme); applyTheme();
    });
    $("deleteAll").addEventListener("click", async () => {
      if (!confirm("حذف كل المحادثات نهائياً؟ لا يمكن التراجع.")) return;
      try {
        await api("api/chats", { method: "DELETE" });
        S.chats = [];
        newChat();
        $("settings").close();
        toast("تم حذف كل المحادثات");
      } catch (e) { toast(e.message, "error"); }
    });

    // keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); newChat(); }
      else if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); openPicker(); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); toggleSidebar(); }
      else if (e.key === "Escape" && S.controller && !document.querySelector("dialog[open]")) stopStream();
    });

    document.addEventListener("visibilitychange", () => { if (!document.hidden) loadCredits(false); });
    setInterval(() => { if (!document.hidden) loadCredits(false); }, 60000);
  }

  // ------------------------------------------------------------------ start
  async function start() {
    applyTheme();
    if (store.get("collapsed", false) && !isMobile()) $("app").classList.add("collapsed");
    bind();
    S.chat = { id: uid(), title: "", model: S.model, pinned: 0, messages: [], saved: false };
    renderThread();
    renderModelButton();
    loadCredits(false);
    await Promise.all([loadModels(false), loadChats()]);
    const m = location.hash.match(/^#c=([A-Za-z0-9_-]{8,64})$/);
    if (m) await openChat(m[1]);
    $("input").focus();
  }
  start();
})();
