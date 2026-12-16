/* Amani Market CMS — "ليل أخضر" design (no external libraries). */
'use strict';

(() => {
  const API = '/api/cms';
  const LISTS = { popular: 'الأكثر طلباً', more: 'منتجات أخرى / العروض' };
  const STATUSES = {
    pending: 'جديد',
    confirmed: 'مؤكد',
    processing: 'قيد التجهيز',
    shipped: 'تشحن',
    delivered: 'توصل',
    cancelled: 'ملغي'
  };
  // The quick button on each order moves it one step forward.
  const NEXT_STEP = {
    pending: ['confirmed', 'تأكيد الطلب'],
    confirmed: ['shipped', 'تشحن'],
    processing: ['shipped', 'تشحن'],
    shipped: ['delivered', 'توصل']
  };
  const BADGE_POSITIONS = {
    'top-left': 'أعلى اليسار',
    'top-right': 'أعلى اليمين',
    'bottom-left': 'أسفل اليسار',
    'bottom-right': 'أسفل اليمين'
  };
  // Same rules as the shop: What's New = added in the last 30 days,
  // Best Offers = the customer saves more than 100 DH.
  const NEW_PRODUCT_DAYS = 30;
  const BEST_OFFER_MIN_SAVING = 100;
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const isNewProduct = (product) => {
    const added = Date.parse(String(product.addedAt || ''));
    return Number.isFinite(added) && Date.now() - added <= NEW_PRODUCT_DAYS * 86400000 && added <= Date.now() + 86400000;
  };
  const saving = (product) => {
    const price = Number(product.price), old = Number(product.oldPrice);
    return old > price && price > 0 ? old - price : 0;
  };
  const isBestOffer = (product) => saving(product) > BEST_OFFER_MIN_SAVING;

  const BADGE_COLORS = ['#0B4D3B', '#C5A059', '#DC2626', '#111111', '#2563EB'];
  const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#1D2E28"/>'
    + '<path d="M10 5h4v2h-4zM9.5 7h5l.7 2v8a1.5 1.5 0 0 1-1.5 1.5h-3.4A1.5 1.5 0 0 1 8.8 17V9z" fill="none" stroke="#3FBF8A" stroke-width=".8"/></svg>'
  );

  // ------------------------------------------------------------------ icons
  // Constant SVG markup only (never user data).
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    printer: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><path d="M7 14h10v7H7z"/>',
    truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    dots: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
    bag: '<path d="M6 8h12l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/>',
    send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 3"/>',
    external: '<path d="M14 3h7v7M21 3 10 14"/><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    back: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    forward: '<path d="m15 18-6-6 6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    camera: '<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    spark: '<path d="M12 3l1.9 5.8L20 10l-5 3.6L16.8 20 12 16.5 7.2 20 9 13.6 4 10l6.1-1.2z"/>',
    funnel: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
    megaphone: '<path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2z"/><path d="M16 8a5 5 0 0 1 0 8"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    device: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    city: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-4h6v4"/>',
    ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    telegram: '<path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 9-6"/>',
    video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3z"/>',
    play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
    pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>'
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon');
    svg.innerHTML = ICONS[name] || '';
    return svg;
  }

  function applyIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach((el) => {
      if (el.querySelector(':scope > svg.icon')) return;
      el.prepend(icon(el.dataset.icon));
    });
  }

  const state = {
    lists: { popular: [], more: [] },
    categories: [],
    statsDays: 1,
    statsProduct: (() => { try { return localStorage.getItem('amani-stats-product') || ''; } catch (_) { return ''; } })(),
    version: '',
    editing: null, // { list, index (null = new), draft }
    dirty: false,
    tab: 'home',
    productFilter: 'all',
    orders: { status: 'pending', offset: 0, items: [], counts: {} },
    uploadTarget: null,
    videoBusy: null // { percent, label } while a video uploads / converts
  };

  const $ = (id) => document.getElementById(id);

  // Build DOM safely: text always goes through textContent, never innerHTML.
  function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'icon') el.append(icon(value));
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else if (key === 'checked' || key === 'value' || key === 'disabled' || key === 'selected') el[key] = value;
      else el.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  }

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const money = (value) => `${Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }).replace(/,/g, ' ')} DH`;

  // ------------------------------------------------------------------ theme
  const THEME_KEY = 'amani-cms-theme';
  function storedTheme() {
    try { return localStorage.getItem(THEME_KEY) || 'dark'; } catch (_) { return 'dark'; }
  }
  function applyTheme(theme) {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F2F5F3' : '#0F1A16');
    const label = $('themeLabel');
    if (label) label.textContent = theme === 'light' ? 'الوضع الليلي' : 'الوضع الفاتح';
    const holder = $('themeIcon');
    if (holder) holder.replaceChildren(icon(theme === 'light' ? 'moon' : 'sun'));
  }
  applyTheme(storedTheme());

  // ------------------------------------------------------------------ toast
  let toastTimer = 0;
  function toast(message, kind = '') {
    const el = $('toast');
    el.textContent = message;
    el.className = `toast ${kind}`;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 5000 : 2600);
  }

  // -------------------------------------------------------------------- api
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }

  async function api(path, { method = 'GET', body, raw, contentType } = {}) {
    const headers = { 'X-Amani-CMS': '1', Accept: 'application/json' };
    let payload;
    if (raw) { payload = raw; headers['Content-Type'] = contentType || 'application/octet-stream'; }
    else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
    let response;
    try {
      response = await fetch(API + path, { method, headers, body: payload, credentials: 'same-origin', cache: 'no-store' });
    } catch (error) {
      throw new ApiError(0, 'لا يوجد اتصال بالإنترنت. حاول مرة أخرى.');
    }
    let data = {};
    try { data = await response.json(); } catch (_) { data = {}; }
    if (!response.ok || data.ok === false) {
      const error = new ApiError(response.status, data.message || 'حدث خطأ. حاول مرة أخرى.');
      if (response.status === 401 && !path.startsWith('/login')) showLogin(error.message);
      throw error;
    }
    return data;
  }

  // ------------------------------------------------------------------ screens
  function showScreen(name) {
    $('bootScreen').hidden = name !== 'boot';
    $('loginScreen').hidden = name !== 'login';
    $('appScreen').hidden = name !== 'app';
    if (name !== 'app') closeEditor(true);
  }

  function showLogin(message = '', configured = true) {
    showScreen('login');
    $('loginError').textContent = message;
    $('notConfigured').hidden = configured;
    $('loginBtn').disabled = !configured;
    $('password').value = '';
    setTimeout(() => $('password').focus(), 50);
  }

  async function boot() {
    applyIcons();
    try {
      const session = await api('/session');
      if (session.authenticated) await enterApp();
      else showLogin('', session.configured);
    } catch (error) {
      showLogin(error.message);
    }
  }

  async function enterApp() {
    showScreen('app');
    await loadProducts();
    switchTab('home');
  }

  // ------------------------------------------------------------------ login
  $('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('loginBtn');
    button.disabled = true;
    $('loginError').textContent = '';
    try {
      await api('/login', { method: 'POST', body: { password: $('password').value } });
      $('password').value = '';
      await enterApp();
      toast('مرحباً بك', 'success');
    } catch (error) {
      $('loginError').textContent = error.message;
      $('password').select();
    } finally {
      button.disabled = false;
    }
  });

  $('togglePassword').addEventListener('click', () => {
    const input = $('password');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    $('togglePassword').replaceChildren(icon(show ? 'eyeOff' : 'eye'));
  });

  $('logoutBtn').addEventListener('click', async () => {
    try { await api('/logout', { method: 'POST' }); } catch (_) { /* already logged out */ }
    showLogin('تم تسجيل الخروج.');
  });

  $('themeToggle').addEventListener('click', () => {
    const next = storedTheme() === 'light' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next); } catch (_) { /* private mode */ }
    applyTheme(next);
  });

  // On admin5575sh.<domain> (or any admin….<domain>), the "shop" link goes to the main site.
  const ADMIN_PREFIX = /^admin[a-z0-9-]*\./;
  const shopBase = () => (ADMIN_PREFIX.test(location.hostname)
    ? `${location.protocol}//${location.hostname.replace(ADMIN_PREFIX, '')}`
    : location.origin);
  $('shopLink').href = `${shopBase()}/`;

  // 📵 the owner's own device: the shop opens once with a one-time code and remembers it.
  // The switch remembers its position on this device.
  const NOT_ME_KEY = 'amani-cms-not-me';
  const notMeSwitch = $('notMeSwitch');
  try { notMeSwitch.checked = localStorage.getItem(NOT_ME_KEY) === '1'; } catch (_) { /* private mode */ }
  notMeSwitch.addEventListener('change', async () => {
    const on = notMeSwitch.checked;
    const tab = window.open('', '_blank');  // opened now, while the tap still counts
    try {
      const data = await api('/me', { method: 'POST', body: { on } });
      const url = `${shopBase()}/?me=${data.code}`;
      if (tab) tab.location.href = url; else window.location.href = url;
      try { localStorage.setItem(NOT_ME_KEY, on ? '1' : '0'); } catch (_) { /* private mode */ }
      toast(on ? 'تحل المتجر: هاد المتصفح خدا كود سري، ما بقاش كيتحسب ✓' : 'تحل المتجر: الكود السري تمسح، رجع كيتحسب ✓', 'success');
    } catch (error) {
      if (tab) tab.close();
      notMeSwitch.checked = !on;
      toast(error.message, 'error');
    }
  });
  $('shopLink').querySelector('small').textContent = shopBase().replace(/^https?:\/\//, '');

  // ---------------------------------------------------------------- navigation
  const VIEWS = ['home', 'orders', 'products', 'stats', 'more', 'categories', 'history', 'inbox', 'banners', 'types', 'chats', 'ameex'];
  function switchTab(name) {
    state.tab = name;
    const navName = ['categories', 'history', 'banners', 'types', 'chats', 'ameex'].includes(name) ? 'more' : name === 'inbox' ? 'products' : name;
    document.querySelectorAll('#navTabs button[data-tab]').forEach((button) => {
      const active = button.dataset.tab === navName;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    });
    VIEWS.forEach((view) => { $(`tab-${view}`).hidden = view !== name; });
    window.scrollTo({ top: 0 });
    if (name === 'home') loadHome();
    if (name === 'orders') loadOrders(true);
    if (name === 'products') renderProducts();
    if (name === 'categories') renderCategoriesTab();
    if (name === 'stats') loadStats();
    if (name === 'history') loadHistory();
    if (name === 'inbox') loadInbox();
    if (name === 'banners') loadBanners();
    if (name === 'types') renderTypesTab();
    if (name === 'chats') loadChats();
    if (name === 'ameex') loadAmeexTab();
  }

  // ---------------------------------------------------------- 💬 customers' chats with the assistant
  let openChatId = '';
  const chatWhen = (ts) => {
    try {
      const d = new Date(ts * 1000);
      return `${d.toLocaleDateString('fr-MA', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${d.toLocaleTimeString('fr-MA', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (_) { return ''; }
  };
  async function loadChats() {
    openChatId = '';
    $('chatsTitle').textContent = '💬 محادثات الزبائن مع Chat';
    const body = $('chatsBody');
    body.replaceChildren(h('div', { class: 'spinner' }));
    try {
      const data = await api('/assistant/conversations');
      if (!data.conversations.length) {
        body.replaceChildren(h('p', { class: 'hint', text: 'باقي حتى زبون ما هضر مع المساعد. غادي يبانو هنا ملي يسولو فصفحة المنتوج.' }));
        return;
      }
      body.replaceChildren(h('p', { class: 'hint', text: `${data.conversations.length} محادثة · ضغط على وحدة باش تشوفها كاملة` }),
        h('div', { class: 'chat-list' }, ...data.conversations.map((c) => h('button', {
          type: 'button', class: 'chat-row', onclick: () => openChat(c.id)
        },
          h('div', { class: 'chat-row-head' },
            h('b', { text: c.name + (c.owner ? ' · 📵 جهازك' : '') }),
            h('small', { text: chatWhen(c.last) })),
          h('span', { class: 'chat-row-q', text: `«${c.first_question}»` }),
          h('small', { class: 'chat-row-meta', text: `${c.product} · ${c.count} ${c.count > 1 ? 'أسئلة' : 'سؤال'}${c.failed ? ` · ⚠️ ${c.failed} بلا جواب` : ''}` })))));
    } catch (error) {
      body.replaceChildren(h('p', { class: 'hint', text: error.message }));
    }
  }
  async function openChat(id) {
    openChatId = id;
    const body = $('chatsBody');
    body.replaceChildren(h('div', { class: 'spinner' }));
    window.scrollTo({ top: 0 });
    try {
      const c = await api(`/assistant/conversations?id=${encodeURIComponent(id)}`);
      $('chatsTitle').textContent = c.name + (c.owner ? ' · 📵 جهازك' : '');
      body.replaceChildren(
        h('p', { class: 'hint', text: `🛍 ${c.product}` }),
        h('div', { class: 'chat-thread' }, ...c.messages.flatMap((m) => [
          h('div', { class: 'bubble q' }, h('p', { text: m.question }), h('small', { text: `${chatWhen(m.ts)} · ${m.topic}` })),
          h('div', { class: `bubble a${m.failed ? ' failed' : ''}` }, h('p', { text: m.answer }),
            h('small', { text: m.failed ? '⚠️ حتى نموذج ما جاوب' : `🤖 ${m.model || 'غير معروف (قبل التحديث)'}` }))
        ])));
    } catch (error) {
      body.replaceChildren(h('p', { class: 'hint', text: error.message }));
    }
  }
  $('chatsBack').addEventListener('click', () => (openChatId ? loadChats() : switchTab('more')));
  $('chatsRefresh').addEventListener('click', () => (openChatId ? openChat(openChatId) : loadChats()));
  document.querySelectorAll('#navTabs button[data-tab]').forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.tab));
  });
  document.addEventListener('click', (event) => {
    const go = event.target.closest('[data-go]');
    if (go) switchTab(go.dataset.go);
  });

  function setPendingBadge(count) {
    const badge = $('navPending');
    badge.textContent = String(count || 0);
    badge.hidden = !count;
  }

  // -------------------------------------------------------------------- home
  const WEEKDAYS = ['إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت', 'أحد'];

  function trend(now, before, format = (v) => v) {
    if (!before && !now) return h('small', { class: 'flat', text: 'بحال البارح' });
    if (!before) return h('small', { class: 'up', text: `البارح كان ${format(0)}` });
    const change = Math.round(((now - before) / before) * 100);
    if (change === 0) return h('small', { class: 'flat', text: 'بحال البارح' });
    return h('small', { class: change > 0 ? 'up' : 'down', text: `${change > 0 ? 'طلع' : 'نزل'} ${Math.abs(change)}% على البارح` });
  }

  async function loadHome() {
    const body = $('homeBody');
    const hour = new Date().getHours();
    $('greeting').textContent = hour < 12 ? 'صباح الخير' : hour < 18 ? 'نهارك سعيد' : 'مساء الخير';
    if (!body.children.length || body.querySelector('.spinner')) body.replaceChildren(h('div', { class: 'spinner' }));
    try {
      const d = await api('/dashboard');
      const pending = d.counts.pending || 0;
      setPendingBadge(pending);
      const parts = [];

      parts.push(pending
        ? h('button', { type: 'button', class: 'hero', onclick: () => { state.orders.status = 'pending'; switchTab('orders'); } },
          h('span', { class: 'count-tile', text: pending }),
          h('span', { class: 'grow' }, h('b', { text: pending === 1 ? 'طلب جديد كيتسنى التأكيد' : 'طلبات جداد كيتسناو التأكيد' }), h('small', { text: 'ضغط باش تشوفهم، تعيط ولا تأكد' })),
          icon('forward'))
        : h('div', { class: 'hero calm' },
          h('span', { class: 'count-tile' }, icon('check')),
          h('span', { class: 'grow' }, h('b', { text: 'ما كاين حتى طلب جديد' }), h('small', { text: 'كلشي مأكد. الطلبات الجداد غادي يبانو هنا.' }))));

      const t = d.today, y = d.yesterday;
      parts.push(h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('span', { text: 'زوار اليوم' }), h('strong', { text: t.visitors }), trend(t.visitors, y.visitors)),
        h('div', { class: 'kpi' }, h('span', { text: 'طلبات اليوم' }), h('strong', { text: t.orders }), trend(t.orders, y.orders)),
        h('div', { class: 'kpi' }, h('span', { text: 'المداخيل' }), h('strong', { text: money(t.revenue) }), trend(t.revenue, y.revenue, money)),
        h('div', { class: 'kpi' }, h('span', { text: 'نسبة التحويل' }), h('strong', { text: `${t.conversion}%` }),
          h('small', { class: t.conversion >= y.conversion ? 'up' : 'down', text: `البارح كان ${y.conversion}%` }))
      ));

      const max = Math.max(1, ...d.sales.map((s) => s.revenue));
      const weekTotal = d.sales.reduce((sum, s) => sum + s.revenue, 0);
      parts.push(h('section', { class: 'box' },
        h('h2', { class: 'section-title' }, 'المبيعات فـ 7 أيام', h('small', { text: money(weekTotal) })),
        h('div', { class: 'bars' }, ...d.sales.map((s, i) => {
          const bar = h('i', { title: `${money(s.revenue)} · ${s.orders} طلب` });
          bar.style.height = `${Math.max(3, Math.round((s.revenue / max) * 100))}%`;
          const isToday = i === d.sales.length - 1;
          return h('div', { class: `bar${isToday ? ' today' : ''}` }, bar, h('span', { text: isToday ? 'اليوم' : WEEKDAYS[s.weekday] }));
        }))
      ));

      const alerts = [];
      const a = d.alerts;
      setInboxCount(d.inbox || 0);
      if (d.inbox) alerts.push(h('button', { type: 'button', class: 'alert-row', onclick: () => switchTab('inbox') },
        h('span', { class: 'alert-icon gold' }, icon('inbox')),
        h('span', { class: 'grow' }, h('b', { text: `${d.inbox} منتوج جديد من الموردين فالوارد` }), h('small', { text: 'فحصهم وقرر: تزيدهم للمتجر ولا لا' }))));
      a.suspicious.forEach((s) => alerts.push(h('button', { type: 'button', class: 'alert-row', onclick: () => { state.orders.status = ''; switchTab('orders'); } },
        h('span', { class: 'alert-icon' }, icon('alert')),
        h('span', { class: 'grow' }, h('b', { text: `رقم طلب ${s.orders} مرات فـ 24 ساعة` }), h('small', { dir: 'ltr', text: s.phone })))));
      if (a.no_views_7d.length) alerts.push(h('button', { type: 'button', class: 'alert-row', onclick: () => switchTab('products') },
        h('span', { class: 'alert-icon gold' }, icon('eyeOff')),
        h('span', { class: 'grow' }, h('b', { text: `${a.no_views_7d.length} منتجات بلا حتى مشاهدة فـ 7 أيام` }), h('small', { text: a.no_views_7d.join(' · ') }))));
      a.empty_searches.forEach((s) => alerts.push(h('button', { type: 'button', class: 'alert-row', onclick: () => switchTab('stats') },
        h('span', { class: 'alert-icon gold' }, icon('search')),
        h('span', { class: 'grow' }, h('b', { text: `قلبو على «${s.query}» وما لقاوهش` }), h('small', { text: `${s.count} مرة · فكرة منتوج جديد؟` })))));
      if (!a.telegram) alerts.push(h('div', { class: 'alert-row' },
        h('span', { class: 'alert-icon gold' }, icon('telegram')),
        h('span', { class: 'grow' }, h('b', { text: 'Telegram ما مربوطش' }), h('small', { text: 'التقارير ديال كل 6 ساعات ما كتوصلكش.' }))));
      if (!alerts.length) alerts.push(h('div', { class: 'alert-row' },
        h('span', { class: 'alert-icon calm' }, icon('check')),
        h('span', { class: 'grow' }, h('b', { text: 'كلشي مزيان' }), h('small', { text: 'ما كاين حتى حاجة خاصها تدخل منك دابا.' }))));
      parts.push(h('section', { class: 'stack' }, h('h2', { class: 'section-title', text: 'خاصك تشوف' }), ...alerts));

      parts.push(h('section', { class: 'box' },
        h('h2', { class: 'section-title', text: 'الأكثر مبيعاً اليوم' }),
        d.top.length
          ? h('div', { class: 'stack' }, ...d.top.map((r, i) => h('div', { class: 'top-row' },
            h('span', { class: 'rank', text: i + 1 }),
            h('span', { class: 'grow' }, h('b', { text: r.product }), h('small', { text: `${r.quantity} مبيعات · ${r.orders} طلب` })),
            h('strong', { text: money(r.revenue) }))))
          : h('p', { class: 'hint', text: 'حتى طلب اليوم مازال. غادي يبانو هنا ملي يجيو.' })
      ));
      body.replaceChildren(...parts);
    } catch (error) {
      body.replaceChildren(h('p', { class: 'empty', text: error.message }));
    }
  }
  $('refreshHome').addEventListener('click', loadHome);

  // ---------------------------------------------------------------- products
  async function loadProducts() {
    api('/stock').then((data) => { state.stock = data.stock || {}; }).catch(() => { state.stock = state.stock || {}; });
    const data = await api('/products');
    state.lists = data.lists;
    state.version = data.version;
    state.categories = data.categories || [];
    state.types = data.types || [];
    renderProducts();
    renderCategoriesTab();
  }

  // Saves products (and the categories when given) in one go.
  async function saveLists(lists, successMessage, categories) {
    try {
      const body = { lists, version: state.version };
      if (categories) body.categories = categories;
      const data = await api('/products', { method: 'PUT', body });
      state.lists = data.lists;
      state.version = data.version;
      state.categories = data.categories || [];
      renderProducts();
      renderCategoriesTab();
      toast(successMessage || 'تم الحفظ ✓', 'success');
      return true;
    } catch (error) {
      toast(error.message, 'error');
      if (error.status === 409) await loadProducts();
      return false;
    }
  }

  function allProducts() {
    return Object.keys(LISTS).flatMap((list) =>
      (state.lists[list] || []).map((product, index) => ({ product, list, index }))
    );
  }

  const PRODUCT_FILTERS = [
    ['all', 'الكل'], ['popular', 'الأكثر طلباً'], ['more', 'العروض / أخرى'], ['new', 'جداد'], ['hidden', 'مخفية']
  ];

  function renderProductChips(all) {
    const counts = {
      all: all.length,
      popular: all.filter((x) => x.list === 'popular').length,
      more: all.filter((x) => x.list === 'more').length,
      new: all.filter((x) => isNewProduct(x.product)).length,
      hidden: all.filter((x) => x.product.hidden).length
    };
    $('productChips').replaceChildren(...PRODUCT_FILTERS.map(([key, label]) => h('button', {
      type: 'button', class: `chip${state.productFilter === key ? ' active' : ''}`, 'aria-pressed': String(state.productFilter === key),
      onclick: () => { state.productFilter = key; renderProducts(); }
    }, label, h('span', { class: 'count', text: counts[key] }))));
  }

  function renderProducts() {
    const query = $('productSearch').value.trim().toLowerCase();
    const filter = state.productFilter;
    const all = allProducts();
    const hiddenCount = all.filter(({ product }) => product.hidden).length;
    $('productStats').textContent = `${all.length} منتج · ${hiddenCount} مخفي`;
    renderProductChips(all);

    const rows = all.filter(({ product, list }) => {
      if (filter === 'hidden' && !product.hidden) return false;
      if (filter === 'new' && !isNewProduct(product)) return false;
      if ((filter === 'popular' || filter === 'more') && list !== filter) return false;
      if (!query) return true;
      return `${product.title} ${product.brand} ${product.id}`.toLowerCase().includes(query);
    });

    const container = $('productList');
    if (!rows.length) {
      container.replaceChildren(h('p', { class: 'empty', text: all.length ? 'لا توجد نتائج.' : 'لا توجد منتجات بعد. ضغط «منتج جديد».' }));
      return;
    }
    container.replaceChildren(...rows.map(renderProductCard));
  }

  function closeMenus(except) {
    document.querySelectorAll('.menu-pop').forEach((menu) => { if (menu !== except) menu.remove(); });
  }
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.menu-pop, [data-menu-button]')) closeMenus();
  });

  function renderProductCard({ product, list, index }) {
    const size = (state.lists[list] || []).length;
    const open = () => openEditor(list, index);
    const categories = (product.categories || []).map((id) => state.categories.find((c) => c.id === id)).filter(Boolean);
    const card = h('article', { class: `product-card${product.hidden ? ' is-hidden' : ''}` });
    const menuButton = h('button', {
      class: 'icon-btn small', type: 'button', title: 'المزيد', 'aria-label': 'خيارات أخرى', 'data-menu-button': '', icon: 'dots',
      onclick: () => {
        const existing = card.querySelector('.menu-pop');
        closeMenus();
        if (existing) return;
        const menu = h('div', { class: 'menu-pop', role: 'menu' },
          h('button', { type: 'button', role: 'menuitem', icon: 'edit', onclick: () => { closeMenus(); open(); } }, 'تعديل'),
          h('button', { type: 'button', role: 'menuitem', icon: 'copy', onclick: () => { closeMenus(); duplicateProduct(list, index); } }, 'نسخ المنتوج'),
          h('button', { type: 'button', role: 'menuitem', icon: 'external', disabled: !product['pro-id123'] || product.hidden,
            onclick: () => { closeMenus(); copyProductLink(product); } }, 'نسخ الرابط (للإعلان)'),
          h('button', { type: 'button', role: 'menuitem', icon: 'up', disabled: index === 0, onclick: () => { closeMenus(); moveProduct(list, index, -1); } }, 'طلّعو لفوق'),
          h('button', { type: 'button', role: 'menuitem', icon: 'down', disabled: index === size - 1, onclick: () => { closeMenus(); moveProduct(list, index, 1); } }, 'نزّلو لتحت'),
          h('button', { type: 'button', role: 'menuitem', class: 'danger', icon: 'trash', onclick: () => { closeMenus(); deleteProduct(list, index); } }, 'حذف')
        );
        card.append(menu);
      }
    });
    card.append(
      h('button', { type: 'button', class: 'product-open', onclick: open, 'aria-label': `تعديل ${product.title}` },
        h('div', { class: 'product-media' },
          h('img', { src: product.image || PLACEHOLDER, alt: '', loading: 'lazy', onerror: (e) => { e.target.src = PLACEHOLDER; } }),
          h('div', { class: 'media-tags' },
            product.hidden ? h('span', { class: 'mtag hidden-tag', text: 'مخفي' }) : null,
            isNewProduct(product) ? h('span', { class: 'mtag new', text: 'جديد' }) : null,
            isBestOffer(product) ? h('span', { class: 'mtag offer', text: `-${saving(product)} DH` }) : null,
            product.video ? h('span', { class: 'mtag', text: '▶ فيديو' }) : null)),
        h('div', { class: 'product-info' },
          h('b', { text: product.title }),
          h('div', { class: 'price-line' },
            Number(product.oldPrice) > Number(product.price) ? h('s', { text: money(product.oldPrice) }) : null,
            h('strong', { text: money(product.price) })))),
      h('div', { class: 'product-bottom' },
        h('small', { text: categories.length ? categories.map((c) => c.title).join(' · ') : LISTS[list] }),
        h('div', { class: 'btns' },
          h('button', {
            class: 'icon-btn small', type: 'button', icon: product.hidden ? 'eyeOff' : 'eye',
            title: product.hidden ? 'إظهار فالمتجر' : 'إخفاء من المتجر', 'aria-label': product.hidden ? 'إظهار فالمتجر' : 'إخفاء من المتجر',
            onclick: () => toggleHidden(list, index)
          }),
          // 📄 copy: a hidden copy of this product opens in the editor
          h('button', {
            class: 'icon-btn small', type: 'button', icon: 'copy', title: 'نسخ المنتوج', 'aria-label': 'نسخ المنتوج',
            onclick: () => duplicateProduct(list, index)
          }),
          menuButton))
    );
    return card;
  }

  $('productSearch').addEventListener('input', renderProducts);

  async function toggleHidden(list, index) {
    const lists = clone(state.lists);
    const product = lists[list][index];
    product.hidden = !product.hidden;
    await saveLists(lists, product.hidden ? 'تم إخفاء المنتج من المتجر' : 'المنتج ظاهر دابا فالمتجر');
  }

  // the product's link (/p/…): opened from an ad or WhatsApp it shows the one-page product view
  async function copyProductLink(product, kind = 'p') {
    const url = `${shopBase()}/${kind}/${encodeURIComponent(product['pro-id123'])}`;
    try { await navigator.clipboard.writeText(url); toast('تنسخ الرابط ✓', 'success'); }
    catch (_) { prompt('هاهو الرابط، نسخو:', url); }
  }

  async function duplicateProduct(list, index) {
    const lists = clone(state.lists);
    const copy = clone(lists[list][index]);
    copy.id = '';
    copy['pro-id123'] = '';
    copy.title = `${copy.title} (نسخة)`.slice(0, 120);
    copy.hidden = true; // copies start hidden so nothing half-finished appears in the shop
    copy.addedAt = todayIso();
    lists[list].splice(index + 1, 0, copy);
    if (await saveLists(lists, 'تم النسخ (النسخة مخفية حتى تعدلها)')) openEditor(list, index + 1);
  }

  async function moveProduct(list, index, step) {
    const lists = clone(state.lists);
    const items = lists[list];
    const target = index + step;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    await saveLists(lists, 'تم تغيير الترتيب');
  }

  async function deleteProduct(list, index) {
    const product = state.lists[list][index];
    if (!confirm(`حذف «${product.title}» نهائياً؟\n(تقدر ترجعو من «السجل»)`)) return false;
    const lists = clone(state.lists);
    lists[list].splice(index, 1);
    return saveLists(lists, 'تم حذف المنتج');
  }

  // ------------------------------------------------------------------ editor
  function newProduct() {
    return {
      id: '', 'pro-id123': '', title: '', brand: 'AMANI PARFUMS', price: '', oldPrice: '',
      description: '', image: '', sections: ['popular', 'related', 'offers'], badges: [],
      colors: [], hidden: false, addedAt: todayIso(), categories: []
    };
  }

  function presetGroup(kind) {
    if (kind === 'size') {
      return { name: 'Size', options: ['S', 'M', 'L', 'XL'].map((name) => ({ name, img: '', soldOut: false, priceAdd: 0 })) };
    }
    if (kind === 'color') {
      return { name: 'Color', options: [
        { name: 'Black', hex: '#111111', img: '', soldOut: false, priceAdd: 0 },
        { name: 'White', hex: '#FFFFFF', img: '', soldOut: false, priceAdd: 0 }
      ] };
    }
    return { name: '', options: [{ name: '', img: '', soldOut: false, priceAdd: 0 }] };
  }

  function openEditor(list, index) {
    const isNew = index === null;
    const draft = isNew ? newProduct() : clone(state.lists[list][index]);
    if (isNew) draft.id = 'AP' + Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    draft.colors = draft.colors || [];
    draft.colors.forEach((g) => { delete g.photos; (g.options || []).forEach((o) => { delete o.default; delete o.gallery; }); }); // old photo settings
    draft.badges = draft.badges || [];
    draft.packs = Array.isArray(draft.packs) ? draft.packs : [];
    draft.gallery = Array.isArray(draft.gallery) ? draft.gallery : [];
    draft.video = draft.video && draft.video.src ? draft.video : null;
    state.editing = { list, index, draft };
    state.dirty = false;

    $('editorTitle').textContent = isNew ? 'منتج جديد' : draft.title;
    $('f-title').value = draft.title || '';
    $('f-brand').value = draft.brand || '';
    $('f-description').value = draft.description || '';
    $('aiOptions').hidden = true;
    $('aiOptions').replaceChildren();
    $('f-paste').value = '';
    $('pasteHint').hidden = true;
    $('f-price').value = draft.price === '' ? '' : String(draft.price);
    $('f-oldPrice').value = Number(draft.oldPrice) ? String(draft.oldPrice) : '';
    const left = (state.stock || {})[draft.id];
    $('f-stock').value = Number.isInteger(left) ? String(left) : '';
    state.editing.stockBefore = $('f-stock').value;
    $('f-hasOptions').checked = draft.colors.length > 0;
    $('optionsBody').hidden = !draft.colors.length;
    $('f-image').value = draft.image || '';
    $('f-list').value = list;
    $('f-visible').checked = !draft.hidden;
    $('f-addedAt').value = draft.addedAt || todayIso();
    draft.addedAt = $('f-addedAt').value;
    $('dangerZone').hidden = isNew;
    document.querySelectorAll('#editorForm .invalid').forEach((el) => el.classList.remove('invalid'));

    renderImagePreview();
    renderGallery();
    renderVideo();
    renderDiscount();
    renderGroups();
    renderPacks();
    renderBadges();
    renderCategoryChecks();
    renderTypeChecks();
    renderPreview();
    $('editor').hidden = false;
    document.body.style.overflow = 'hidden';
    $('editorForm').scrollTop = 0;
    if (isNew) setTimeout(() => $('f-title').focus(), 80);
  }

  function closeEditor(force = false) {
    if (!state.editing) return true;
    if (state.videoBusy && !force && !confirm('الفيديو مازال كيتجهز. تخرج؟ غادي يضيع.')) return false;
    if (!force && state.dirty && !confirm('عندك تغييرات ما تسجلوش. تخرج بلا حفظ؟')) return false;
    state.videoBusy = null;
    state.editing = null;
    state.dirty = false;
    $('editor').hidden = true;
    document.body.style.overflow = '';
    return true;
  }

  const markDirty = () => { state.dirty = true; };
  $('editorForm').addEventListener('input', () => { markDirty(); renderPreview(); });
  $('editorForm').addEventListener('change', () => { markDirty(); renderPreview(); });
  $('editorClose').addEventListener('click', () => closeEditor());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('editor').hidden) closeEditor();
  });
  window.addEventListener('beforeunload', (event) => {
    if (state.editing && state.dirty) { event.preventDefault(); event.returnValue = ''; }
  });

  // Simple fields -> draft
  const bind = (id, key, transform = (v) => v) => {
    $(id).addEventListener('input', () => { state.editing.draft[key] = transform($(id).value); });
  };
  bind('f-title', 'title');
  bind('f-brand', 'brand');
  bind('f-description', 'description');

  // ✨ AI descriptions in the product editor too
  $('aiDescribeBtn').addEventListener('click', async () => {
    const draft = state.editing.draft;
    const box = $('aiOptions');
    if (!draft.image) { toast('زيد تصويرة للمنتوج أولا: الوصف كيتكتب من التصويرة', 'error'); return; }
    $('aiDescribeBtn').disabled = true;
    box.hidden = false;
    box.replaceChildren(h('div', { class: 'spinner small' }), h('p', { class: 'hint', text: 'كنكتبو 3 أوصاف…' }));
    try {
      const data = await api('/ai/describe', { method: 'POST', body: {
        image: draft.image, categories: draft.categories || []
      } });
      box.replaceChildren(h('small', { class: 'muted', text: 'ختار واحد (تقدر تبدل فيه من بعد):' }),
        ...data.options.map((option) => h('button', { type: 'button', class: 'ai-option', onclick: (e) => {
          draft.description = option.text;
          $('f-description').value = option.text;
          markDirty();
          box.querySelectorAll('.ai-option').forEach((b) => b.classList.remove('chosen'));
          e.currentTarget.classList.add('chosen');
        } }, h('b', { text: option.label }), h('span', { text: option.text }))));
    } catch (error) {
      box.replaceChildren(h('p', { class: 'hint', text: error.message }));
    } finally {
      $('aiDescribeBtn').disabled = false;
    }
  });
  // 📋 «لصق المعلومات»: everything the owner pasted → name, description (Modern Standard Arabic), prices,
  // colors / sizes and categories, filled by the AI. Only what the text gives is filled.
  $('pasteFillBtn').addEventListener('click', async () => {
    const draft = state.editing.draft;
    const text = $('f-paste').value.trim();
    if (text.length < 3) { toast('لصق شي معلومات على المنتوج أولا', 'error'); $('f-paste').focus(); return; }
    const filled = [draft.title, draft.description].some((v) => String(v || '').trim());
    if (filled && !confirm('الاسم والوصف غادي يتبدلو بالجداد. نكملو؟')) return;
    const button = $('pasteFillBtn');
    button.disabled = true;
    const hint = $('pasteHint');
    hint.hidden = false;
    hint.className = 'note';
    hint.textContent = '✨ كنقراو المعلومات ونعمرو المنتوج…';
    try {
      const data = await api('/ai/fill', { method: 'POST', body: { text, image: draft.image || '' } });
      if (data.title) { draft.title = data.title; $('f-title').value = data.title; }
      if (data.description) { draft.description = data.description; $('f-description').value = data.description; }
      if (data.price) { draft.price = String(data.price); $('f-price').value = String(data.price); }
      if (data.oldPrice && data.oldPrice > (Number(draft.price) || 0)) { draft.oldPrice = String(data.oldPrice); $('f-oldPrice').value = String(data.oldPrice); }
      const groups = [];
      if (data.colors.length) groups.push({ name: 'Color', options: data.colors.map((name) => newOption(name)) });
      if (data.sizes.length) groups.push({ name: 'Size', options: data.sizes.map((name) => newOption(name)) });
      if (groups.length) {
        draft.colors = [...draft.colors.filter((g) => !groups.some((n) => sameName(n.name, g.name))), ...groups];
        $('f-hasOptions').checked = true;
        $('optionsBody').hidden = false;
      }
      if (data.categories.length) draft.categories = [...new Set([...(draft.categories || []), ...data.categories])];
      const notes = ['✓ تعمر المنتوج. راجعو قبل الحفظ.'];
      if (data.cost) notes.push(`ثمن الشرا: ${money(data.cost)}${data.price ? ` · الربح: ${money(data.price - data.cost)}` : ''}`);
      if (!data.price) notes.push('الثمن ما كانش فالنص: كتبو بيدك.');
      if (!draft.image) notes.push('ما تنساش التصاور.');
      hint.className = 'note good';
      hint.textContent = notes.join(' · ');
      markDirty();
      renderGroups();
      renderCategoryChecks();
      renderDiscount();
      renderPreview();
    } catch (error) {
      hint.className = 'note';
      hint.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  bind('f-price', 'price', (v) => v.replace(',', '.'));
  bind('f-oldPrice', 'oldPrice', (v) => v.replace(',', '.'));
  $('f-price').addEventListener('input', renderDiscount);
  $('f-oldPrice').addEventListener('input', renderDiscount);
  $('f-image').addEventListener('input', () => {
    state.editing.draft.image = $('f-image').value.trim();
    renderImagePreview();
  });
  $('f-visible').addEventListener('change', () => { state.editing.draft.hidden = !$('f-visible').checked; });
  $('f-addedAt').addEventListener('change', () => {
    state.editing.draft.addedAt = $('f-addedAt').value || todayIso();
    renderDiscount();
  });

  function discountPercent() {
    const { price, oldPrice } = state.editing.draft;
    const p = Number(price), o = Number(oldPrice);
    return o > p && p > 0 ? Math.round(((o - p) / o) * 100) : 0;
  }

  function renderDiscount() {
    const draft = state.editing.draft;
    const percent = discountPercent();
    const save = saving(draft);
    const hint = $('discountHint');
    hint.className = `note${isBestOffer(draft) ? ' good' : ''}`;
    hint.textContent = percent
      ? `تخفيض ${percent}% · توفير ${save} DH${isBestOffer(draft) ? ' ← كيدخل لـ Best Offers' : ` · Best Offers خاصها توفير أكثر من ${BEST_OFFER_MIN_SAVING} DH`}`
      : 'بلا ثمن قديم = بلا تخفيض.';
    const added = Date.parse(draft.addedAt || '');
    const daysLeft = Number.isFinite(added) ? Math.ceil(NEW_PRODUCT_DAYS - (Date.now() - added) / 86400000) : 0;
    const fresh = $('autoSectionsHint');
    fresh.className = `note${isNewProduct(draft) ? ' fresh' : ''}`;
    fresh.textContent = isNewProduct(draft)
      ? `كيبان فـ What's New مازال ${daysLeft} يوم.`
      : `ما كيبانش فـ What's New (غير المنتجات المزيدة فآخر ${NEW_PRODUCT_DAYS} يوم).`;
  }

  // Live "how the customer sees it" card at the top of the editor.
  function renderPreview() {
    if (!state.editing) return;
    const draft = state.editing.draft;
    const percent = discountPercent();
    const price = Number(draft.price) || 0;
    const old = Number(draft.oldPrice) || 0;
    const list = $('f-list').value;
    $('editorPreview').replaceChildren(
      h('div', { class: 'pv-img' },
        h('img', { src: draft.image || PLACEHOLDER, alt: '', onerror: (e) => { e.target.src = PLACEHOLDER; } }),
        percent ? h('span', { class: 'pv-badge', text: `-${percent}%` }) : null),
      h('div', { class: 'grow' },
        h('small', { text: 'معاينة · كيف كيشوفو الزبون' }),
        h('b', { text: draft.title || 'اسم المنتوج' }),
        h('div', { class: 'pv-price' }, old > price ? h('s', { text: money(old) }) : null, h('strong', { text: price ? money(price) : '— DH' })),
        h('div', { class: 'pv-state', text: draft.hidden ? 'مخفي من المتجر' : `ظاهر · ${LISTS[list]}` }))
    );
  }

  function renderImagePreview() {
    const url = state.editing.draft.image;
    const box = $('imagePreview');
    if (!url) { box.replaceChildren(h('span', { text: 'لا توجد صورة' })); renderPreview(); return; }
    box.replaceChildren(h('img', { src: url, alt: '', onerror: () => box.replaceChildren(h('span', { text: 'تعذر عرض الصورة' })) }));
    renderPreview();
  }

  // Ready sizes and colors, chosen with one tap
  const SIZE_LISTS = [
    ['👕 ملابس', ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']],
    ['👟 حذاء', ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45']]
  ];
  const COLOR_LIST = [
    ['Black', '#111111'], ['White', '#FFFFFF'], ['Grey', '#9CA3AF'], ['Beige', '#D9C7A7'],
    ['Brown', '#7B4A2A'], ['Camel', '#C19A6B'], ['Red', '#D62828'], ['Pink', '#F48FB1'],
    ['Orange', '#F97316'], ['Yellow', '#FACC15'], ['Green', '#2E7D32'], ['Olive', '#6B7B3A'],
    ['Blue', '#2563EB'], ['Navy', '#1E2A5A'], ['Purple', '#7C3AED'], ['Gold', '#C5A059'], ['Silver', '#C0C0C0']
  ];
  const isSizeGroup = (name) => /^(size|sizes|taille|pointure|الحجم|المقاس|القياس|المقاسات|الأحجام)$/i.test(String(name || '').trim());
  const isColorGroup = (name) => /^(colou?rs?|couleurs?|اللون|الألوان|الالوان)$/i.test(String(name || '').trim());
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  const newOption = (name, hex) => ({ name, ...(hex ? { hex } : {}), img: '', soldOut: false, priceAdd: 0 });

  function toggleOption(group, name, hex) {
    const at = group.options.findIndex((o) => sameName(o.name, name));
    if (at >= 0) {
      if (group.options.length === 1) { toast('خاص يبقى خيار واحد على الأقل.', 'error'); return; }
      group.options.splice(at, 1);
    } else {
      const blank = group.options.findIndex((o) => !String(o.name || '').trim());
      if (blank >= 0) group.options.splice(blank, 1, newOption(name, hex)); else group.options.push(newOption(name, hex));
      if (group.options.length > 50) { group.options.pop(); toast('الحد الأقصى 50 خيار.', 'error'); return; }
    }
    markDirty(); renderGroups();
  }

  function sizePicker(group) {
    const has = (name) => group.options.some((o) => sameName(o.name, name));
    return h('div', { class: 'quick-pick' },
      ...SIZE_LISTS.map(([label, names]) => h('div', { class: 'quick-row' },
        h('small', { text: label }),
        h('div', { class: 'quick-chips' }, ...names.map((name) => h('button', {
          type: 'button', class: `quick-chip${has(name) ? ' on' : ''}`, 'aria-pressed': String(has(name)),
          onclick: () => {
            toggleOption(group, name);
            // keep the ready sizes in their natural order (S before M…)
            const order = SIZE_LISTS.flatMap(([, list]) => list);
            const rank = (o) => { const i = order.findIndex((n) => sameName(n, o.name)); return i < 0 ? 999 : i; };
            group.options.sort((a, b) => rank(a) - rank(b));
            renderGroups();
          }
        }, name))))),
      h('small', { class: 'hint', text: 'ضغط على الحجم باش تزيدو ولا تحيدو' }));
  }

  function colorPicker(group) {
    const has = (name) => group.options.some((o) => sameName(o.name, name));
    const hexInput = h('input', { type: 'text', dir: 'ltr', placeholder: '#C5A059', maxlength: 7, 'aria-label': 'كود اللون (hex)' });
    const nameInput = h('input', { type: 'text', dir: 'auto', placeholder: 'سمية اللون', maxlength: 60, 'aria-label': 'سمية اللون' });
    const swatch = h('input', { type: 'color', value: '#C5A059', 'aria-label': 'اختار اللون',
      oninput: (e) => { hexInput.value = e.target.value.toUpperCase(); } });
    hexInput.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(hexInput.value.trim())) swatch.value = hexInput.value.trim(); });
    const addCustom = () => {
      const hex = (hexInput.value.trim() || swatch.value).toUpperCase();
      const name = nameInput.value.trim();
      if (!/^#[0-9A-F]{6}$/.test(hex)) { toast('كود اللون خاصو يكون بحال #C5A059', 'error'); return; }
      if (!name) { toast('كتب سمية اللون', 'error'); nameInput.focus(); return; }
      if (has(name)) { toast('هاد اللون ديجا كاين', 'error'); return; }
      toggleOption(group, name, hex);
    };
    return h('div', { class: 'quick-pick' },
      h('div', { class: 'quick-chips colors' }, ...COLOR_LIST.map(([name, hex]) => h('button', {
        type: 'button', class: `color-chip${has(name) ? ' on' : ''}`, title: name, 'aria-label': name, 'aria-pressed': String(has(name)),
        onclick: () => toggleOption(group, name, hex)
      }, h('span', { style: `background:${hex}` }), h('small', { text: name })))),
      h('div', { class: 'custom-color' }, swatch, hexInput, nameInput,
        h('button', { class: 'btn ghost small', type: 'button', icon: 'plus', onclick: addCustom }, 'زيد')),
      h('small', { class: 'hint', text: 'ضغط على اللون باش تزيدو ولا تحيدو، ولا زيد لون بالكود ديالو (hex)' }));
  }

  // Option groups ("colors" in the shop's JSON)
  function renderGroups() {
    const draft = state.editing.draft;
    const container = $('groupsEditor');
    if (!draft.colors.length) {
      container.replaceChildren(h('p', { class: 'hint', text: 'زيد «الحجم» ولا «اللون» من الأزرار لتحت.' }));
      return;
    }
    container.replaceChildren(...draft.colors.map((group, gi) => h('div', { class: 'group-box' },
      h('div', { class: 'group-head' },
        h('input', { value: group.name, dir: 'auto', placeholder: 'اسم المجموعة (مثال: Size)', 'aria-label': 'اسم المجموعة', maxlength: 40,
          oninput: (e) => { group.name = e.target.value; } }),
        h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف المجموعة', title: 'حذف المجموعة', icon: 'trash',
          onclick: () => { draft.colors.splice(gi, 1); markDirty(); renderGroups(); } })
      ),
      // quick choices: tap a size / a color to add it, tap again to remove it
      isSizeGroup(group.name) ? sizePicker(group) : null,
      isColorGroup(group.name) ? colorPicker(group) : null,
      ...group.options.map((option, oi) => h('div', { class: 'option-row' },
        h('input', { value: option.name, dir: 'auto', placeholder: 'الخيار (مثال: 50 ml)', 'aria-label': 'اسم الخيار', maxlength: 60,
          oninput: (e) => { option.name = e.target.value; } }),
        h('input', { value: option.priceAdd ? String(option.priceAdd) : '', placeholder: '+0 DH', inputmode: 'decimal', dir: 'ltr',
          'aria-label': 'زيادة الثمن', title: 'زيادة على الثمن الأساسي (درهم)',
          oninput: (e) => { option.priceAdd = Number(e.target.value.replace(',', '.')) || 0; } }),
        h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف الخيار', title: 'حذف الخيار', icon: 'close', disabled: group.options.length === 1,
          onclick: () => { group.options.splice(oi, 1); markDirty(); renderGroups(); } }),
        h('div', { class: 'option-extra' },
          h('label', { class: 'mini-check' },
            h('input', { type: 'checkbox', checked: !!option.soldOut, onchange: (e) => { option.soldOut = e.target.checked; } }),
            'نفد'),
          // a color option: its little colored square (tap to change it)
          option.hex ? h('input', { type: 'color', class: 'option-hex', value: option.hex.length === 7 ? option.hex : '#000000', title: 'بدل اللون', 'aria-label': 'بدل اللون',
            oninput: (e) => { option.hex = e.target.value.toUpperCase(); markDirty(); } }) : null,
          h('img', { src: option.img || PLACEHOLDER, alt: '', onerror: (e) => { e.target.src = PLACEHOLDER; } }),
          h('input', { value: option.img || '', placeholder: 'صورة الخيار (اختياري)', dir: 'ltr', 'aria-label': 'رابط صورة الخيار',
            oninput: (e) => { option.img = e.target.value.trim(); } }),
          h('button', { class: 'icon-btn', type: 'button', title: 'رفع صورة للخيار', 'aria-label': 'رفع صورة للخيار', icon: 'camera',
            onclick: () => pickImage((url) => { option.img = url; markDirty(); renderGroups(); }) })
        )
      )),
      h('button', { class: 'btn ghost small', type: 'button', icon: 'plus',
        onclick: () => { group.options.push({ name: '', img: '', soldOut: false, priceAdd: 0 }); markDirty(); renderGroups(); } }, 'زيد خيار')
    )));
  }

  // Quantity offers: [{qty, price (for all the pieces), best (selected first)}]
  const packName = (n) => (n === 1 ? 'قطعة وحدة' : `${n} قطع`);
  function renderPacks() {
    const draft = state.editing.draft;
    const box = $('packsEditor');
    if (!draft.packs.length) { box.replaceChildren(); return; }
    box.replaceChildren(h('div', { class: 'pack-head' }, h('small', { text: 'عدد القطع' }), h('small', { text: 'الثمن ديالهم كاملين' })),
      ...draft.packs.map((pack, i) => h('div', { class: 'option-row pack-row' },
      h('input', { value: pack.qty ? String(pack.qty) : '', placeholder: 'عدد القطع', inputmode: 'numeric', dir: 'ltr', 'aria-label': 'عدد القطع', title: 'عدد القطع',
        oninput: (e) => { pack.qty = parseInt(e.target.value, 10) || ''; markDirty(); } }),
      h('input', { value: pack.price ? String(pack.price) : '', placeholder: 'الثمن ديالهم كاملين (DH)', inputmode: 'decimal', dir: 'ltr', 'aria-label': 'الثمن', title: 'الثمن ديال القطع كاملين',
        oninput: (e) => { pack.price = Number(e.target.value.replace(',', '.')) || ''; markDirty(); } }),
      h('button', { type: 'button', class: `chip${pack.best ? ' on' : ''}`, title: 'هادا اللي كيكون مختار من اللول', 'aria-pressed': String(!!pack.best),
        onclick: () => { draft.packs.forEach((p) => { p.best = p === pack; }); markDirty(); renderPacks(); } }, pack.best ? '⭐ مختار' : '☆'),
      h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف العرض', title: 'حذف العرض', icon: 'close',
        onclick: () => { draft.packs.splice(i, 1); if (draft.packs.length && !draft.packs.some((p) => p.best)) draft.packs[0].best = true; markDirty(); renderPacks(); } }))));
  }
  $('addPackBtn').addEventListener('click', () => {
    const draft = state.editing.draft;
    if (draft.packs.length >= 5) return toast('الحد الأقصى 5 عروض.', 'error');
    const used = draft.packs.map((p) => Number(p.qty) || 0);
    const next = [1, 2, 3, 4, 5, 6, 10].find((n) => !used.includes(n)) || '';
    draft.packs.push({ qty: next, price: '', best: !draft.packs.length });
    markDirty();
    renderPacks();
  });

  // Colors / sizes are off for most products: the switch shows or removes them.
  $('f-hasOptions').addEventListener('change', (e) => {
    const draft = state.editing.draft;
    if (!e.target.checked && draft.colors.length
        && !confirm('تحيد الألوان والأحجام من هاد المنتوج؟')) {
      e.target.checked = true;
      return;
    }
    if (!e.target.checked) draft.colors = [];
    $('optionsBody').hidden = !e.target.checked;
    markDirty();
    renderGroups();
  });
  $('f-stock').addEventListener('input', markDirty);

  document.querySelectorAll('[data-preset-group]').forEach((button) => {
    button.addEventListener('click', () => {
      const draft = state.editing.draft;
      if (draft.colors.length >= 10) return toast('الحد الأقصى 10 مجموعات.', 'error');
      draft.colors.push(presetGroup(button.dataset.presetGroup));
      markDirty();
      renderGroups();
    });
  });

  // Badges
  function renderBadges() {
    const draft = state.editing.draft;
    const container = $('badgesEditor');
    if (!draft.badges.length) {
      container.replaceChildren(h('p', { class: 'hint', text: 'بلا شارات.' }));
      return;
    }
    container.replaceChildren(...draft.badges.map((badge, bi) => {
      const preview = h('span', { class: 'badge-preview', text: badge.label || 'BADGE' });
      preview.style.background = badge.background;
      preview.style.color = badge.textColor;
      return h('div', { class: 'badge-row' },
        h('input', { value: badge.label, maxlength: 30, placeholder: 'النص', 'aria-label': 'نص الشارة', dir: 'ltr',
          oninput: (e) => { badge.label = e.target.value; preview.textContent = e.target.value || 'BADGE'; } }),
        h('select', { 'aria-label': 'مكان الشارة', onchange: (e) => { badge.position = e.target.value; } },
          ...Object.entries(BADGE_POSITIONS).map(([value, label]) => h('option', { value, selected: badge.position === value, text: label }))),
        h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف الشارة', icon: 'trash',
          onclick: () => { draft.badges.splice(bi, 1); markDirty(); renderBadges(); } }),
        h('div', { class: 'swatches' },
          ...BADGE_COLORS.map((color) => {
            const swatch = h('button', { type: 'button', class: `swatch${badge.background.toUpperCase() === color ? ' active' : ''}`,
              'aria-label': `لون ${color}`,
              onclick: () => { badge.background = color; badge.textColor = color === '#C5A059' ? '#111111' : '#FFFFFF'; markDirty(); renderBadges(); } });
            swatch.style.background = color;
            return swatch;
          }),
          preview
        )
      );
    }));
  }

  document.querySelectorAll('[data-preset-badge]').forEach((button) => {
    button.addEventListener('click', () => {
      const draft = state.editing.draft;
      if (draft.badges.length >= 4) return toast('الحد الأقصى 4 شارات.', 'error');
      const kind = button.dataset.presetBadge;
      const percent = discountPercent();
      if (kind === 'discount' && !percent) return toast('دخّل الثمن القديم أولاً باش نحسبو التخفيض.', 'error');
      const presets = {
        new: { label: 'NEW', position: 'top-left', background: '#C5A059', textColor: '#111111' },
        best: { label: 'BEST SELLER', position: 'top-right', background: '#0B4D3B', textColor: '#FFFFFF' },
        discount: { label: `-${percent}%`, position: 'top-left', background: '#DC2626', textColor: '#FFFFFF' },
        custom: { label: '', position: 'bottom-right', background: '#111111', textColor: '#FFFFFF' }
      };
      draft.badges.push(presets[kind]);
      markDirty();
      renderBadges();
    });
  });

  function renderCategoryChecks() {
    const draft = state.editing.draft;
    draft.categories = draft.categories || [];
    const box = $('categoryChecks');
    if (!state.categories.length) {
      box.replaceChildren(h('p', { class: 'hint', text: 'مازال ما كاين حتى تصنيف. زيدهم من «المزيد ← التصنيفات».' }));
      return;
    }
    box.replaceChildren(...state.categories.map((category) => h('label', { class: 'check-pill' },
      h('input', { type: 'checkbox', checked: draft.categories.includes(category.id), onchange: (e) => {
        draft.categories = e.target.checked
          ? [...new Set([...draft.categories, category.id])]
          : draft.categories.filter((id) => id !== category.id);
      } }),
      category.title, category.hidden ? ' (مخفي)' : ''
    )));
  }

  function typeCheckList(selected, onChange) {
    if (!(state.types || []).length) return h('p', { class: 'hint', text: 'ما كاين حتى نوع. زيدهم من «المزيد ← الأنواع».' });
    return h('div', { class: 'check-list' }, ...state.types.map((t) => h('label', { class: 'check-pill' },
      h('input', { type: 'checkbox', checked: selected.includes(t.id), onchange: (e) => onChange(t.id, e.target.checked) }),
      t.title)));
  }

  function renderTypeChecks() {
    const draft = state.editing.draft;
    draft.types = Array.isArray(draft.types) ? draft.types : [];
    $('typeChecks').replaceChildren(typeCheckList(draft.types, (id, on) => {
      draft.types = on ? [...new Set([...draft.types, id])].slice(0, 5) : draft.types.filter((x) => x !== id);
      markDirty();
    }));
  }

  // Save from the editor
  function validateDraft(draft) {
    const problems = [];
    const mark = (id, bad) => $(id).classList.toggle('invalid', bad);
    mark('f-title', !draft.title.trim());
    if (!draft.title.trim()) problems.push('اسم المنتج مطلوب');
    const price = Number(draft.price);
    mark('f-price', !(price > 0));
    if (!(price > 0)) problems.push('الثمن مطلوب وخاصو يكون أكبر من 0');
    const old = draft.oldPrice === '' ? 0 : Number(draft.oldPrice);
    mark('f-oldPrice', Number.isNaN(old) || old < 0);
    const stock = $('f-stock').value.trim();
    if (stock && !/^\d{1,6}$/.test(stock)) {
      $('f-stock').classList.add('invalid');
      problems.push('المخزون خاصو يكون رقم (ولا خليه خاوي).');
    } else {
      $('f-stock').classList.remove('invalid');
    }
    if (Number.isNaN(old) || old < 0) problems.push('الثمن القديم ماشي صحيح');
    mark('f-image', !draft.image);
    if (!draft.image) problems.push('زيد صورة للمنتوج');
    draft.colors.forEach((group) => {
      if (!group.name.trim()) problems.push('كل مجموعة خيارات خاصها سمية');
      if (group.options.some((o) => !o.name.trim())) problems.push(`كل خيار فـ «${group.name || 'المجموعة'}» خاصو سمية`);
    });
    draft.badges.forEach((badge) => { if (!badge.label.trim()) problems.push('كل شارة خاصها نص'); });
    const packQty = new Set();
    draft.packs.forEach((pack) => {
      const n = Number(pack.qty);
      if (!(Number.isInteger(n) && n >= 1 && n <= 99)) problems.push('عدد القطع فكل عرض خاصو يكون بين 1 و 99');
      else if (packQty.has(n)) problems.push(`عرض «${packName(n)}» مكرر`);
      packQty.add(n);
      if (!(Number(pack.price) > 0)) problems.push(`زيد الثمن ديال «${n ? packName(n) : 'العرض'}»`);
    });
    return problems;
  }

  $('editorSave').addEventListener('click', async () => {
    const { list, index, draft } = state.editing;
    if (state.videoBusy) { toast('تسنى حتى يكمل الفيديو، من بعد سجل.', 'error'); return; }
    const problems = validateDraft(draft);
    if (problems.length) {
      toast(problems[0], 'error');
      const firstInvalid = document.querySelector('#editorForm .invalid');
      if (firstInvalid) firstInvalid.focus();
      return;
    }
    const product = { ...draft, price: Number(draft.price), oldPrice: draft.oldPrice === '' ? 0 : Number(draft.oldPrice) };
    const targetList = $('f-list').value;
    const lists = clone(state.lists);
    if (index === null) {
      lists[targetList].unshift(product);
    } else if (targetList === list) {
      lists[list][index] = product;
    } else {
      lists[list].splice(index, 1);
      lists[targetList].unshift(product);
    }
    const button = $('editorSave');
    button.disabled = true;
    const saved = await saveLists(lists, product.hidden ? 'تم الحفظ (المنتج مخفي)' : 'تم الحفظ ✓ التغيير ظاهر فالمتجر');
    const stock = $('f-stock').value.trim();
    if (saved && stock !== state.editing.stockBefore) {
      try {
        const data = await api('/stock', { method: 'PUT', body: { id: product.id, stock } });
        state.stock = state.stock || {};
        if (data.stock === null) delete state.stock[product.id]; else state.stock[product.id] = data.stock;
      } catch (error) {
        toast('المنتج تسجل، ولكن المخزون لا: ' + error.message, 'error');
      }
    }
    button.disabled = false;
    if (saved) closeEditor(true);
  });

  $('editorDelete').addEventListener('click', async () => {
    const { list, index } = state.editing;
    if (index === null) return;
    if (await deleteProduct(list, index)) closeEditor(true);
  });

  // ------------------------------------------------------------ image upload
  function pickImage(onUploaded) {
    state.uploadTarget = onUploaded;
    const input = $('fileInput');
    input.value = '';
    input.click();
  }

  $('uploadMainBtn').addEventListener('click', () => pickImage((url) => {
    state.editing.draft.image = url;
    $('f-image').value = url;
    markDirty();
    renderImagePreview();
  }));

  $('fileInput').addEventListener('change', async () => {
    const file = $('fileInput').files[0];
    const done = state.uploadTarget;
    state.uploadTarget = null;
    if (!file || !done) return;
    toast('جاري رفع الصورة…');
    state.uploading = true;
    let url = '';
    try {
      const blob = await shrinkImage(file);
      const data = await api('/upload', { method: 'POST', raw: blob, contentType: blob.type || 'image/jpeg' });
      url = data.url;
      toast('تم رفع الصورة ✓', 'success');
    } catch (error) {
      toast(error.message || 'تعذر رفع الصورة.', 'error');
    } finally {
      state.uploading = false;
    }
    if (url) await done(url);
  });

  // ------------------------------------------------------- extra photos
  const MAX_GALLERY = 8;

  function renderGallery() {
    const draft = state.editing.draft;
    const items = draft.gallery;
    const move = (from, to) => {
      const [item] = items.splice(from, 1);
      items.splice(to, 0, item);
      markDirty();
      renderGallery();
    };
    $('galleryEditor').replaceChildren(...items.map((url, index) => h('div', { class: 'gallery-item' },
      h('img', { src: url, alt: '', loading: 'lazy', onerror: (e) => { e.target.src = PLACEHOLDER; } }),
      h('span', { class: 'gallery-num', text: String(index + 2) }),
      h('div', { class: 'gallery-tools' },
        h('button', { type: 'button', class: 'mini', 'aria-label': 'قدّم', disabled: index === 0, onclick: () => move(index, index - 1) }, icon('right')),
        h('button', { type: 'button', class: 'mini', 'aria-label': 'أخّر', disabled: index === items.length - 1, onclick: () => move(index, index + 1) }, icon('left')),
        h('button', { type: 'button', class: 'mini danger', 'aria-label': 'حيد الصورة', onclick: () => {
          items.splice(index, 1);
          markDirty();
          renderGallery();
        } }, icon('trash'))))));
    const full = items.length >= MAX_GALLERY;
    $('addGalleryBtn').disabled = full;
    $('addGalleryBtn').lastChild.textContent = full ? `وصلتي للحد (${MAX_GALLERY} صور)` : `زيد صور (${items.length}/${MAX_GALLERY})`;
  }

  $('addGalleryBtn').addEventListener('click', () => {
    $('galleryInput').value = '';
    $('galleryInput').click();
  });

  $('galleryInput').addEventListener('change', async () => {
    if (!state.editing) return;
    const draft = state.editing.draft;
    const room = MAX_GALLERY - draft.gallery.length;
    const files = [...$('galleryInput').files].slice(0, Math.max(0, room));
    if (!files.length) return;
    const button = $('addGalleryBtn');
    button.disabled = true;
    let done = 0;
    for (const file of files) {
      button.lastChild.textContent = `جاري الرفع ${done + 1}/${files.length}…`;
      try {
        const blob = await shrinkImage(file);
        const data = await api('/upload', { method: 'POST', raw: blob, contentType: blob.type || 'image/jpeg' });
        if (state.editing && state.editing.draft === draft) {
          draft.gallery.push(data.url);
          markDirty();
          done += 1;
        }
      } catch (error) {
        toast(error.message || 'تعذر رفع صورة.', 'error');
      }
    }
    if (state.editing && state.editing.draft === draft) renderGallery();
    if (done) toast(`تزادو ${done} صور ✓ ما تنساش تسجل`, 'success');
  });

  // -------------------------------------------------------------- video
  function renderVideo() {
    const draft = state.editing.draft;
    const box = $('videoEditor');
    const busy = state.videoBusy;
    if (busy) {
      box.replaceChildren(h('div', { class: 'video-progress' },
        h('div', { class: 'progress' }, h('i', { style: `width:${busy.percent}%` })),
        h('p', { class: 'note', text: busy.label })));
      return;
    }
    if (!draft.video) {
      box.replaceChildren(h('button', { type: 'button', class: 'btn secondary block', onclick: () => {
        $('videoInput').value = '';
        $('videoInput').click();
      } }, icon('video'), 'رفع فيديو'));
      return;
    }
    const video = h('video', { class: 'video-preview', src: draft.video.src, controls: true, playsinline: true, preload: 'metadata' });
    video.muted = true;
    if (draft.video.poster) video.poster = draft.video.poster;
    box.replaceChildren(video, h('div', { class: 'grid-2' },
      h('button', { type: 'button', class: 'btn ghost block', onclick: () => {
        $('videoInput').value = '';
        $('videoInput').click();
      } }, icon('refresh'), 'بدل الفيديو'),
      h('button', { type: 'button', class: 'btn danger block', onclick: () => {
        if (!confirm('تحيد الفيديو من هاد المنتوج؟')) return;
        draft.video = null;
        markDirty();
        renderVideo();
      } }, icon('trash'), 'حيد الفيديو')));
  }

  function setVideoBusy(percent, label) {
    state.videoBusy = { percent: Math.max(0, Math.min(100, Math.round(percent))), label };
    if (state.editing) renderVideo();
  }

  // XHR (not fetch) so we can show the upload progress.
  function uploadVideoFile(file) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API}/upload-video`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Amani-CMS', '1');
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) setVideoBusy((event.loaded / event.total) * 70, `جاري رفع الفيديو… ${Math.round((event.loaded / event.total) * 100)}%`);
      };
      xhr.onerror = () => reject(new Error('انقطع الاتصال. عاود جرب.'));
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch (_) { data = {}; }
        if (xhr.status === 401) showLogin(data.message || '');
        if (xhr.status >= 200 && xhr.status < 300 && data.job) resolve(data.job);
        else reject(new Error(data.message || 'تعذر رفع الفيديو.'));
      };
      xhr.send(file);
    });
  }

  async function waitForVideo(job) {
    const started = Date.now();
    let percent = 72;
    while (Date.now() - started < 15 * 60 * 1000) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if (!state.videoBusy) return null; // editor closed
      const data = await api(`/video-status?job=${encodeURIComponent(job)}`);
      if (data.status === 'done') return data;
      if (data.status === 'error') throw new Error(data.message || 'تعذر تجهيز الفيديو.');
      percent = Math.min(98, percent + 2);
      setVideoBusy(percent, 'كنجهزو الفيديو باش يخدم مزيان فالتيليفون… (دقيقة ولا جوج)');
    }
    throw new Error('الفيديو طول بزاف. جرب فيديو أقصر.');
  }

  $('videoInput').addEventListener('change', async () => {
    const file = $('videoInput').files[0];
    if (!file || !state.editing) return;
    const draft = state.editing.draft;
    if (file.size > 400 * 1024 * 1024) { toast('الفيديو كبير بزاف (أكثر من 400MB). قصّو شوية.', 'error'); return; }
    setVideoBusy(0, 'جاري رفع الفيديو… 0%');
    try {
      const job = await uploadVideoFile(file);
      setVideoBusy(72, 'كنجهزو الفيديو باش يخدم مزيان فالتيليفون… (دقيقة ولا جوج)');
      const result = await waitForVideo(job);
      if (!result) return;
      state.videoBusy = null;
      if (state.editing && state.editing.draft === draft) {
        draft.video = { src: result.src, poster: result.poster || '' };
        markDirty();
        renderVideo();
        toast('الفيديو واجد ✓ ما تنساش تسجل', 'success');
      }
    } catch (error) {
      state.videoBusy = null;
      if (state.editing) renderVideo();
      toast(error.message || 'تعذر رفع الفيديو.', 'error');
    }
  });

  // Phone photos are big: resize to max 1400px JPEG before uploading.
  async function shrinkImage(file, max = 1400, quality = 0.85) {
    let source;
    try {
      source = await createImageBitmap(file);
    } catch (_) {
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('هاد الملف ماشي صورة.'));
        img.src = URL.createObjectURL(file);
      });
    }
    const width = source.width, height = source.height;
    const scale = Math.min(1, max / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('تعذر تجهيز الصورة.');
    return blob;
  }

  // -------------------------------------------------- inbox (supplier products)
  function setInboxCount(count) {
    $('inboxCount').textContent = String(count || 0);
    $('inboxCount').classList.toggle('zero', !count);
  }

  async function loadInbox() {
    const list = $('inboxList');
    list.replaceChildren(h('div', { class: 'spinner' }));
    try {
      const data = await api('/inbox');
      state.inbox = data.items;
      state.inboxCategories = data.categories || [];
      if (data.types) state.types = data.types;
      setInboxCount(data.items.length);
      renderInbox();
    } catch (error) {
      list.replaceChildren(h('p', { class: 'hint', text: error.message }));
    }
  }
  $('refreshInbox').addEventListener('click', loadInbox);

  function renderInbox() {
    const items = state.inbox || [];
    if (!items.length) {
      $('inboxList').replaceChildren(h('div', { class: 'alert-row' },
        h('span', { class: 'alert-icon calm' }, icon('check')),
        h('span', { class: 'grow' }, h('b', { text: 'الوارد خاوي' }),
          h('small', { text: 'المنتجات الجداد اللي كيلقا البوت ديال الموردين كيبانو هنا.' }))));
      return;
    }
    $('inboxList').replaceChildren(...items.map(inboxCard));
  }

  function inboxCard(item) {
    const form = {
      images: [...item.images], title: item.title, price: String(item.price), oldPrice: String(item.oldPrice || ''),
      description: item.description || '', categories: [...(item.categories || [])], types: [...(item.types || [])],
      stock: '', hasOptions: false, groups: []
    };
    const m = item.market || {};
    const card = h('article', { class: 'inbox-card' });

    // photos: tap to keep / drop; the first kept one is the main photo
    const strip = h('div', { class: 'photo-strip' });
    const drawPhotos = () => strip.replaceChildren(...item.images.map((url) => {
      const index = form.images.indexOf(url);
      return h('button', {
        type: 'button', class: `pick-photo${index < 0 ? ' off' : ''}`, 'aria-pressed': String(index >= 0),
        onclick: () => {
          form.images = index >= 0 ? form.images.filter((u) => u !== url) : [...form.images, url];
          drawPhotos();
        }
      }, h('img', { src: url, alt: '', loading: 'lazy' }),
      index === 0 ? h('span', { class: 'main-tag', text: 'الرئيسية' }) : null,
      h('span', { class: 'tick' }, icon(index >= 0 ? 'check' : 'close')));
    }));
    drawPhotos();

    const facts = [];
    if (m.score != null) facts.push(`🎯 فرصة ${Math.round(m.score)}/100`);
    if (m.presence != null) facts.push(`🇲🇦 كاين فالمغرب ${Math.round(m.presence)}%`);
    if (m.morocco) facts.push(`🛒 السوق فالمغرب ~${money(m.morocco)}`);
    if (m.world && !m.morocco) facts.push(`🌍 برا ~${money(m.world)}`);
    if (item.cost) facts.push(`💼 ثمن الشرا ${money(item.cost)}`);
    if (m.brand) facts.push(`🏷 فيه ماركة: ${m.brand}`);
    if (Array.isArray(item.packs) && item.packs.length) {
      facts.push(`📦 عروض الكمية: ${item.packs.map((p) => `${p.best ? '⭐' : ''}${p.qty} بـ ${money(p.price)}`).join(' · ')}`);
    }

    const title = h('input', { value: form.title, dir: 'auto', maxlength: '120', oninput: (e) => { form.title = e.target.value; } });
    const nameChips = h('div', { class: 'chips wrap' });
    const nameLabel = h('small', { class: 'muted' });
    const drawNames = () => {
      nameLabel.textContent = item.names_from_photo ? 'اقتراحات من التصويرة:' : 'اقتراحات:';
      nameChips.replaceChildren(...(item.names || []).map((name) => h('button', {
        type: 'button', class: 'chip small', onclick: () => { form.title = name; title.value = name; }
      }, name)));
    };
    drawNames();
    // ✨ the name comes from the photo (Gemini), not from the supplier or Google
    const nameButton = h('button', { type: 'button', class: 'chip dashed', onclick: async () => {
      nameButton.disabled = true;
      try {
        const data = await api('/inbox/name', { method: 'POST', body: { id: item.id } });
        item.names = data.names;
        item.names_from_photo = true;
        form.title = data.names[0];
        title.value = data.names[0];
        drawNames();
      } catch (error) { toast(error.message, 'error'); }
      nameButton.disabled = false;
    } }, icon('spark'), 'سمية من التصويرة');

    // stock + colors / sizes, as in the product editor
    const stock = h('input', { value: '', inputmode: 'numeric', dir: 'ltr', placeholder: 'خاوي = ما كيبان والو',
      oninput: (e) => { form.stock = e.target.value.trim(); } });
    const groupsBox = h('div', { class: 'inbox-groups', hidden: true });
    const drawGroups = () => {
      groupsBox.replaceChildren(
        ...form.groups.map((group, gi) => h('div', { class: 'grid-2' },
          h('label', { class: 'field' }, h('span', { text: 'المجموعة' }),
            h('input', { value: group.name, dir: 'auto', maxlength: '40', placeholder: 'اللون / الحجم', oninput: (e) => { group.name = e.target.value; } })),
          h('label', { class: 'field' }, h('span', { text: 'الخيارات (فرق بفاصلة)' }),
            h('input', { value: group.options, dir: 'auto', placeholder: 'أحمر، أزرق، أسود', oninput: (e) => { group.options = e.target.value; } })),
          h('button', { type: 'button', class: 'btn ghost small', icon: 'trash', onclick: () => { form.groups.splice(gi, 1); drawGroups(); } }, 'حيد'))),
        h('div', { class: 'chips wrap' },
          h('button', { type: 'button', class: 'chip dashed', onclick: () => { form.groups.push({ name: 'Color', options: '' }); drawGroups(); } }, icon('plus'), 'اللون'),
          h('button', { type: 'button', class: 'chip dashed', onclick: () => { form.groups.push({ name: 'Size', options: '' }); drawGroups(); } }, icon('plus'), 'الحجم')));
    };
    const optionsSwitch = h('label', { class: 'switch' },
      h('input', { type: 'checkbox', onchange: (e) => {
        form.hasOptions = e.target.checked;
        groupsBox.hidden = !e.target.checked;
        if (e.target.checked && !form.groups.length) form.groups.push({ name: 'Color', options: '' });
        drawGroups();
      } }),
      h('span', { class: 'slider' }), h('span', { text: 'هاد المنتوج عندو ألوان ولا أحجام' }));

    const hint = h('p', { class: 'note' });
    const drawHint = () => {
      const p = Number(form.price), o = Number(form.oldPrice);
      const parts = [];
      if (o > p && p > 0) parts.push(`تخفيض ${Math.round(((o - p) / o) * 100)}% · توفير ${money(o - p)}`);
      if (item.cost && p) parts.push(`الربح ${money(p - item.cost)}`);
      hint.textContent = parts.join(' · ') || 'بلا ثمن قديم = بلا تخفيض';
      hint.className = `note${o - p > BEST_OFFER_MIN_SAVING ? ' good' : ''}`;
    };
    const price = h('input', { value: form.price, inputmode: 'decimal', dir: 'ltr', oninput: (e) => { form.price = e.target.value.replace(',', '.'); drawHint(); } });
    const oldPrice = h('input', { value: form.oldPrice, inputmode: 'decimal', dir: 'ltr', placeholder: 'اختياري', oninput: (e) => { form.oldPrice = e.target.value.replace(',', '.'); drawHint(); } });
    drawHint();

    const cats = state.inboxCategories.length
      ? h('div', { class: 'check-list' }, ...state.inboxCategories.map((c) => h('label', { class: 'check-pill' },
        h('input', { type: 'checkbox', checked: form.categories.includes(c.id), onchange: (e) => {
          form.categories = e.target.checked ? [...new Set([...form.categories, c.id])] : form.categories.filter((id) => id !== c.id);
        } }), c.title, c.hidden ? ' (مخفي)' : '')))
      : h('p', { class: 'hint', text: 'ما كاين حتى تصنيف دابا: غادي يتزاد واحد مناسب بوحدو.' });

    const decide = async (hidden, button) => {
      if (!form.title.trim()) return toast('كتب سمية المنتوج', 'error');
      if (!(Number(form.price) > 0)) return toast('كتب الثمن', 'error');
      if (!form.images.length) return toast('ختار على الأقل تصويرة وحدة', 'error');
      if (form.stock && !/^\d{1,6}$/.test(form.stock)) return toast('المخزون خاصو يكون رقم (ولا خليه خاوي).', 'error');
      button.disabled = true;
      try {
        await api('/inbox/publish', { method: 'POST', body: {
          id: item.id, title: form.title.trim(), price: Number(form.price),
          oldPrice: form.oldPrice ? Number(form.oldPrice) : 0, description: form.description,
          categories: form.categories, types: form.types, images: form.images, hidden, stock: form.stock,
          colors: form.hasOptions ? form.groups.map((g) => ({ name: g.name.trim(), options: g.options.split(/[,،]/).map((o) => o.trim()).filter(Boolean) })) : []
        } });
        toast(hidden ? 'تزاد مخفي ✓ تقدر تكملو من «المنتجات»' : 'تزاد للمتجر ✓ راه ظاهر دابا', 'success');
        state.inbox = state.inbox.filter((x) => x.id !== item.id);
        setInboxCount(state.inbox.length);
        renderInbox();
        await loadProducts();
      } catch (error) {
        toast(error.message, 'error');
        button.disabled = false;
      }
    };
    // ✨ 3 descriptions written by the AI, in the style of the shop's other products
    const description = h('textarea', { rows: '4', dir: 'auto', maxlength: '2000', oninput: (e) => { form.description = e.target.value; } }, form.description);
    const aiBox = h('div', { class: 'ai-options', hidden: true });
    const aiButton = h('button', { type: 'button', class: 'btn secondary block', onclick: async () => {
      if (!form.images.length) return toast('ختار تصويرة أولا: الوصف كيتكتب من التصويرة', 'error');
      aiButton.disabled = true;
      aiBox.hidden = false;
      aiBox.replaceChildren(h('div', { class: 'spinner small' }), h('p', { class: 'hint', text: 'كنكتبو 3 أوصاف…' }));
      try {
        const data = await api('/ai/describe', { method: 'POST', body: {
          image: form.images[0], categories: form.categories
        } });
        aiBox.replaceChildren(h('small', { class: 'muted', text: 'ختار واحد (تقدر تبدل فيه من بعد):' }),
          ...data.options.map((option) => h('button', { type: 'button', class: 'ai-option', onclick: () => {
            form.description = option.text;
            description.value = option.text;
            aiBox.querySelectorAll('.ai-option').forEach((b) => b.classList.remove('chosen'));
            aiBox.querySelector(`[data-label="${CSS.escape(option.label)}"]`)?.classList.add('chosen');
          }, 'data-label': option.label }, h('b', { text: option.label }), h('span', { text: option.text }))));
      } catch (error) {
        aiBox.replaceChildren(h('p', { class: 'hint', text: error.message }));
      } finally {
        aiButton.disabled = false;
      }
    } }, icon('spark'), 'اقترح 3 أوصاف من التصويرة (AI)');

    const addBtn = h('button', { type: 'button', class: 'btn primary block', onclick: (e) => decide(false, e.currentTarget) }, icon('check'), 'زيد للمتجر');
    const hideBtn = h('button', { type: 'button', class: 'btn ghost block', onclick: (e) => decide(true, e.currentTarget) }, icon('eyeOff'), 'زيد مخفي');
    const dropBtn = h('button', { type: 'button', class: 'btn danger block', onclick: async () => {
      if (!confirm('تحيد هاد المنتوج من الوارد؟')) return;
      try {
        await api('/inbox/delete', { method: 'POST', body: { id: item.id } });
        state.inbox = state.inbox.filter((x) => x.id !== item.id);
        setInboxCount(state.inbox.length);
        renderInbox();
      } catch (error) { toast(error.message, 'error'); }
    } }, icon('trash'), 'حيد');

    card.append(...[
      strip,
      facts.length ? h('div', { class: 'facts' }, ...facts.map((f) => h('span', { text: f }))) : null,
      h('label', { class: 'field' }, h('span', { text: 'سمية المنتوج' }), title),
      h('div', {}, nameLabel, nameChips, nameButton),
      h('div', { class: 'grid-2' },
        h('label', { class: 'field' }, h('span', { text: 'الثمن (DH)' }), price),
        h('label', { class: 'field' }, h('span', { text: 'قبل التخفيض' }), oldPrice)),
      hint,
      h('label', { class: 'field' }, h('span', { text: 'المخزون (شحال من حبة)' }), stock),
      h('div', {}, optionsSwitch, groupsBox),
      h('label', { class: 'field' }, h('span', { text: 'الوصف' }), description),
      aiButton, aiBox,
      h('div', {}, h('small', { class: 'muted', text: 'التصنيف (اختياري، خاوي = كيتختار بوحدو):' }), cats),
      h('div', {}, h('small', { class: 'muted', text: 'النوع (للمنتوجات المشابهة):' }),
        typeCheckList(form.types, (id, on) => {
          form.types = on ? [...new Set([...form.types, id])].slice(0, 5) : form.types.filter((x) => x !== id);
        })),
      h('div', { class: 'inbox-actions' }, addBtn, hideBtn, dropBtn),
      h('div', { class: 'inbox-meta' },
        h('small', { class: 'muted', text: `${item.source || ''} · ${new Date(item.created * 1000).toLocaleString('fr-MA', { dateStyle: 'short', timeStyle: 'short' })}` }),
        item.link ? h('a', { href: item.link, target: '_blank', rel: 'noopener', text: 'البوست ديال المورد ↗' }) : null)
    ].filter(Boolean));
    return card;
  }

  $('showLinkBtn').addEventListener('click', () => showLink(false));
  $('resetLinkBtn').addEventListener('click', () => {
    if (confirm('بدل الكود؟ البوت ديال الموردين غادي يحتاج تعاود تربطو بالسطر الجديد.')) showLink(true);
  });
  async function showLink(reset) {
    try {
      const data = await api('/inbox/link', { method: 'POST', body: { reset } });
      const box = $('linkLine');
      box.hidden = false;
      box.replaceChildren(h('code', { text: data.line }), h('button', { type: 'button', class: 'btn secondary', onclick: async () => {
        try { await navigator.clipboard.writeText(data.line); toast('تنسخ ✓', 'success'); }
        catch (_) { toast('نسخو بيدك (ضغط مطول على السطر)', 'error'); }
      } }, icon('copy'), 'نسخ'));
      if (reset) toast('تبدل الكود. عاود الربط فالبوت ديال الموردين.', 'success');
    } catch (error) { toast(error.message, 'error'); }
  }

  // ------------------------------------------------------------------ orders
  const STAGES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', ''];
  $('refreshOrders').addEventListener('click', () => loadOrders(true));
  $('moreOrders').addEventListener('click', () => loadOrders(false));

  function renderStages() {
    const counts = state.orders.counts || {};
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    $('orderStages').replaceChildren(...STAGES.map((stage) => {
      const active = state.orders.status === stage;
      return h('button', {
        type: 'button', class: `chip${active ? ' active' : ''}`, 'aria-pressed': String(active),
        onclick: () => { state.orders.status = stage; loadOrders(true); }
      }, stage ? STATUSES[stage] : 'الكل', h('span', { class: 'count', text: stage ? (counts[stage] || 0) : total }));
    }));
  }

  async function loadOrders(reset) {
    const pageSize = 30;
    if (reset) state.orders = { ...state.orders, offset: 0, items: [] };
    const params = new URLSearchParams({ limit: String(pageSize), offset: String(state.orders.offset) });
    if (state.orders.status) params.set('status', state.orders.status);
    renderStages();
    if (reset) $('orderList').replaceChildren(h('div', { class: 'spinner' }));
    if (reset) loadAmeexSummary();
    if (reset) loadOrdersExport();
    try {
      const data = await api(`/orders?${params}`);
      state.orders.items.push(...data.orders);
      state.orders.offset += data.orders.length;
      state.orders.counts = data.counts || {};
      setPendingBadge(state.orders.counts.pending || 0);
      $('moreOrders').hidden = data.orders.length < pageSize;
      renderStages();
      renderOrders();
      renderOrdersExport();
    } catch (error) {
      $('orderList').replaceChildren();
      toast(error.message, 'error');
    }
  }

  // 📄 «تصدير الكل»: the confirmed orders in one PDF. The server makes it (it goes on even when the CMS is
  // closed); when it is ready, a download button shows here.
  let ordersExport = { state: 'none' };
  let exportTimer = null;
  async function loadOrdersExport(again) {
    clearTimeout(exportTimer);
    const before = ordersExport.state;
    try { ordersExport = await api('/orders/export'); } catch (_) { /* shown again on the next look */ }
    if (ordersExport.state === 'working') exportTimer = setTimeout(() => loadOrdersExport(true), 2500);
    if (again && before === 'working' && ordersExport.state === 'ready') toast('ملف الـ PDF واجد ✓ ضغط «تنزيل»', 'success');
    if (again && before === 'working' && ordersExport.state === 'failed') toast('ما قدرناش نصاوبو الملف. عاود.', 'error');
    renderOrdersExport();
  }

  function renderOrdersExport() {
    const box = $('ordersExport');
    box.hidden = state.orders.status !== 'confirmed';
    if (box.hidden) return;
    const count = (state.orders.counts || {}).confirmed || 0;
    const working = ordersExport.state === 'working';
    const start = h('button', {
      type: 'button', class: `btn ${ordersExport.state === 'ready' ? 'secondary' : 'primary'} small`, icon: 'printer',
      disabled: working || !count,
      onclick: async () => {
        try { ordersExport = await api('/orders/export', { method: 'POST', body: {} }); }
        catch (error) { toast(error.message, 'error'); return; }
        toast('بدينا نصاوبو الملف. تقدر تخرج، غادي يكمل بوحدو.');
        loadOrdersExport(true);
      }
    }, working ? 'كيتصاوب الملف…' : ordersExport.state === 'ready' ? 'عاود التصدير' : `تصدير الكل PDF (${count})`);
    const parts = [start];
    if (working) parts.push(h('small', { class: 'hint', text: 'تقدر تخرج من الموقع، الملف كيتصاوب بوحدو.' }));
    if (ordersExport.state === 'ready') {
      parts.unshift(h('button', { type: 'button', class: 'btn primary small', icon: 'download', onclick: downloadOrdersExport },
        `تنزيل PDF · ${ordersExport.count} طلب`));
      parts.push(h('small', { class: 'hint', text: `تصاوب ${ago(ordersExport.made_at)}` }));
    }
    box.replaceChildren(...parts);
  }

  async function downloadOrdersExport(event) {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const response = await fetch(`${API}/orders/export/file`, { headers: { 'X-Amani-CMS': '1' }, credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) {
        let message = 'ما قدرناش ننزلو الملف. عاود.';
        try { message = (await response.json()).message || message; } catch (_) { /* not JSON */ }
        throw new Error(message);
      }
      const url = URL.createObjectURL(await response.blob());
      const link = h('a', { href: url, download: ordersExport.name || 'Amani-commandes.pdf' });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('تنزل الملف فـ Downloads ✓', 'success');
    } catch (error) { toast(error.message, 'error'); }
    finally { button.disabled = false; }
  }

  function whatsappNumber(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 10 && digits.startsWith('0')) digits = `212${digits.slice(1)}`;
    return digits;
  }

  function phoneKey(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return String(phone || '').trim().toLowerCase(); // any phone is taken: no digits = only itself
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.startsWith('212')) digits = `0${digits.slice(3)}`;
    return digits;
  }

  function ago(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'دابا';
    if (minutes < 60) return `قبل ${minutes} دقيقة`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `قبل ${hours} ساعة`;
    return date.toLocaleString('ar-MA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function whatsappMessage(order) {
    const items = order.items.map((item) => {
      const variants = (item.variants || []).map((v) => v.option).filter(Boolean).join(' · ');
      return `- ${item.quantity} × ${item.title}${variants ? ` (${variants})` : ''}`;
    }).join('\n');
    return `السلام عليكم ${order.customer.name}، معاك Amani Market.\n`
      + `بغينا نأكدو معاك الطلب ديالك رقم ${order.order_number}:\n${items}\n`
      + `المجموع: ${money(order.total)} (الدفع عند الاستلام).\n`
      + `واش نصيفطوه ليك لـ: ${order.customer.address}؟ شكراً`;
  }

  async function changeStatus(order, status) {
    const previous = order.status;
    try {
      const data = await api(`/orders/${encodeURIComponent(order.order_id)}`, { method: 'PATCH', body: { status } });
      Object.assign(order, data.order);
      const counts = state.orders.counts;
      counts[previous] = Math.max(0, (counts[previous] || 0) - 1);
      counts[order.status] = (counts[order.status] || 0) + 1;
      setPendingBadge(counts.pending || 0);
      if (state.orders.status && state.orders.status !== order.status) {
        state.orders.items = state.orders.items.filter((o) => o !== order);
      }
      renderStages();
      renderOrders();
      renderOrdersExport();
      toast(`الحالة: ${STATUSES[order.status]}`, 'success');
    } catch (error) {
      toast(error.message, 'error');
      renderOrders();
    }
  }

  function renderOrders() {
    const container = $('orderList');
    if (!state.orders.items.length) {
      container.replaceChildren(h('div', { class: 'empty' }, icon('check'),
        h('p', { text: state.orders.status === 'pending' ? 'ما بقا حتى طلب جديد. مزيان!' : 'ما كاين حتى طلب هنا.' })));
      return;
    }
    // Same phone ordering again within 24 hours = worth a check before shipping.
    const byPhone = {};
    state.orders.items.forEach((order) => {
      const key = phoneKey(order.customer.phone);
      (byPhone[key] = byPhone[key] || []).push(new Date(order.created_at).getTime());
    });
    container.replaceChildren(...state.orders.items.map((order) => {
      const times = (byPhone[phoneKey(order.customer.phone)] || []).sort();
      const sameDay = times.filter((t) => Math.abs(t - new Date(order.created_at).getTime()) <= 86400000).length;
      const suspicious = sameDay >= 2;
      const next = NEXT_STEP[order.status];
      const wa = whatsappNumber(order.customer.phone);
      const select = h('select', { 'aria-label': 'بدّل الحالة' },
        ...Object.entries(STATUSES).map(([value, label]) => h('option', { value, selected: order.status === value, text: label })));
      select.addEventListener('change', () => changeStatus(order, select.value));
      return h('article', { class: `order-card${suspicious ? ' suspicious' : ''}` },
        suspicious ? h('div', { class: 'order-flag' }, icon('alert'), `نفس الرقم طلب ${sameDay} مرات فـ 24 ساعة`) : null,
        h('div', { class: 'order-top' },
          h('div', {},
            h('b', { text: order.customer.name }),
            h('small', { text: `${order.order_number} · ${ago(order.created_at)}` })),
          h('div', {},
            h('div', { class: 'order-total', text: money(order.total) }),
            h('span', { class: `status-pill st-${order.status}`, text: STATUSES[order.status] }))),
        h('ul', { class: 'order-items' }, ...order.items.map((item) => {
          const variants = (item.variants || []).map((v) => v.option).filter(Boolean).join(' · ');
          return h('li', {},
            h('span', { text: `${item.quantity} × ${item.title}${variants ? ` (${variants})` : ''}` }),
            h('span', { text: money(item.line_total) }));
        })),
        h('div', { class: 'order-address' }, icon('pin'), h('span', { text: order.customer.address })),
        ameexLine(order),
        h('div', { class: 'order-actions' },
          next ? h('button', { type: 'button', class: 'btn primary', icon: 'check', onclick: () => changeStatus(order, next[0]) }, next[1]) : null,
          h('a', { class: 'icon-btn', href: `tel:${order.customer.phone.replace(/[^0-9+]/g, '')}`, 'aria-label': `عيط لـ ${order.customer.phone}`, title: order.customer.phone, icon: 'phone' }),
          wa ? h('a', { class: 'icon-btn wa', href: `https://wa.me/${wa}?text=${encodeURIComponent(whatsappMessage(order))}`, target: '_blank', rel: 'noopener', 'aria-label': 'رسالة WhatsApp جاهزة', title: 'رسالة WhatsApp جاهزة', icon: 'chat' }) : null,
          select)
      );
    }));
  }

  // ----------------------------------------------------------------- 🚚 AMEEX
  // A confirmed order goes to AMEEX in one tap (ameex.py): the tracking code comes back and is kept
  // on the order; the parcel's status then follows by itself (AMEEX's webhook + a refresh now and then).
  let ameexInfo = null;
  let ameexCities = null;
  async function loadAmeexSummary() {
    try { ameexInfo = await api('/ameex'); } catch (_) { ameexInfo = null; }
    $('ameexRefresh').hidden = !(ameexInfo && ameexInfo.configured);
    if (state.tab === 'orders' && state.orders.items.length) renderOrders();
  }
  $('ameexRefresh').addEventListener('click', async () => {
    $('ameexRefresh').disabled = true;
    try {
      const data = await api('/ameex/refresh', { method: 'POST', body: {} });
      toast(data.updated ? `تبدلات الحالة ديال ${data.updated} كولي ✓` : 'ما تبدل والو فالكوليات', 'success');
      if (data.updated) loadOrders(true);
    } catch (error) { toast(error.message, 'error'); }
    finally { $('ameexRefresh').disabled = false; }
  });

  function ameexLine(order) {
    const parcel = order.ameex;
    const testParcel = parcel && parcel.code.startsWith('SBX-');
    if (testParcel && ameexInfo && ameexInfo.mode === 'live' && order.status !== 'cancelled') {
      // a sandbox parcel is not real: send the order again, for real this time
      return h('div', { class: 'ameex-test' },
        h('small', { text: `${parcel.code}: كولي ديال التجربة، ما كيتوصلش.` }),
        h('button', { type: 'button', class: 'btn secondary block ameex-send', icon: 'truck', onclick: () => openAmeexSend(order) }, 'صيفط لـ AMEEX بصح'));
    }
    if (parcel) {
      const pill = h('span', { class: 'ameex-status', text: parcel.name || parcel.status });
      if (parcel.color) pill.style.setProperty('--st', parcel.color);
      return h('div', { class: 'ameex-line' }, icon('truck'),
        h('b', { class: 'ameex-code', text: parcel.code }), pill,
        parcel.city ? h('small', { text: parcel.city }) : null,
        testParcel ? null : h('button', { type: 'button', class: 'btn primary small ameex-print', icon: 'printer', onclick: (event) => printAmeexLabel(order, event.currentTarget) }, 'طبع'),
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'نسخ رقم التتبع', title: 'نسخ رقم التتبع', icon: 'copy',
          onclick: async () => {
            try { await navigator.clipboard.writeText(parcel.code); toast('تنسخ رقم التتبع ✓', 'success'); }
            catch (_) { toast(parcel.code, 'success'); }
          } }));
    }
    if (!ameexInfo || !ameexInfo.configured || !['pending', 'confirmed', 'processing'].includes(order.status)) return null;
    return h('button', { type: 'button', class: 'btn secondary block ameex-send', icon: 'truck', onclick: () => openAmeexSend(order) },
      ameexInfo.mode === 'test' ? 'صيفط لـ AMEEX (تجربة)' : 'صيفط لـ AMEEX');
  }

  // 🖨️ AMEEX's own label, saved as a PDF in Downloads (drawn in a hidden frame: no other page opens)
  async function printAmeexLabel(order, button) {
    button.disabled = true;
    const code = order.ameex.code;
    let frame = null;
    const done = () => { button.disabled = false; if (frame) frame.remove(); window.removeEventListener('message', onMessage); clearTimeout(timer); };
    const onMessage = (event) => {
      if (!frame || event.source !== frame.contentWindow || !event.data || !event.data.amaniLabel) return;
      done();
      if (!event.data.ok) { toast('ما قدرناش نصاوبو الملف. عاود.', 'error'); return; }
      const url = URL.createObjectURL(new Blob([event.data.buffer], { type: 'application/pdf' }));
      const link = h('a', { href: url, download: event.data.name || `AMEEX-${code}.pdf` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('تنزل الملصق فـ Downloads ✓', 'success');
    };
    const timer = setTimeout(() => { done(); toast('AMEEX طولات بزاف. عاود.', 'error'); }, 45000);
    window.addEventListener('message', onMessage);
    toast('كنوجدو الملصق…');
    try {
      const data = await api(`/orders/${order.order_id}/ameex/label`, { method: 'POST', body: {} });
      frame = h('iframe', { class: 'ameex-pdf-frame', title: 'الملصق', 'aria-hidden': 'true', tabindex: '-1' });
      frame.src = `${data.url}?mode=pdf`;
      document.body.append(frame);
    } catch (error) {
      done();
      toast(error.message, 'error');
    }
  }

  // the city written by the buyer (often in Arabic) → AMEEX's list
  const CITY_WORDS = {
    'الدار البيضاء': 'Casablanca', 'البيضاء': 'Casablanca', 'كازا': 'Casablanca', 'كازابلانكا': 'Casablanca', 'casa': 'Casablanca',
    'الرباط': 'Rabat', 'سلا': 'Sale', 'تمارة': 'Temara', 'القنيطرة': 'Kenitra', 'المحمدية': 'Mohammedia',
    'الجديدة': 'El Jadida', 'ازمور': 'Azemmour', 'أزمور': 'Azemmour', 'مراكش': 'Marrakech', 'فاس': 'Fes', 'مكناس': 'Meknes',
    'طنجة': 'Tanger', 'تطوان': 'Tetouan', 'أكادير': 'Agadir', 'اكادير': 'Agadir', 'وجدة': 'Oujda', 'الناظور': 'Nador',
    'آسفي': 'Safi', 'اسفي': 'Safi', 'بني ملال': 'Beni Mellal', 'خريبكة': 'Khouribga', 'سطات': 'Settat', 'برشيد': 'Berrechid',
    'العرائش': 'Larache', 'القصر الكبير': 'Ksar El Kebir', 'الحسيمة': 'Al Hoceima', 'تازة': 'Taza', 'الصويرة': 'Essaouira',
    'ورزازات': 'Ouarzazate', 'الراشيدية': 'Errachidia', 'العيون': 'Laayoune', 'الداخلة': 'Dakhla', 'كلميم': 'Guelmim',
    'تيزنيت': 'Tiznit', 'تارودانت': 'Taroudant', 'إنزكان': 'Inezgane', 'انزكان': 'Inezgane', 'الفقيه بن صالح': 'Fquih Ben Salah',
    'خنيفرة': 'Khenifra', 'إفران': 'Ifrane', 'ايفران': 'Ifrane', 'سيدي قاسم': 'Sidi Kacem', 'سيدي سليمان': 'Sidi Slimane',
    'الخميسات': 'Khemisset', 'بركان': 'Berkane', 'تاوريرت': 'Taourirt', 'وزان': 'Ouezzane', 'شفشاون': 'Chefchaouen',
    'المضيق': 'M Diq', 'الفنيدق': 'Fnideq', 'مرتيل': 'Martil', 'بنسليمان': 'Benslimane', 'بوزنيقة': 'Bouznika'
  };
  const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim(); // letters only (، and the like are spaces)
  function guessCity(address, cities) {
    const text = ` ${plain(address)} `;
    let best = null;
    const consider = (name, city) => { if (city && text.includes(` ${plain(name)} `) && (!best || name.length > best.length)) best = { length: name.length, city }; };
    const byName = new Map(cities.map((c) => [plain(c.name), c]));
    Object.entries(CITY_WORDS).forEach(([word, latin]) => consider(word, byName.get(plain(latin))));
    cities.forEach((c) => consider(c.name, c));
    return best ? best.city : null;
  }

  async function openAmeexSend(order) {
    const holder = h('div', { class: 'replay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'صيفط لـ AMEEX' });
    const panel = h('div', { class: 'replay-panel ameex-panel' }, h('div', { class: 'spinner' }));
    const close = () => { holder.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    holder.addEventListener('click', (event) => { if (event.target === holder) close(); });
    document.addEventListener('keydown', onKey);
    holder.append(panel);
    document.body.append(holder);
    try {
      if (!ameexCities) ameexCities = (await api('/ameex/cities')).cities;
    } catch (error) {
      panel.replaceChildren(h('p', { class: 'empty', text: error.message }));
      return;
    }
    const guess = guessCity(order.customer.address, ameexCities);
    const field = (label, input) => h('label', { class: 'field' }, h('span', { text: label }), input);
    const products = order.items.map((item) => {
      const variants = (item.variants || []).map((v) => v.option).filter(Boolean).join(' ');
      return `${item.quantity}× ${item.title}${variants ? ` ${variants}` : ''}`;
    }).join(' + ');
    const receiver = h('input', { type: 'text', value: order.customer.name, maxlength: '120', dir: 'auto' });
    const phone = h('input', { type: 'tel', value: order.customer.phone, maxlength: '30', dir: 'ltr' });
    const search = h('input', { type: 'search', placeholder: 'قلب على المدينة…', value: guess ? guess.name : '' });
    const city = h('select', { 'aria-label': 'المدينة' });
    const fill = () => {
      const q = plain(search.value);
      const list = ameexCities.filter((c) => !q || plain(c.name).includes(q)).slice(0, 80);
      const keep = city.value;
      city.replaceChildren(h('option', { value: '', text: list.length ? '— ختار المدينة —' : 'ما لقينا حتى مدينة' }),
        ...list.map((c) => h('option', { value: String(c.id), text: c.name })));
      if (list.some((c) => String(c.id) === keep)) city.value = keep;
      else if (guess && list.some((c) => c.id === guess.id)) city.value = String(guess.id);
      else if (list.length === 1) city.value = String(list[0].id);
    };
    search.addEventListener('input', fill);
    fill();
    const address = h('textarea', { rows: '2', maxlength: '400', value: order.customer.address, dir: 'auto' });
    const cod = h('input', { type: 'number', min: '0', step: '0.01', value: String(Number(order.total)), dir: 'ltr' });
    const product = h('input', { type: 'text', value: products.slice(0, 300), maxlength: '300', dir: 'auto' });
    // ✨ Gemini tidies the city, the address and the product line; a field the owner already changed is kept
    const touched = new Set();
    [receiver, search, address, product].forEach((input) => input.addEventListener('input', () => touched.add(input)));
    const lines = { ar: '', fr: '' };
    const langButton = (lang, text) => h('button', { type: 'button', class: 'chip small', 'data-lang': lang, onclick: () => {
      if (lines[lang]) { product.value = lines[lang]; touched.delete(product); }
      langs.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('active', chip.dataset.lang === lang));
    } }, text);
    const langs = h('div', { class: 'ameex-langs', hidden: true }, langButton('ar', 'عربية'), langButton('fr', 'Français'));
    const aiNote = h('small', { class: 'hint', text: '✨ Gemini كيصلح المدينة والعنوان والمنتوج…' });
    const cityLabel = h('span', { text: guess ? `المدينة (لقيناها فالعنوان: ${guess.name})` : 'المدينة (ما لقيناهاش فالعنوان، قلب عليها)' });
    api(`/orders/${order.order_id}/ameex/suggest`, { method: 'POST', body: {} }).then((ai) => {
      if (!holder.isConnected) return;
      lines.ar = ai.product_ar; lines.fr = ai.product_fr;
      if (lines.ar && !touched.has(product)) product.value = lines.ar;
      if (lines.ar || lines.fr) { langs.hidden = false; langs.querySelector('[data-lang="ar"]').classList.add('active'); }
      if (ai.address && !touched.has(address)) address.value = ai.address;
      if (ai.name && !touched.has(receiver)) receiver.value = ai.name;
      const wanted = plain(ai.city);
      const found = wanted && (ameexCities.find((c) => plain(c.name) === wanted)
        || ameexCities.find((c) => plain(c.name).startsWith(wanted) || wanted.startsWith(plain(c.name))));
      if (found && !touched.has(search)) {
        search.value = found.name; fill(); city.value = String(found.id);
        cityLabel.textContent = `المدينة (✨ Gemini: ${found.name})`;
      }
      aiNote.textContent = '✨ صلحهم Gemini (السمية، المدينة، العنوان، المنتوج). شوفهم قبل ما تصيفط.';
    }).catch(() => { aiNote.remove(); });
    const comment = h('input', { type: 'text', value: '', maxlength: '300', placeholder: 'مثلاً: عيط قبل ما تجي' });
    const send = h('button', { type: 'button', class: 'btn primary block', icon: 'truck' }, 'صيفط دابا');
    send.addEventListener('click', async () => {
      if (!city.value) { toast('ختار المدينة من اللائحة', 'error'); city.focus(); return; }
      send.disabled = true;
      try {
        const data = await api(`/orders/${order.order_id}/ameex`, { method: 'POST', body: {
          city: Number(city.value), receiver: receiver.value, phone: phone.value, address: address.value,
          cod: cod.value, product: product.value, comment: comment.value
        } });
        Object.assign(order, data.order);
        close();
        toast(`تصيفط ✓ رقم التتبع: ${data.order.ameex.code}`, 'success');
        loadOrders(true);
      } catch (error) {
        toast(error.message, 'error');
        send.disabled = false;
      }
    });
    panel.replaceChildren(
      h('div', { class: 'replay-head' },
        h('div', { class: 'grow' }, h('h2', { text: '🚚 صيفط لـ AMEEX' }),
          h('small', { text: `${order.order_number}${ameexInfo && ameexInfo.mode === 'test' ? ' · تجربة (ما كيتصيفط والو بصح)' : ''}` })),
        h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'سد', icon: 'close', onclick: close })),
      field('السمية', receiver), field('التيليفون', phone),
      aiNote,
      h('div', { class: 'field' }, cityLabel, search, city),
      field('العنوان', address), field('المبلغ اللي يخلص الزبون (DH)', cod),
      h('div', { class: 'field' }, h('span', { text: 'المنتوج (اللي كيتكتب فالملصق)' }), langs, product),
      field('ملاحظة للموزع', comment),
      send);
  }

  async function loadAmeexTab() {
    const body = $('ameexBody');
    body.replaceChildren(h('div', { class: 'spinner' }));
    let info;
    try { info = await api('/ameex'); } catch (error) { body.replaceChildren(h('p', { class: 'empty', text: error.message })); return; }
    ameexInfo = info;
    const apiId = h('input', { type: 'text', inputmode: 'numeric', value: info.api_id || '', dir: 'ltr', placeholder: '35161' });
    const apiKey = h('input', { type: 'password', autocomplete: 'off', dir: 'ltr', placeholder: info.configured ? `•••• ${info.key_end} (خليه خاوي باش يبقى)` : 'test_… ولا المفتاح الحقيقي' });
    const secret = h('input', { type: 'password', autocomplete: 'off', dir: 'ltr', placeholder: info.has_secret ? '•••• (محطوط)' : 'اختياري' });
    const save = h('button', { type: 'button', class: 'btn primary block' }, 'حفظ وتجربة');
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        await api('/ameex', { method: 'PUT', body: { api_id: apiId.value, api_key: apiKey.value, webhook_secret: secret.value } });
        ameexCities = null;
        toast('AMEEX مربوط ✓', 'success');
        loadAmeexTab();
      } catch (error) { toast(error.message, 'error'); save.disabled = false; }
    });
    const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { text: label }), input, hint ? h('small', { class: 'hint', text: hint }) : null);
    const status = info.configured
      ? h('p', { class: 'ameex-state ok', text: info.mode === 'test' ? '🧪 مربوط بمفتاح التجربة: الكوليات كيكونو غير ديال التجربة (SBX-)، ما كيتصيفط والو بصح.' : '✅ مربوط بالمفتاح الحقيقي: الكوليات كيتصيفطو بصح.' })
      : h('p', { class: 'ameex-state', text: 'ما مربوطش. حط API Id والمفتاح من AMEEX ← المطوّر / API.' });
    const parts = [status,
      h('fieldset', { class: 'card' },
        field('API Id', apiId),
        field('المفتاح (API key)', apiKey, 'كيتحفظ فالسيرفر بوحدو، وما كيبانش مرة أخرى.'),
        field('Webhook secret', secret, 'اختياري: إلا درتيه فـ AMEEX، حطو هنا باش نتأكدو أن الحالات جاية من AMEEX.'),
        save)];
    if (info.configured) {
      const sizes = [['Label_100_150', '10 × 15 سم (رولو 101.6 × 152.4)'], ['Label_100_100', '10 × 10 سم'], ['Label_70_100', '7 × 10 سم'], ['Label_A4', 'ورقة A4 (ملصق واحد)'], ['Label_A4_8', 'ورقة A4 فيها 8 ملصقات']];
      const size = h('select', {}, ...sizes.map(([value, text]) => h('option', { value, text })));
      size.value = info.label || 'Label_100_100';
      size.addEventListener('change', async () => {
        try { await api('/ameex/label', { method: 'PUT', body: { label: size.value } }); ameexInfo.label = size.value; toast('تحفظ القياس ✓', 'success'); }
        catch (error) { toast(error.message, 'error'); }
      });
      parts.push(h('fieldset', { class: 'card' },
        field('🖨️ قياس الملصق', size, 'ختارو مرة وحدة على حساب الطابعة. من بعد، زر «طبع» فكل طلب كيطبع بهاد القياس.')));
    }
    if (info.webhook_url) {
      parts.push(h('fieldset', { class: 'card' },
        h('b', { text: 'رابط الـ Webhook' }),
        h('small', { class: 'hint', text: 'لصقو فـ AMEEX (خانة Webhook) باش الحالة ديال كل كولي توصل هنا بوحدها:' }),
        h('code', { class: 'ameex-url', text: info.webhook_url }),
        h('button', { type: 'button', class: 'btn secondary', icon: 'copy', onclick: async () => {
          try { await navigator.clipboard.writeText(info.webhook_url); toast('تنسخ ✓', 'success'); }
          catch (_) { toast('نسخو بيدك', 'error'); }
        } }, 'نسخ الرابط')));
    }
    if (info.configured) {
      parts.push(h('button', { type: 'button', class: 'btn ghost block danger', onclick: async () => {
        if (!confirm('تحيد الربط مع AMEEX؟ الكوليات اللي تصيفطو كيبقاو عندهم رقم التتبع.')) return;
        try { await api('/ameex/forget', { method: 'POST', body: {} }); toast('تحيد الربط', 'success'); loadAmeexTab(); }
        catch (error) { toast(error.message, 'error'); }
      } }, 'حيد الربط'));
    }
    body.replaceChildren(...parts);
  }

  // ----------------------------------------------------------------- history
  async function loadHistory() {
    const container = $('historyList');
    try {
      const data = await api('/history');
      if (!data.items.length) {
        container.replaceChildren(h('p', { class: 'empty', text: 'السجل خاوي. كيبدا مع أول حفظ.' }));
        return;
      }
      container.replaceChildren(...data.items.map((item) => {
        const date = new Date(item.saved_at);
        return h('div', { class: 'history-item' },
          h('div', {},
            h('strong', { text: Number.isNaN(date.getTime()) ? item.name : date.toLocaleString('ar-MA', { dateStyle: 'medium', timeStyle: 'short' }) }),
            h('small', { text: `${item.count} منتج · النسخة اللي كانت قبل هاد الحفظ` })
          ),
          h('button', { class: 'btn ghost small', type: 'button', icon: 'history', onclick: () => restore(item) }, 'رجّع')
        );
      }));
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  async function restore(item) {
    if (!confirm('ترجع لهاد النسخة؟ النسخة الحالية حتى هي غادي تتحفظ فالسجل.')) return;
    try {
      const data = await api('/history/restore', { method: 'POST', body: { name: item.name, version: state.version } });
      state.lists = data.lists;
      state.version = data.version;
      state.categories = data.categories || [];
      renderProducts();
      renderCategoriesTab();
      toast('تم الاسترجاع ✓', 'success');
      loadHistory();
    } catch (error) {
      toast(error.message, 'error');
      if (error.status === 409) loadProducts();
    }
  }

  $('addProductBtn').addEventListener('click', () => openEditor('popular', null));

  // -------------------------------------------------------------- categories
  function productsIn(categoryId) {
    return allProducts().filter(({ product }) => (product.categories || []).includes(categoryId));
  }

  function saveCategories(categories, message) {
    return saveLists(clone(state.lists), message, categories);
  }

  // ------------------------------------------------------------ product types
  async function saveTypes(next, message) {
    try {
      const data = await api('/types', { method: 'PUT', body: { types: next } });
      state.types = data.types;
      renderTypesTab();
      toast(message, 'success');
    } catch (error) { toast(error.message, 'error'); }
  }

  function renderTypesTab() {
    const list = $('typeList');
    const types = state.types || [];
    const count = (id) => allProducts().filter(({ product }) => (product.types || []).includes(id)).length;
    list.replaceChildren(...types.map((t, index) => h('article', { class: 'category-row' },
      h('div', { class: 'category-head' }, h('div', {}, h('strong', { text: t.title }), h('div', { class: 'hint', text: `${count(t.id)} منتج` }))),
      h('div', { class: 'row-actions' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'بدّل السمية', icon: 'edit', onclick: () => {
          const title = (prompt('السمية الجديدة ديال النوع:', t.title) || '').trim();
          if (!title || title === t.title) return;
          const next = clone(types); next[index].title = title; saveTypes(next, 'تبدلات السمية');
        } }),
        h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف', icon: 'trash', onclick: () => {
          if (!confirm(`تحيد النوع «${t.title}»؟ المنتوجات ما كيتمسحوش، غير كيتحيد منهم هاد النوع.`)) return;
          saveTypes(types.filter((_, i) => i !== index), 'تحيد النوع');
        } }))))
    );
    if (!types.length) list.replaceChildren(h('p', { class: 'empty', text: 'ما كاين حتى نوع.' }));
  }
  $('addTypeBtn').addEventListener('click', () => {
    const title = (prompt('سمية النوع الجديد (مثلا: 🧸 الأطفال):') || '').trim();
    if (title) saveTypes([...(state.types || []), { title }], 'تزاد النوع ✓');
  });

  // ------------------------------------------------------------------ banners
  state.banners = null;
  async function loadBanners() {
    try {
      const data = await api('/banners');
      state.banners = data.banners || {};
      state.bannersWereSet = data.banners !== null;
    } catch (error) { toast(error.message, 'error'); return; }
    const scope = $('bannerScope');
    const current = scope.value || 'home';
    scope.replaceChildren(h('option', { value: 'home', text: '🏠 كل الأصناف (الافتراضي)' }),
      ...state.categories.map((c) => h('option', { value: c.id, text: `📂 ${c.title}` })));
    scope.value = [...scope.options].some((o) => o.value === current) ? current : 'home';
    renderBanners();
  }
  $('bannerScope').addEventListener('change', renderBanners);

  function renderBanners() {
    const scope = $('bannerScope').value || 'home';
    const slides = state.banners[scope] || (state.banners[scope] = []);
    const linkOptions = [h('option', { value: '', text: 'بلا رابط' }),
      ...state.categories.map((c) => h('option', { value: `/c/${c.id}`, text: `📂 ${c.title}` })),
      ...allProducts().map(({ product }) => h('option', { value: `/p/${product['pro-id123']}`, text: `🛍 ${product.title}` }))];
    const list = $('bannerList');
    if (!slides.length) {
      list.replaceChildren(h('p', { class: 'hint', text: scope === 'home'
        ? (state.bannersWereSet ? 'ما كاين حتى صورة: الأصناف اللي ما عندهومش صور ديالهم ما غاديش يبان فيهم البانر.' : 'مازال ما زدتي والو: كيبانو الصور القدام ديال الموقع (السماعات) حتى تزيد ديالك وتحفظ.')
        : 'ما كاين حتى صورة لهاد التصنيف: كيبانو صور «كل الأصناف».' }));
      return;
    }
    list.replaceChildren(...slides.map((slide, index) => {
      const select = h('select', { onchange: (e) => { slide.link = e.target.value; } }, ...linkOptions.map((o) => o.cloneNode(true)));
      select.value = slide.link || '';
      const move = (step) => {
        const target = index + step;
        if (target < 0 || target >= slides.length) return;
        [slides[index], slides[target]] = [slides[target], slides[index]];
        renderBanners();
      };
      return h('article', { class: 'banner-item' },
        h('img', { src: slide.image, alt: '' }),
        h('label', { class: 'field' }, h('span', { text: 'فاش يضغط عليها الزبون' }), select),
        h('div', { class: 'row-actions' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'لفوق', icon: 'up', disabled: index === 0, onclick: () => move(-1) }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'لتحت', icon: 'down', disabled: index === slides.length - 1, onclick: () => move(1) }),
          h('button', { class: 'icon-btn danger', type: 'button', 'aria-label': 'حذف', icon: 'trash', onclick: () => { slides.splice(index, 1); renderBanners(); } })));
    }));
  }

  $('addBannerBtn').addEventListener('click', () => {
    const scope = $('bannerScope').value || 'home';
    const slides = state.banners[scope] || (state.banners[scope] = []);
    if (slides.length >= 10) return toast('الحد 10 صور', 'error');
    // The picture is saved as soon as it is uploaded: nothing is lost if the
    // phone reloads the page or "حفظ البانر" is forgotten.
    pickImage(async (url) => {
      slides.push({ image: url, link: '' });
      renderBanners();
      await saveBanners();
    });
  });

  async function saveBanners() {
    if (state.uploading) return toast('الصورة مازال كتترفع… تسنى شوية.', 'error');
    const scope = $('bannerScope').value || 'home';
    const slides = state.banners[scope] || [];
    if (scope === 'home' && !slides.length
        && !confirm('ما كاين حتى صورة فـ«كل الأصناف».\nإلا حفظتي، البانر غادي يختفي من الأصناف اللي ما عندهومش صور ديالهم. نكملو؟')) return;
    try {
      const clean = {};
      Object.entries(state.banners).forEach(([key, list]) => { if (list.length || key === 'home') clean[key] = list; });
      const data = await api('/banners', { method: 'PUT', body: { banners: clean } });
      state.banners = data.banners;
      state.bannersWereSet = true;
      renderBanners();
      const count = (state.banners[scope] || []).length;
      toast(count ? `تحفظ البانر ✓ ${count} صورة باينة فالمتجر` : 'تحفظ: ما كاين حتى صورة فهاد البانر.', 'success');
    } catch (error) { toast(error.message, 'error'); }
  }
  $('saveBannersBtn').addEventListener('click', saveBanners);

  function renderCategoriesTab() {
    const container = $('categoryList');
    if (!container) return;
    if (!state.categories.length) {
      container.replaceChildren(h('p', { class: 'empty', text: 'ما كاين حتى تصنيف. ضغط «تصنيف جديد».' }));
      return;
    }
    container.replaceChildren(...state.categories.map((category, index) => {
      const count = productsIn(category.id).length;
      const move = (step) => {
        const next = clone(state.categories);
        const target = index + step;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]];
        saveCategories(next, 'تم تغيير الترتيب');
      };
      return h('article', { class: `category-row${category.hidden ? ' is-hidden' : ''}` },
        h('div', { class: 'category-head' },
          h('div', {},
            h('strong', { text: category.title }),
            h('div', { class: 'hint', text: `${count} منتج${category.hidden ? ' · مخفي من المنيو' : ''}` })
          ),
          h('a', { href: `${shopBase()}/c/${encodeURIComponent(category.id)}`, target: '_blank', rel: 'noopener', icon: 'external' }, 'عرض الصفحة')
        ),
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn secondary small', type: 'button', icon: 'box', onclick: () => openCategorySheet(category.id) }, 'اختار المنتجات'),
          h('button', { class: 'icon-btn', type: 'button', title: 'بدّل السمية', 'aria-label': 'بدّل السمية', icon: 'edit', onclick: () => {
            const title = (prompt('السمية الجديدة ديال التصنيف:', category.title) || '').trim();
            if (!title || title === category.title) return;
            const next = clone(state.categories);
            next[index].title = title;
            saveCategories(next, 'تبدلات السمية');
          } }),
          h('button', { class: 'icon-btn', type: 'button', title: category.hidden ? 'إظهار' : 'إخفاء', 'aria-label': category.hidden ? 'إظهار' : 'إخفاء', icon: category.hidden ? 'eyeOff' : 'eye', onclick: () => {
            const next = clone(state.categories);
            next[index].hidden = !next[index].hidden;
            saveCategories(next, next[index].hidden ? 'التصنيف مخفي من المنيو' : 'التصنيف ظاهر فالمنيو');
          } }),
          h('button', { class: 'icon-btn', type: 'button', title: 'لفوق', 'aria-label': 'لفوق', icon: 'up', disabled: index === 0, onclick: () => move(-1) }),
          h('button', { class: 'icon-btn', type: 'button', title: 'لتحت', 'aria-label': 'لتحت', icon: 'down', disabled: index === state.categories.length - 1, onclick: () => move(1) }),
          h('button', { class: 'icon-btn danger', type: 'button', title: 'حذف', 'aria-label': 'حذف', icon: 'trash', onclick: () => {
            if (!confirm(`نحيدو التصنيف «${category.title}»؟\nالمنتجات ما غاديش يتمسحو، غير كيخرجو من هاد التصنيف.`)) return;
            saveCategories(state.categories.filter((c) => c.id !== category.id), 'تحيد التصنيف');
          } })
        )
      );
    }));
  }

  $('addCategoryBtn').addEventListener('click', async () => {
    const title = (prompt('سمية التصنيف الجديد (مثال: المحفظات):') || '').trim();
    if (!title) return;
    const next = [...clone(state.categories), { id: '', title, hidden: false }];
    if (await saveCategories(next, 'تصاوب التصنيف ✓ دابا اختار المنتجات ديالو')) {
      const created = state.categories.find((c) => c.title === title);
      if (created) openCategorySheet(created.id);
    }
  });

  let sheetState = null;
  function openCategorySheet(categoryId) {
    const category = state.categories.find((c) => c.id === categoryId);
    if (!category) return;
    sheetState = { categoryId, picked: new Set(productsIn(categoryId).map(({ product }) => product.id)) };
    $('catSheetTitle').textContent = `منتجات: ${category.title}`;
    $('catSheetSearch').value = '';
    renderCategorySheet();
    $('catSheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function renderCategorySheet() {
    const query = $('catSheetSearch').value.trim().toLowerCase();
    const rows = allProducts().filter(({ product }) => !query || product.title.toLowerCase().includes(query));
    $('catSheetCount').textContent = `${sheetState.picked.size} منتج مختار`;
    $('catSheetList').replaceChildren(...rows.map(({ product }) => h('label', { class: 'pick-row' },
      h('input', { type: 'checkbox', checked: sheetState.picked.has(product.id), onchange: (e) => {
        if (e.target.checked) sheetState.picked.add(product.id); else sheetState.picked.delete(product.id);
        $('catSheetCount').textContent = `${sheetState.picked.size} منتج مختار`;
      } }),
      h('img', { src: product.image || PLACEHOLDER, alt: '', loading: 'lazy', onerror: (e) => { e.target.src = PLACEHOLDER; } }),
      h('div', {}, h('strong', { text: product.title }), h('small', { text: `${money(product.price)}${product.hidden ? ' · مخفي' : ''}` }))
    )));
  }

  function closeCategorySheet() {
    sheetState = null;
    $('catSheet').hidden = true;
    document.body.style.overflow = '';
  }

  $('catSheetSearch').addEventListener('input', renderCategorySheet);
  $('catSheetClose').addEventListener('click', closeCategorySheet);
  $('catSheetSave').addEventListener('click', async () => {
    const { categoryId, picked } = sheetState;
    const lists = clone(state.lists);
    Object.values(lists).forEach((items) => items.forEach((product) => {
      const current = new Set(product.categories || []);
      if (picked.has(product.id)) current.add(categoryId); else current.delete(categoryId);
      product.categories = [...current];
    }));
    $('catSheetSave').disabled = true;
    const saved = await saveLists(lists, 'تسجلو المنتجات ديال التصنيف ✓');
    $('catSheetSave').disabled = false;
    if (saved) closeCategorySheet();
  });

  // -------------------------------------------------------------- statistics
  document.querySelectorAll('.chip.period').forEach((chip) => chip.addEventListener('click', () => {
    document.querySelectorAll('.chip.period').forEach((c) => c.classList.toggle('active', c === chip));
    state.statsDays = Number(chip.dataset.days);
    loadStats();
  }));
  $('statsProduct').addEventListener('change', (e) => {
    state.statsProduct = e.target.value;
    try { localStorage.setItem('amani-stats-product', state.statsProduct); } catch (_) { /* ignore */ }
    loadStats();
  });

  // the product list of the picker: products with visits first (most visited first), then the others
  function fillStatsProducts(rows) {
    const select = $('statsProduct');
    const seen = rows.filter((r) => r.views || r.orders).sort((a, b) => (b.unique || 0) - (a.unique || 0));
    const rest = rows.filter((r) => !(r.views || r.orders));
    select.replaceChildren(h('option', { value: '', text: 'كاع المنتوجات' }),
      ...seen.map((r) => h('option', { value: r.slug, text: `${r.product} (${r.unique || 0})` })),
      ...rest.map((r) => h('option', { value: r.slug, text: r.product })));
    if (state.statsProduct && !rows.some((r) => r.slug === state.statsProduct)) state.statsProduct = '';
    select.value = state.statsProduct;
  }

  const pct = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : '—');
  const hourLabel = (hour) => `${String(hour).padStart(2, '0')}:00`;

  function table(headers, rows) {
    return h('div', { class: 'table-wrap' }, h('table', { class: headers.length > 4 ? 'wide' : '' },
      h('thead', {}, h('tr', {}, ...headers.map((title) => h('th', { text: title })))),
      h('tbody', {}, ...rows.map((cells) => h('tr', {}, ...cells.map((cell) => h('td', { text: String(cell) })))))
    ));
  }

  function card(iconName, title, ...children) {
    return h('section', { class: 'stats-card' }, h('h3', {}, icon(iconName), title), ...children);
  }

  // 🗑 the whole site from zero: statistics AND orders
  $('resetStatsBtn').addEventListener('click', async () => {
    const typed = prompt('⚠️ صفّر الموقع كامل؟\nكيتمسحو كاع الإحصائيات (الزيارات، المشاهدات، الكليكات، الفيديوهات) وكاع الطلبات، وما كيرجعوش.\nالمنتوجات والستوك ما كيتقاسوش.\n\nباش تأكد، كتب: صفر');
    if (typed === null) return;
    if (typed.trim() !== 'صفر') { toast('ما تصفر والو: خاصك تكتب «صفر»', 'error'); return; }
    try {
      const data = await api('/stats/reset', { method: 'POST', body: {} });
      toast(`تصفر الموقع ✓ (${data.removed} حركة، ${data.orders} طلب)`, 'success');
      loadStats();
    } catch (error) { toast(error.message, 'error'); }
  });

  async function loadStats() {
    const body = $('statsBody');
    body.replaceChildren(h('div', { class: 'spinner' }));
    try {
      const data = await api(`/stats?days=${state.statsDays}${state.statsProduct ? `&product=${encodeURIComponent(state.statsProduct)}` : ''}`);
      fillStatsProducts(data.products || []);
      if (state.statsProduct) data.products = (data.products || []).filter((r) => r.slug === state.statsProduct);
      const o = data.overview;
      const f = o.funnel;
      const parts = [];
      if (!data.telegram) parts.push(h('div', { class: 'alert' }, icon('telegram'), 'Telegram ما زال ما مربوطش: التقارير الأوتوماتيكية ما غاديش توصلك حتى تشغّل set_telegram.py.'));
      parts.push(h('div', { class: 'stats-grid' },
        ...[['زوار', f.visitors], ['فتحو منتوج', f.viewers], ['زادو للسلة', f.cart], ['طلبات', f.valid_orders],
          ['المداخيل', money(o.revenue)], ['متوسط الطلب', money(o.average_order)], ['نسبة التحويل', f.conversion], ['نسبة الإلغاء (30 يوم)', o.cancel_rate_30d]]
          .map(([label, value]) => h('div', { class: 'stat' }, h('b', { dir: 'ltr', text: value }), h('span', { text: label })))
      ));
      parts.push(card('funnel', 'القمع: فين كيتوقف الزبون',
        ...[['زاروا الموقع', f.visitors], ['فتحو منتوج', f.viewers], ['زادو للسلة', f.cart], ['ضغطو فخانة من الفورم', f.checkout], ['أكدو الطلب', f.valid_orders]]
          .map(([label, value]) => {
            const bar = h('span');
            bar.style.width = f.visitors ? `${Math.max(2, (100 * value) / f.visitors)}%` : '0%';
            return h('div', { class: 'funnel-row' }, h('span', { text: label }), h('div', { class: 'funnel-bar' }, bar), h('b', { text: `${value} · ${pct(value, f.visitors)}` }));
          }),
        f.checkout > f.valid_orders ? h('p', { class: 'hint', text: `${f.checkout - f.valid_orders} ضغطو فخانة ديال الفورم (الاسم، الهاتف…) وما كملوش الطلب.` }) : null
      ));
      const products = data.products.filter((r) => r.views || r.orders || r.interest)
        .sort((a, b) => (b.interest || 0) - (a.interest || 0)).slice(0, 20);
      const secs = (n) => (n >= 60 ? `${Math.floor(n / 60)}د ${n % 60}ث` : `${n || 0}ث`);
      parts.push(card('tag', 'المنتجات (مرتبين بالاهتمام)', products.length
        ? table(['المنتوج', 'نقاط', 'أشخاص', 'الوقت', 'الفيديو', 'رجعو', 'للسلة', 'طلبات', 'مداخيل'],
          products.map((r) => [r.product, r.interest || 0, r.unique, secs(r.avg_seconds), r.video_play ? `${r.video_half || 0}/${r.video_play}` : '—',
            r.returning, r.cart, r.orders, money(r.revenue)]))
        : h('p', { class: 'hint', text: 'ما كاين حتى مشاهدة فهاد المدة.' })));
      if (o.sources.length) parts.push(card('megaphone', 'منين جاو الزوار', table(['المصدر', 'زوار', 'طلبات'], o.sources.map((x) => [x.label, x.visitors, x.orders]))));
      if (o.campaigns.length) parts.push(card('target', 'الإعلانات (utm_campaign)', table(['الحملة', 'زوار', 'طلبات'], o.campaigns.map((x) => [x.campaign, x.visitors, x.orders]))));
      const pills = (items, render) => h('div', { class: 'kv' }, ...items.map((x) => h('span', { text: render(x) })));
      if (o.devices.length) parts.push(card('device', 'الأجهزة', pills(o.devices, (x) => `${x.label.replace(/^\S+\s/, '')}: ${x.visitors}`)));
      const lang = o.language;
      if (lang && lang.shown) {
        const LANG_NAMES = { ar: 'العربية', fr: 'Français', en: 'English' };
        parts.push(card('chat', 'اختيار اللغة (أول زيارة)',
          table(['', 'عدد الزوار'], [
            ['شافو شباك اللغة', lang.shown],
            ['✅ اختارو لغة وكملو', lang.chosen],
            ['🚪 خرجو بلا ما يختارو', `${lang.left} (${lang.left_pct})`]
          ]),
          Object.keys(lang.by_language || {}).length
            ? pills(Object.entries(lang.by_language).sort((a, b) => b[1] - a[1]), ([k, n]) => `${LANG_NAMES[k] || k}: ${n}`) : null));
      }
      const why = o.survey;
      if (why && why.shown) {
        parts.push(card('alert', 'علاش ما شراوش؟ (السؤال ملي كيخرجو)',
          table(['', 'عدد الزوار'], [
            ['شافو السؤال', why.shown],
            ['✅ ختارو جواب', `${why.answered} (${why.answered_pct})`],
            ['✕ سدو بلا جواب', why.closed],
            ['😶 ما ضغطو على والو', why.ignored]
          ]),
          why.answers.length ? table(['الجواب', 'عدد'], why.answers.map((x) => [x.label, x.count])) : null,
          why.prices.length ? h('div', {}, h('p', { class: 'hint', text: '💰 اللي قالو الثمن غالي، شحال غادي يخلصو:' }),
            pills(why.prices, (x) => `${x.label}: ${x.count}`)) : null,
          why.products.length > 1 ? table(['المنتوج', 'شافو', 'جاوبو', 'أكثر سبب'], why.products.map((x) => [x.product, x.shown, x.answered, x.top])) : null,
          why.texts.length ? h('div', { class: 'why-texts' }, h('p', { class: 'hint', text: '✍️ اللي كتبو بيديهم:' }),
            ...why.texts.map((x) => h('p', { text: `«${x.text}» — ${x.product}` }))) : null));
      }
      const ask = o.assistant;
      if (ask && (ask.questions || ask.last_error)) {
        const when = (ts) => { try { return new Date(ts * 1000).toLocaleString('fr-MA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };
        parts.push(card('chat', `💬 شنو كيسولو الزبناء (المساعد) · ${ask.questions} سؤال`,
          table(['', 'العدد'], [
            ['سؤالات', ask.questions],
            ['زوار سولو', ask.visitors],
            ['✅ طلبو من بعد ما سولو', ask.ordered],
            ...(ask.failed ? [['⚠️ ما قدرش يجاوب (مشكل فـ Gemini)', ask.failed]] : [])
          ]),
          ask.model ? h('p', { class: 'hint', text: `🤖 الموديل: ${ask.model}` }) : null,
          ask.last_error ? h('div', { class: 'alert' }, icon('alert'), `آخر خطأ من Gemini: ${ask.last_error}`) : null,
          ask.topics.length ? h('div', {}, h('p', { class: 'hint', text: 'على شنو كيسولو:' }),
            pills(ask.topics, (x) => `${x.label}: ${x.count}`)) : null,
          h('p', { class: 'hint', text: '🗨️ آخر الأسئلة والأجوبة:' }),
          h('div', { class: 'journeys' }, ...ask.recent.map((x) => h('div', { class: 'journey' },
            h('div', { class: 'journey-head' }, h('b', { text: x.question }), h('small', { text: `${when(x.when)} · ${x.topic}${state.statsProduct ? '' : ` · ${x.product}`}` })),
            h('p', { class: 'ask-answer', text: `🤖 ${x.answer}` }))))));
      }
      const jr = o.journey;
      if (jr && jr.visits) {
        const bar = (pctText) => h('span', { style: `width:${parseFloat(pctText) || 0}%` });
        const secs = (n) => (n === null || n === undefined ? '—' : (n >= 60 ? `${Math.floor(n / 60)}د ${n % 60}ث` : `${n}ث`));
        const clock = (iso) => { try { return new Date(iso).toLocaleString('fr-MA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return iso; } };
        const products = jr.products || [];
        // one product at a time: the newest ad first (remembered on this device)
        let pick = '';
        try { pick = localStorage.getItem('amani-journey-product') || ''; } catch (_) { /* ignore */ }
        if (pick !== '*' && !products.some((x) => x.slug === pick)) pick = products.length ? products[0].slug : '*';
        if (state.statsProduct) pick = '*'; // already one product (chosen at the top)
        const body = h('div');
        const draw = () => {
          const j = pick === '*' ? jr : (products.find((x) => x.slug === pick) || jr);
          const wa = j.whatsapp || {};
          body.replaceChildren(
            wa.clicks ? h('div', { class: 'wa-stats' },
              h('p', { class: 'hint', text: '📱 الطلب عبر واتساب:' }),
              table(['', 'زيارات'], [
                ['ضغطو على زر واتساب تحت الفورم', wa.wa_form],
                ['ضغطو على أيقونة واتساب الثابتة', wa.wa_float],
                ['✅ أكدو وخرجو للواتساب', `${wa.wa_confirm} (${wa.confirm_pct})`],
                ['↩️ رجعو للصفحة (ما خرجوش)', wa.wa_cancel]
              ])) : null,
            h('p', { class: 'hint', text: `${j.visits} زيارة · شحال من زيارة وصلات لكل خطوة فالطريق ديال الطلب:` }),
            ...j.path.map((x) => h('div', { class: 'funnel-row' }, h('span', { text: x.label }), h('div', { class: 'funnel-bar' }, bar(x.pct)), h('b', { text: `${x.visits} · ${x.pct}` }))),
            j.stops.length ? h('div', {}, h('p', { class: 'hint', text: '🛑 فين وقفو اللي ما طلبوش (آخر خطوة وصلو ليها):' }),
              table(['آخر خطوة', 'زيارات', '٪'], j.stops.map((x) => [x.label, x.visits, x.pct]))) : null,
            h('p', { class: 'hint', text: '📋 كاع الخطوات (والوقت المتوسط من فتح الصفحة):' }),
            table(['الخطوة', 'زيارات', '٪', 'من بعد'], j.steps.map((x) => [x.label, x.visits, x.pct, secs(x.seconds)])),
            h('p', { class: 'hint', text: '👣 آخر الزيارات، وحدة بوحدة:' }),
            h('div', { class: 'journeys' }, ...j.recent.map((v) => h('div', { class: `journey${v.ordered ? ' ordered' : ''}` },
              h('div', { class: 'journey-head' },
                h('b', { text: v.ordered ? '✅ طلب' : '❌ ما طلبش' }),
                h('small', { text: `${clock(v.when)} · ${v.source} · ${v.device}${pick === '*' ? ` · ${v.product}` : ''}` })),
              h('div', { class: 'journey-steps' }, ...v.path.map((st) => h('span', { text: `${st.label} ${secs(st.s)}` }))),
              v.video ? h('button', { type: 'button', class: 'video-btn', icon: 'video', onclick: () => openVideo(v) },
                'شوف الفيديو', h('small', { text: mmss(v.video.seconds * 1000) })) : null))));
        };
        const select = h('select', { class: 'journey-pick', 'aria-label': 'المنتوج',
          onchange: (e) => { pick = e.target.value; try { localStorage.setItem('amani-journey-product', pick); } catch (_) { /* ignore */ } draw(); } },
          ...products.map((x) => h('option', { value: x.slug, text: `${x.title} (${x.visits})` })),
          products.length > 1 ? h('option', { value: '*', text: `كاع المنتوجات (${jr.visits})` }) : null);
        select.value = pick;
        draw();
        parts.push(card('funnel', '🧭 رحلة الزبون خطوة بخطوة (صفحة الإعلان)',
          state.statsProduct ? null : h('label', { class: 'journey-pick-row' }, h('span', { text: 'المنتوج:' }), select), body));
      }
      if (o.cities.length) parts.push(card('city', 'المدن (من الطلبات)', pills(o.cities, (x) => `${x.city}: ${x.orders}`)));
      if (o.variants.length) parts.push(card('ruler', 'الأحجام والخيارات المطلوبة', pills(o.variants, (x) => `${x.option}: ×${x.quantity}`)));
      if (o.statuses_30d.length) parts.push(card('box', 'حالة الطلبات (آخر 30 يوم)', pills(o.statuses_30d, (x) => `${x.label}: ${x.orders}`),
        h('p', { class: 'hint', text: `زبناء عاودو الشرا فهاد المدة: ${o.repeat_customers}` })));
      if (o.suspicious.length) parts.push(card('alert', 'طلبات مشكوك فيها (نفس الرقم بزاف)', pills(o.suspicious, (x) => `${x.phone}: ${x.orders} طلبات`)));
      if (o.searches.length) parts.push(card('search', 'البحث', pills(o.searches, (x) => `${x.query} (${x.count})`),
        o.empty_searches.length ? h('p', { class: 'hint', text: `ما لقاوش: ${o.empty_searches.map((x) => x.query).join(' · ')}` }) : null));
      if (o.visit_hours.length || o.order_hours.length) parts.push(card('clock', 'أحسن الساعات',
        h('p', { class: 'hint', text: `زيارات: ${o.visit_hours.map((x) => hourLabel(x.hour)).join(' · ') || '—'}` }),
        h('p', { class: 'hint', text: `طلبات: ${o.order_hours.map((x) => hourLabel(x.hour)).join(' · ') || '—'}` })));
      body.replaceChildren(...parts);
    } catch (error) {
      body.replaceChildren(h('p', { class: 'empty', text: error.message }));
    }
  }

  // ------------------------------------------------------------ 🎥 visit videos
  // Each visit of the ad page, recorded in the buyer's phone (rrweb, /assets/rrweb): the page exactly
  // as it was on the screen, every scroll, every tap (red) and swipe (blue line), every letter typed.
  // Played here like a video. The recorded page runs in a sandbox (no scripts can run in it).
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const SWIPE = 'rgba(30, 136, 229, .9)'; // the blue line of a swipe (the red of a tap is in app.css)
  let replayLib = null;
  function loadReplayer() {
    if (window.rrwebReplay) return Promise.resolve(window.rrwebReplay);
    if (!replayLib) {
      replayLib = new Promise((resolve, reject) => {
        const script = h('script', { src: '/assets/rrweb/replay.min.js?v=2.2.2' });
        script.addEventListener('load', () => (window.rrwebReplay ? resolve(window.rrwebReplay) : reject(new Error('تعذر تشغيل الفيديو.'))));
        script.addEventListener('error', () => { replayLib = null; script.remove(); reject(new Error('تعذر تحميل مشغل الفيديو. عاود من بعد.')); });
        document.head.append(script);
      });
    }
    return replayLib;
  }

  // the page's own photos and fonts are loaded from here (this address serves them too)
  function localUrls(pages) {
    let origin = '';
    for (const events of pages) {
      const meta = events.find((e) => e && e.type === 4 && e.data && typeof e.data.href === 'string');
      if (meta) { try { origin = new URL(meta.data.href).origin; } catch (_) { origin = ''; } break; }
    }
    if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin) || origin === location.origin) return pages;
    return JSON.parse(JSON.stringify(pages).split(`${origin}/`).join('/'));
  }

  // the openings of the page one after the other, each from the moment it was recorded whole
  function timeline(pages) {
    const openings = [];
    for (const events of pages) {
      events.sort((a, b) => a.timestamp - b.timestamp);
      const full = events.findIndex((e) => e.type === 2);
      if (full < 0) continue;
      let start = full;
      for (let i = full - 1; i >= 0; i--) { if (events[i].type === 4) { start = i; break; } }
      if (events.length - start >= 2) openings.push(events.slice(start));
    }
    openings.sort((a, b) => a[0].timestamp - b[0].timestamp);
    const all = [];
    for (const events of openings) {
      // two tabs open at the same time: the second one plays after the first
      const last = all.length ? all[all.length - 1].timestamp : 0;
      const shift = all.length && events[0].timestamp <= last ? last + 500 - events[0].timestamp : 0;
      for (const e of events) { e.timestamp += shift; all.push(e); }
    }
    return { events: all, pages: openings.length };
  }

  async function openVideo(v) {
    let replayer = null;
    let ticker = 0;
    let playing = false;
    let total = 0;
    let size = null; // the phone's screen, as recorded
    let stage = null;
    const holder = h('div', { class: 'replay', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'فيديو الزيارة' });
    const panel = h('div', { class: 'replay-panel video' });
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    const onResize = () => fit();
    const close = () => {
      clearInterval(ticker);
      try { if (replayer) replayer.destroy(); } catch (_) { /* already gone */ }
      replayer = null;
      holder.remove();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
    const head = h('div', { class: 'replay-head' },
      h('div', { class: 'grow' }, h('h2', { text: '🎥 الزيارة كيف ما كانت' }),
        h('small', { text: [v.ordered ? '✅ طلب' : '❌ ما طلبش', v.source, v.device, v.product].filter(Boolean).join(' · ') })),
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'سد', icon: 'close', onclick: () => close() }));
    holder.addEventListener('click', (event) => { if (event.target === holder) close(); });
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    panel.append(head, h('div', { class: 'spinner' }));
    holder.append(panel);
    document.body.append(holder);

    let video;
    try {
      const [data, lib] = await Promise.all([
        api(`/replay?session=${encodeURIComponent(v.session)}&product=${encodeURIComponent(v.slug)}`),
        loadReplayer()
      ]);
      video = timeline(localUrls(data.pages || []));
      if (video.events.length < 2) throw new Error('ما كاين حتى فيديو لهاد الزيارة.');
      if (!holder.isConnected) return; // closed while loading
      stage = h('div', { class: 'replay-stage' });
      panel.replaceChildren(head, stage);
      replayer = new lib.Replayer(video.events, {
        root: stage,
        skipInactive: true,
        showWarning: false,
        // the page moves only as the recording says (the phone's own scroll corrections are in it):
        // no extra correction here when a part of the page finishes loading in the player
        insertStyleRules: ['* { overflow-anchor: none !important; }'],
        mouseTail: { duration: 900, lineCap: 'round', lineWidth: 6, strokeStyle: SWIPE }
      });
      total = replayer.getMetaData().totalTime;
      const meta = video.events.find((e) => e.type === 4);
      size = meta ? { width: meta.data.width, height: meta.data.height } : null;
      replayer.on('resize', (dimension) => { size = dimension; fit(); });
    } catch (error) {
      if (holder.isConnected) panel.replaceChildren(head, h('p', { class: 'empty', text: error.message || 'تعذر تشغيل الفيديو.' }));
      return;
    }

    function fit() {
      if (!replayer || !size || !size.width || !size.height) return;
      panel.classList.toggle('wide', size.width > size.height); // a computer's screen: a wider window
      const room = Math.min(panel.clientWidth - 30, panel.classList.contains('wide') ? 1060 : 520);
      const tall = Math.max(220, window.innerHeight - 250);
      const scale = Math.min(room / size.width, tall / size.height, 1);
      stage.style.width = `${Math.round(size.width * scale)}px`;
      stage.style.height = `${Math.round(size.height * scale)}px`;
      replayer.wrapper.style.transform = `scale(${scale})`;
    }

    const playBtn = h('button', { type: 'button', class: 'btn primary small' });
    const timeText = h('span');
    const slider = h('input', { type: 'range', min: '0', max: String(Math.max(1, total)), step: '100', value: '0', 'aria-label': 'الوقت' });
    const skipping = h('div', { class: 'replay-skipping', hidden: true, text: '⏩ كيدوز الوقت اللي ما دار فيه والو…' });
    let speed = 1;
    const speeds = h('div', { class: 'replay-speed' }, ...[1, 2, 4, 8].map((n) => h('button', {
      type: 'button', class: n === 1 ? 'on' : '', text: `${n}×`,
      onclick: (event) => {
        speed = n;
        replayer.setConfig({ speed });
        speeds.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === event.currentTarget));
      }
    })));
    const skip = h('input', { type: 'checkbox', checked: true, onchange: () => replayer.setConfig({ skipInactive: skip.checked }) });
    let dragging = false;
    const now = () => Math.min(Math.max(0, replayer.getCurrentTime()), total);
    function draw() {
      if (!replayer) return;
      const at = dragging ? Number(slider.value) : now();
      if (!dragging) slider.value = String(at);
      timeText.textContent = `${mmss(at)} / ${mmss(total)}`;
      const ended = !playing && at >= total - 50;
      playBtn.replaceChildren(icon(playing ? 'pause' : 'play'), playing ? 'وقف' : (ended ? 'عاود من الأول' : 'تشغيل'));
    }
    function play(from) {
      playing = true;
      replayer.play(from);
      replayer.setConfig({ speed });
      draw();
    }
    playBtn.addEventListener('click', () => {
      if (playing) { playing = false; replayer.pause(); skipping.hidden = true; draw(); return; }
      play(now() >= total - 50 ? 0 : now()); // at the end: again from the start
    });
    slider.addEventListener('input', () => { dragging = true; draw(); });
    slider.addEventListener('change', () => {
      dragging = false;
      const at = Number(slider.value);
      if (playing) play(at); else { replayer.pause(at); draw(); }
    });
    replayer.on('finish', () => { playing = false; skipping.hidden = true; draw(); });
    replayer.on('skip-start', () => { skipping.hidden = false; });
    replayer.on('skip-end', () => { skipping.hidden = true; });

    // a phone (a finger) or a computer (a mouse)
    const finger = video.events.some((e) => e.type === 3 && e.data && (e.data.source === 6
      || (e.data.source === 2 && ((e.data.type >= 7 && e.data.type <= 10) || e.data.pointerType === 2))));
    panel.append(skipping,
      h('div', { class: 'replay-controls' }, playBtn, speeds,
        h('label', { class: 'replay-skip' }, skip, 'دوز الوقت اللي ما دار فيه والو')),
      h('div', { class: 'replay-bar' }, slider, timeText),
      h('div', { class: 'replay-legend' },
        h('span', {}, h('i', { class: 'tap' }), finger ? 'ضغطة' : 'كليك'),
        h('span', {}, h('i', { class: 'swipe' }), finger ? 'سحب (الصبع كيتحرك)' : 'حركة الماوس'),
        video.pages > 1 ? h('span', { text: `🔄 حل الصفحة ${video.pages} مرات` }) : null));
    fit();
    ticker = setInterval(draw, 200);
    play(0); // it starts by itself, like a video
  }

  $('downloadCsvBtn').addEventListener('click', async () => {
    try {
      const response = await fetch(`${API}/stats.csv?days=${state.statsDays}`, { headers: { 'X-Amani-CMS': '1' }, credentials: 'same-origin' });
      if (!response.ok) throw new Error('تعذر تحميل الملف.');
      const url = URL.createObjectURL(await response.blob());
      const link = h('a', { href: url, download: `amani-${state.statsDays}d-${new Date().toISOString().slice(0, 10)}.csv` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error) {
      toast(error.message, 'error');
    }
  });

  [['sendReport6hBtn', '6h'], ['sendReportDailyBtn', 'daily']].forEach(([id, kind]) => {
    $(id).addEventListener('click', async () => {
      $(id).disabled = true;
      try {
        await api('/report/send', { method: 'POST', body: { kind } });
        toast('تصيفط التقرير لـ Telegram ✓', 'success');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        $(id).disabled = false;
      }
    });
  });

  boot();
})();
