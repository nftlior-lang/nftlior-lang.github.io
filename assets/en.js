/* Deal Hunter – English search page (/en/). Same search server as the Hebrew site, with lang=en and the visitor's
   country, so prices and shipping are for that country. Config from the <script> tag: data-api, data-bot. */
(function () {
  var me = document.currentScript || document.querySelector('script[data-api]');
  var API = (me && me.getAttribute('data-api') || '').replace(/\/+$/, '');
  var BOT = 'https://t.me/' + ((me && me.getAttribute('data-bot')) || 'tzayad_dilim_bot');
  var form = document.getElementById('en-form'), input = document.getElementById('en-q');
  var sel = document.getElementById('en-country'), out = document.getElementById('en-out');
  if (!form || !input || !sel || !out) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }
  function money(sym, v) { return sym + Number(v).toFixed(2); }

  // Country: remembered choice, else a guess from the browser language / time zone. Unsupported countries see US prices.
  var KNOWN = ['US', 'GB', 'CA', 'AU', 'DE', 'IL'];
  function guess() {
    try { var saved = localStorage.getItem('tz_country'); if (KNOWN.indexOf(saved) >= 0) return saved; } catch (e) {}
    var l = (navigator.language || '').toUpperCase(), tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    if (/^HE|^IW/.test(l) || tz === 'Asia/Jerusalem') return 'IL';
    if (/-GB$/.test(l) || tz === 'Europe/London') return 'GB';
    if (/-CA$/.test(l) || /^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax)/.test(tz)) return 'CA';
    if (/-AU$/.test(l) || /^Australia\//.test(tz)) return 'AU';
    if (/^DE|-DE$|-AT$/.test(l) || tz === 'Europe/Berlin' || tz === 'Europe/Vienna') return 'DE';
    return 'US';
  }
  sel.value = guess();
  sel.addEventListener('change', function () { try { localStorage.setItem('tz_country', sel.value); } catch (e) {} });

  // Traffic source (?utm_source / ?src), kept for this tab only - for the cookieless click count.
  var SRC = '';
  try {
    var qs = new URLSearchParams(location.search);
    SRC = qs.get('utm_source') || qs.get('src') || sessionStorage.getItem('tz_src') || '';
    if (SRC) sessionStorage.setItem('tz_src', SRC);
  } catch (e) {}

  function card(it) {
    var sym = it.symbol || '$';
    var ship = it.ship == null ? 'Shipping shown at checkout' : (it.ship === 0 ? 'Free shipping' : 'Shipping ' + money(sym, it.ship));
    var total = it.ship > 0 ? '<p class="m">Total with shipping: <b>' + money(sym, it.price + it.ship) + '</b></p>' : '';
    var coupon = it.coupon ? '<p class="m">🎟 Coupon <code>' + esc(it.coupon) + '</code>' +
      (it.coupon_price != null ? ': <b>' + money(sym, it.coupon_price) + '</b>' : '') + '</p>' : '';
    var warn = (it.warnings || []).map(function (w) { return '<p class="w">' + esc(w) + '</p>'; }).join('');
    return '<li class="r">' + (it.image ? '<img src="' + esc(it.image) + '" alt="" loading="lazy" width="96" height="96">' : '') +
      '<div><p class="n">' + esc(it.name) + '</p>' +
      '<p class="p"><b>' + money(sym, it.price) + '</b>' + (it.old ? ' <s>' + money(sym, it.old) + '</s> <span class="off">-' + it.off + '%</span>' : '') + '</p>' +
      '<p class="m">⭐ ' + esc(it.rating) + ' · ' + Number(it.orders || 0).toLocaleString('en-US') + ' orders · ' + ship + '</p>' +
      total + coupon + warn +
      '<p><a class="buy" href="' + esc(it.link) + '" target="_blank" rel="sponsored nofollow noopener">View on AliExpress</a></p></div></li>';
  }

  function show(r) {
    var h = '';
    if (r.note) h += '<p class="note">' + esc(r.note) + '</p>';
    if (r.original) h += '<p class="lbl">The product you sent:</p><ul class="res">' + card(r.original) + '</ul>';
    if (r.items && r.items.length) {
      h += (r.original ? '<p class="lbl">Cheaper from other sellers:</p>' : '') +
        '<ul class="res">' + r.items.map(card).join('') + '</ul>' +
        '<p class="small">Price is for the cheapest model, colour or size – pick yours on the product page and check the ' +
        'final price at checkout. 🎟 Look for coupons on the product page too. Taxes or import duties may apply in your ' +
        'country. <b>Ad:</b> these are AliExpress affiliate links – we may earn a commission, your price stays the same. ' +
        'We are not the seller: buying, shipping and returns are between you, AliExpress and the seller.</p>';
    }
    if (r.kind === 'none') h += '<p class="small">💡 Nothing passed all our checks right now (4.5+ rating, enough orders). ' +
      'Try a more specific product name, or ask our <a href="' + BOT + '?start=site_en" target="_blank" rel="noopener">free Telegram bot</a> ' +
      'to alert you when a good deal shows up.</p>';
    if (typeof r.left === 'number') h += '<p class="small">' + r.left + ' searches left today on the site · ' +
      '<a href="' + BOT + '?start=site_en" target="_blank" rel="noopener">no limit in the Telegram bot</a></p>';
    out.innerHTML = h;
  }

  function search(q) {
    q = (q || '').trim();
    if (!q) return;
    if (!API) { location.href = BOT + '?start=site_en'; return; }
    out.innerHTML = '<p class="load">🔎 Scanning AliExpress and checking price and shipping to your country… up to 20 seconds</p>';
    fetch(API + '/api/web/search', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({q: q, lang: 'en', country: sel.value})})
      .then(function (res) { return res.json().then(function (j) { return {ok: res.ok, j: j}; }); })
      .then(function (x) {
        if (x.ok) return show(x.j);
        var d = x.j && x.j.detail; var msg = (d && d.message) || 'Search failed – try again in a minute.';
        out.innerHTML = '<p class="note">' + esc(msg) + '</p><p><a class="buy" href="' + BOT + '?start=site_en" target="_blank" rel="noopener">Search in the Telegram bot →</a></p>';
      })
      .catch(function () { out.innerHTML = '<p class="note">Can\'t reach the search server right now.</p>'; });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); search(input.value); });
  document.querySelectorAll('[data-q]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); input.value = a.getAttribute('data-q'); search(input.value); });
  });
  try { var q0 = new URLSearchParams(location.search).get('q'); if (q0) { input.value = q0; search(q0); } } catch (e) {}

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[rel~="sponsored"]');
    if (!a || !API || !navigator.sendBeacon) return;
    try {
      navigator.sendBeacon(API + '/api/web/click', new Blob([JSON.stringify({page: location.pathname, src: SRC, kind: 'search'})],
        {type: 'text/plain'}));
    } catch (e2) {}
  }, true);
})();
