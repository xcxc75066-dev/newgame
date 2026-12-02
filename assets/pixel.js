/* Meta (Facebook) Pixel for the shop and the ad page.
 * - Sends only the events we name: PageView, ViewContent, AddToCart, InitiateCheckout, Purchase, Contact.
 *   Automatic button/page scanning is switched off (autoConfig false).
 * - The owner's devices (the 20-character key in "amani-me", or a link with ?me=) send nothing,
 *   so test orders never teach Facebook the wrong buyer.
 * - Values are sent in USD (Meta does not list MAD for conversion values): dirhams / MAD_PER_USD.
 * The pixel ID is public by design (it is visible in every page that uses it).
 */
(function () {
  'use strict';
  var PIXEL_ID = '2857230854714922';
  var MAD_PER_USD = 9.2;
  var sent = {};

  function owner() {
    try {
      if (/[?&]me=/.test(window.location.search)) return true;
      return /^[A-Za-z0-9]{20}$/.test(window.localStorage.getItem('amani-me') || '');
    } catch (e) { return false; }
  }

  window.amaniPixel = function () {};
  if (owner()) return;

  /* Meta's standard loader */
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
    t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('set', 'autoConfig', false, PIXEL_ID);
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');

  /* amaniPixel('Purchase', { id, name, mad, qty }, 'once-key') */
  window.amaniPixel = function (event, data, once) {
    if (owner()) return;
    if (once) { if (sent[once]) return; sent[once] = 1; }
    var params = {};
    data = data || {};
    if (data.id) { params.content_ids = [String(data.id)]; params.content_type = 'product'; }
    if (data.name) params.content_name = String(data.name).slice(0, 100);
    var mad = Number(data.mad);
    if (mad > 0) { params.value = Math.round(mad / MAD_PER_USD * 100) / 100; params.currency = 'USD'; }
    if (Number(data.qty) > 0) params.num_items = Number(data.qty);
    try { window.fbq('track', event, params); } catch (e) { /* never break the page */ }
  };
})();
