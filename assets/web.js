/* צייד הדילים – search panel + shopping list on the site.
   Config comes from the <script> tag: data-api (search server, may be empty), data-bot (bot username),
   data-vat (VAT-exempt limit in ILS). The list lives in this browser only (localStorage). */
(function () {
  var me = document.currentScript || document.querySelector('script[data-bot]');
  var API = (me && me.getAttribute('data-api') || '').replace(/\/+$/, '');
  var BOT = 'https://t.me/' + ((me && me.getAttribute('data-bot')) || 'tzayad_dilim_bot');
  var VAT = parseFloat(me && me.getAttribute('data-vat')) || 0;
  var KEY = 'tz_cart_v1', MAX = 30;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function ils(n) { return '₪' + Math.round(n).toLocaleString('he-IL'); }
  function load() { try { var v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
                    catch (e) { return mem; } }
  var mem = [];
  function save(c) { mem = c; try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} paint(); }
  function has(id) { return load().some(function (x) { return x.id === id; }); }
  function add(it) {
    var c = load();
    if (!it || !it.id || has(it.id)) return;
    if (c.length >= MAX) { toast('הרשימה מלאה (' + MAX + ' מוצרים)'); return; }
    c.push({id: String(it.id), name: String(it.name || '').slice(0, 120), price: +it.price || 0,
            ship: it.ship == null ? null : +it.ship, img: it.image || it.img || '', link: it.link || ''});
    save(c); toast('נוסף לרשימה 🛒');
  }
  function del(id) { save(load().filter(function (x) { return x.id !== id; })); }

  // ---------------------------------------------------------------- telegram links
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function botSearch(q) { var p = 'q_' + b64(q.trim()); return BOT + '?start=' + (p.length <= 64 ? p : 'site'); }
  function botCart(c) {
    if (typeof BigInt === 'undefined') return BOT + '?start=site';
    var p = 'c_';
    for (var i = 0; i < c.length; i++) {
      if (!/^\d+$/.test(c[i].id)) continue;
      var n = p + (p === 'c_' ? '' : '-') + BigInt(c[i].id).toString(36);
      if (n.length > 64) break;
      p = n;
    }
    return BOT + '?start=' + (p === 'c_' ? 'site' : p);
  }

  // ---------------------------------------------------------------- UI shell
  var root = document.createElement('div');
  root.className = 'tz';
  root.innerHTML =
    '<button class="tz-fab" type="button" aria-label="חיפוש והרשימה שלי">🔎<span>חיפוש</span>' +
    '<i class="tz-badge" hidden>0</i></button>' +
    '<section class="tz-panel" role="dialog" aria-modal="false" aria-label="חיפוש דילים והרשימה שלי" hidden>' +
    '<header><nav><button type="button" data-tab="s" aria-pressed="true">🔎 חיפוש</button>' +
    '<button type="button" data-tab="c" aria-pressed="false">🛒 הרשימה שלי <i class="tz-n">0</i></button></nav>' +
    '<button type="button" class="tz-x" aria-label="סגירה">✕</button></header>' +
    '<div class="tz-body" data-pane="s"><form class="tz-q" role="search"><input name="q" type="search" maxlength="200" ' +
    'required autocomplete="off" placeholder="מה מחפשים? או הדביקו קישור מאליאקספרס"><button type="submit">חפש</button></form>' +
    '<div class="tz-out"><p class="tz-hint">כתבו מה אתם מחפשים, למשל <a href="#" data-q="מצלמת דרך לרכב">מצלמת דרך לרכב</a> או ' +
    '<a href="#" data-q="אוזניות ספורט עד 100 שקל">אוזניות ספורט עד 100 שקל</a>, ותקבלו את הדילים הכי שווים: ' +
    'דירוג 4.5+, הרבה הזמנות ופטור ממע"מ.</p></div></div>' +
    '<div class="tz-body" data-pane="c" hidden></div></section><div class="tz-toast" role="status" hidden></div>';
  document.body.appendChild(root);
  var fab = root.querySelector('.tz-fab'), panel = root.querySelector('.tz-panel');
  var out = root.querySelector('.tz-out'), cartPane = root.querySelector('[data-pane="c"]');

  function open(tab) { panel.hidden = false; show(tab || 's'); }
  function show(tab) {
    root.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tab') === tab); });
    root.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== tab; });
    if (tab === 's') { var i = root.querySelector('.tz-q input'); if (i && matchMedia('(min-width:700px)').matches) i.focus(); }
  }
  fab.addEventListener('click', function () { panel.hidden ? open(load().length && !out.querySelector('.tz-item') ? 'c' : 's') : (panel.hidden = true); });
  root.querySelector('.tz-x').addEventListener('click', function () { panel.hidden = true; });
  root.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-tab')); }); });
  var tt;
  function toast(t) { var el = root.querySelector('.tz-toast'); el.textContent = t; el.hidden = false;
                      clearTimeout(tt); tt = setTimeout(function () { el.hidden = true; }, 1800); }

  // ---------------------------------------------------------------- search
  var last = {};
  function couponLine(it) {
    if (!it.coupon) return '';
    if (it.coupon_price == null) return '<p class="tz-meta">🎟 קופון: <code>' + esc(it.coupon) + '</code></p>';   // older server
    return '<p class="tz-meta">🎟 עם קופון <code>' + esc(it.coupon) + '</code>: <b>' + ils(it.coupon_price) + '</b> (' +
      ils(it.coupon_off) + ' הנחה' + (it.coupon_min ? ' בקנייה מעל ' + ils(it.coupon_min) : '') +
      (it.coupon_until ? ', עד ' + esc(it.coupon_until) : '') + ')</p>';
  }
  function card(it, tag) {
    last[it.id] = it;
    var ship = it.ship == null ? ' · משלוח: יוצג בקופה' : (it.ship === 0 ? ' · משלוח חינם' : ' · משלוח ' + ils(it.ship));
    var total = it.ship > 0 ? '<p class="tz-meta">סה"כ עם משלוח' + (it.coupon_price != null ? ' (בלי קופון)' : '') + ': <b>' + ils(it.price + it.ship) + '</b></p>' : '';
    var warn = (it.warnings || []).map(function (w) { return '<p class="tz-warn">' + esc(w) + '</p>'; }).join('');
    var inCart = has(it.id);
    return '<li class="tz-item">' + (it.image ? '<img src="' + esc(it.image) + '" alt="" loading="lazy">' : '<span></span>') +
      '<div><p class="tz-name" title="' + esc(it.name_en || '') + '">' + (tag ? '<b class="tz-tag">' + esc(tag) + '</b> ' : '') + esc(it.name) + '</p>' +
      '<p class="tz-meta"><b>' + ils(it.price) + '</b>' + (it.old ? ' <s>' + ils(it.old) + '</s>' : '') + esc(ship) +
      (it.rating ? ' · ★ ' + it.rating : '') + ' · ' + (it.orders || 0).toLocaleString('he-IL') + ' הזמנות</p>' +
      total + couponLine(it) + warn +
      '<p class="tz-acts"><a class="tz-buy" href="' + esc(it.link) + '" target="_blank" rel="sponsored nofollow noopener">לרכישה</a>' +
      '<button type="button" class="tz-add" data-add="' + esc(it.id) + '"' + (inCart ? ' disabled' : '') + '>' +
      (inCart ? '✓ ברשימה' : '＋ לרשימה') + '</button>' +
      '<a class="tz-alert" href="' + botCart([it]) + '" target="_blank" rel="noopener">🔔 תודיעו לי כשהמחיר יורד</a></p></div></li>';
  }
  function render(r) {
    var h = '';
    if (r.original) h += '<ul class="tz-list">' + card(r.original, 'המוצר ששלחתם') + '</ul>';
    if (r.note) h += '<p class="tz-note">' + esc(r.note) + '</p>';
    if (r.items && r.items.length) {
      h += '<p class="tz-note">' + (r.kind === 'item' ? '💰 אותו מוצר, זול יותר:' : r.over_vat ?
        '🔎 אין דגם טוב מתחת לתקרת הפטור ממע"מ – אלה הכי שווים מעליה:' : '🔥 הדילים הכי שווים שמצאתי:') + '</p>' +
        '<ul class="tz-list">' + r.items.map(function (it) { return card(it); }).join('') + '</ul>';
      if (r.kind === 'item') h += '<p class="tz-small">כדאי לוודא בעמוד שזה אותו דגם ואותה גרסה לפני הקנייה.</p>';
    }
    if (r.items && r.items.length || r.original) h += '<p class="tz-small">🎟 <b>לפני שמשלמים:</b> בדקו בעמוד המוצר ובקופה אם יש ' +
      'קופון או קוד מבצע. לא כולם מופיעים כאן.</p>';
    if (r.items && r.items.length) h += '<p class="tz-small">המחיר הוא לדגם, לצבע או למידה הזולים ביותר – בחרו את שלכם בעמוד ' +
      'המוצר ובדקו את המחיר הסופי בקופה. הקישורים הם קישורי שותפים של AliExpress (פרסומת): אנחנו לא המוכרים, ' +
      'והקנייה, המשלוח והאחריות הם מול AliExpress והמוכר.</p>';
    if (r.kind === 'none') h += '<p class="tz-small">💡 לא מצאנו עכשיו דיל שעומד בכל התנאים (דירוג 4.5+, הרבה הזמנות, ' +
      'מתחת לתקרת המע"מ). אפשר לנסות ניסוח אחר, או <a href="' + BOT + '?start=site" target="_blank" rel="noopener">לבקש ' +
      'מהבוט בטלגרם התראה</a> כשיהיה דיל טוב.</p>';
    if (typeof r.left === 'number') h += '<p class="tz-small">נשארו לכם היום ' + r.left + ' חיפושים באתר · ' +
      '<a href="' + BOT + '?start=site" target="_blank" rel="noopener">בבוט בטלגרם אין הגבלה</a></p>';
    out.innerHTML = h || '<p class="tz-note">לא נמצאו תוצאות.</p>';
  }
  function search(q) {
    q = (q || '').trim();
    if (!q) return;
    open('s');
    root.querySelector('.tz-q input').value = q;
    if (!API) { location.href = botSearch(q); return; }
    out.innerHTML = '<p class="tz-load">🔎 סורקים את אליאקספרס ובודקים מחיר ומשלוח לישראל… זה לוקח עד 20 שניות</p>';
    fetch(API + '/api/web/search', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({q: q})})
      .then(function (res) { return res.json().then(function (j) { return {ok: res.ok, status: res.status, j: j}; }); })
      .then(function (x) {
        if (x.ok) return render(x.j);
        var d = x.j && x.j.detail || {};
        out.innerHTML = '<p class="tz-note">' + esc(d.message || 'החיפוש נכשל, נסו שוב.') + '</p>' +
          '<p><a class="tz-buy" href="' + botSearch(q) + '" target="_blank" rel="noopener">להמשיך לחפש בבוט ←</a></p>';
      })
      .catch(function () {
        out.innerHTML = '<p class="tz-note">אין חיבור לשרת החיפוש כרגע.</p><p><a class="tz-buy" href="' + botSearch(q) +
          '" target="_blank" rel="noopener">לחפש בבוט בטלגרם ←</a></p>';
      });
  }
  root.querySelector('.tz-q').addEventListener('submit', function (e) { e.preventDefault(); search(this.q.value); });
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-q],[data-add],[data-del],[data-share],[data-clear]');
    if (!t) return;
    if (t.hasAttribute('data-q')) { e.preventDefault(); search(t.getAttribute('data-q')); }
    else if (t.hasAttribute('data-add')) { add(last[t.getAttribute('data-add')]); t.disabled = true; t.textContent = '✓ ברשימה'; }
    else if (t.hasAttribute('data-del')) del(t.getAttribute('data-del'));
    else if (t.hasAttribute('data-share')) share();
    else if (t.hasAttribute('data-clear')) { if (confirm('לרוקן את הרשימה?')) save([]); }
  });
  // the page's own search boxes and "search in bot" links open the panel instead of Telegram
  if (API) {
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (f.classList && f.classList.contains('ask') && f.q) { e.preventDefault(); e.stopImmediatePropagation(); search(f.q.value); }
    }, true);
    document.querySelectorAll('a.botbtn').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); open('s'); });
    });
  }

  // ---------------------------------------------------------------- deals on the page get "+ to my list"
  document.querySelectorAll('li.deal[data-id]').forEach(function (li) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tz-pageadd';
    var it = {id: li.getAttribute('data-id'), name: li.getAttribute('data-name'), price: li.getAttribute('data-price'),
              ship: li.getAttribute('data-ship') === '' ? null : li.getAttribute('data-ship'),
              image: (li.querySelector('img') || {}).src, link: (li.querySelector('a.buy') || {}).href};
    function upd() { var x = has(it.id); b.textContent = x ? '✓ ברשימה' : '＋ לרשימה'; b.disabled = x; }
    b.addEventListener('click', function () { add(it); upd(); });
    (li.querySelector('.acts') || li).appendChild(b); upd();
    document.addEventListener('tz:cart', upd);
  });

  // ---------------------------------------------------------------- the list
  function share() {
    var c = load();
    var data = c.map(function (x) { return [x.id, x.name.slice(0, 70), x.price, x.ship, x.img, x.link]; });
    var url = location.origin + '/#list=' + b64(JSON.stringify(data));
    var text = 'הרשימה שלי מצייד הדילים 🛒';
    if (navigator.share) { navigator.share({title: text, url: url}).catch(function () {}); return; }
    try { navigator.clipboard.writeText(url).then(function () { toast('הקישור לרשימה הועתק'); }); }
    catch (e) { prompt('העתיקו את הקישור:', url); }
  }
  function paint() {
    var c = load(), n = c.length;
    var badge = root.querySelector('.tz-badge');
    badge.hidden = !n; badge.textContent = n;
    root.querySelector('.tz-n').textContent = n;
    document.dispatchEvent(new Event('tz:cart'));
    if (!n) { cartPane.innerHTML = '<p class="tz-hint">הרשימה ריקה. לחצו "＋ לרשימה" ליד מוצר כדי לשמור אותו, ' +
      'לראות כמה יעלה הכול יחד ולקבל התראות כשהמחיר יורד.</p>'; return; }
    var sum = 0, known = true;
    c.forEach(function (x) { sum += x.price + (x.ship || 0); if (x.ship == null) known = false; });
    var over = VAT && sum > VAT;
    cartPane.innerHTML = '<ul class="tz-list">' + c.map(function (x) {
      return '<li class="tz-item">' + (x.img ? '<img src="' + esc(x.img) + '" alt="" loading="lazy">' : '<span></span>') +
        '<div><p class="tz-name">' + esc(x.name) + '</p><p class="tz-meta"><b>' + ils(x.price) + '</b>' +
        (x.ship == null ? '' : x.ship === 0 ? ' · משלוח חינם' : ' · משלוח ' + ils(x.ship)) + '</p>' +
        '<p class="tz-acts"><a class="tz-buy" href="' + esc(x.link) + '" target="_blank" rel="sponsored nofollow noopener">לרכישה</a>' +
        '<button type="button" class="tz-del" data-del="' + esc(x.id) + '">הסרה</button></p></div></li>';
    }).join('') + '</ul>' +
      '<div class="tz-sum"><p>סה"כ ' + n + ' מוצרים: <b>' + ils(sum) + '</b>' + (known ? '' : ' + משלוח') + '</p>' +
      (over ? '<p class="tz-warn">⚠️ הסכום עובר את תקרת הפטור ממע"מ (כ-' + ils(VAT) + '). אם הכול יגיע במשלוח אחד, ' +
              'תשלמו 18% מע"מ על כל הסכום.</p>' : VAT ? '<p class="tz-ok">✓ מתחת לתקרת הפטור ממע"מ (כ-' + ils(VAT) + ')</p>' : '') +
      '<p class="tz-small">המחירים נשמרו כשהוספתם את המוצרים, ויכולים להשתנות. הקנייה עצמה נעשית באליאקספרס: ' +
      'פתחו כל מוצר והוסיפו אותו לסל שם.</p>' +
      '<p class="tz-acts"><a class="tz-tg" href="' + botCart(c) + '" target="_blank" rel="noopener">🔔 התראה כשהמחיר יורד (טלגרם)</a>' +
      '<button type="button" class="tz-share" data-share>📤 שיתוף הרשימה</button>' +
      '<button type="button" class="tz-del" data-clear>ריקון</button></p></div>';
  }

  // a shared list: #list=... opens it and offers to save it
  var m = location.hash.match(/^#list=([\w-]+)/);
  if (m) {
    try {
      var raw = m[1].replace(/-/g, '+').replace(/_/g, '/');
      var got = JSON.parse(decodeURIComponent(escape(atob(raw + '==='.slice((raw.length + 3) % 4)))));
      var added = 0;
      got.forEach(function (r) {
        if (!has(String(r[0])) && /^https:\/\/(s\.click\.)?aliexpress\.|^https:\/\/[a-z]+\.aliexpress\.com\//.test(r[5] || '')) {
          add({id: r[0], name: r[1], price: r[2], ship: r[3], img: r[4], link: r[5]}); added++;
        }
      });
      history.replaceState(null, '', location.pathname + location.search);
      open('c'); if (added) toast('נוספו ' + added + ' מוצרים מהרשימה ששיתפו איתכם');
    } catch (e) {}
  }
  // the home page's search box (form.ask) uses this when the search server is set
  if (API) window.tzSearch = search;
  mem = load();
  paint();

  // a ready-made search link (?q=...), e.g. in our answers in Facebook groups: open the panel and run it
  var q0 = new URLSearchParams(location.search).get('q');
  if (q0 && q0.trim()) {
    history.replaceState(null, '', location.pathname + location.hash);
    search(q0.slice(0, 200));
  }

  // Cookieless click counting: which page and which traffic source (?utm_source / ?src, kept for this tab only)
  // sent a visitor to AliExpress. Nothing identifies the visitor.
  var SRC = '';
  try {
    var qs = new URLSearchParams(location.search);
    SRC = qs.get('utm_source') || qs.get('src') || sessionStorage.getItem('tz_src') || '';
    if (!SRC && document.referrer && document.referrer.indexOf(location.host) < 0) {
      SRC = (new URL(document.referrer)).hostname.replace(/^www\./, '').split('.')[0];
    }
    if (SRC) sessionStorage.setItem('tz_src', SRC);
  } catch (e) {}
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[rel~="sponsored"]');
    if (!a || !API || !navigator.sendBeacon) return;
    var kind = a.closest('.tz-out') ? 'search' : (a.closest('[data-pane="c"]') ? 'list' : 'buy');
    try {
      navigator.sendBeacon(API + '/api/web/click', new Blob([JSON.stringify({page: location.pathname, src: SRC,
        kind: kind})], {type: 'text/plain'}));
    } catch (e2) {}
  }, true);

  // Visitors whose browser isn't Hebrew get a one-line pointer to the English search page (dismissible).
  try {
    var L = (navigator.language || '').toLowerCase();
    if (!/^(he|iw)/.test(L) && !localStorage.getItem('tz_en_hint') && location.pathname.indexOf('/en/') !== 0) {
      var bar = document.createElement('div');
      bar.className = 'tz-enbar'; bar.setAttribute('dir', 'ltr'); bar.setAttribute('lang', 'en');
      bar.innerHTML = '🌍 Looking for English? <a href="/en/">Search AliExpress deals for your country →</a> ' +
        '<button type="button" aria-label="Close">×</button>';
      bar.querySelector('button').onclick = function () { bar.remove(); try { localStorage.setItem('tz_en_hint', '1'); } catch (e) {} };
      document.body.insertBefore(bar, document.body.firstChild);
    }
  } catch (e) {}
})();
