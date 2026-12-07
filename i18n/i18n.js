/* Nikhil Tours & Travels — language engine (English, Tamil, Malayalam, Kannada, Telugu, Hindi).
   Translates the page in place (same layout). WhatsApp messages are built from English data and are never translated. */
(function () {
  'use strict';
  var LANGS = [
    { c: 'en', icon: 'A', name: 'English', tag: 'en' },
    { c: 'ta', icon: 'அ', name: 'தமிழ்', tag: 'ta' },
    { c: 'ml', icon: 'അ', name: 'മലയാളം', tag: 'ml' },
    { c: 'kn', icon: 'ಅ', name: 'ಕನ್ನಡ', tag: 'kn' },
    { c: 'te', icon: 'అ', name: 'తెలుగు', tag: 'te' },
    { c: 'hi', icon: 'अ', name: 'हिन्दी', tag: 'hi' }
  ];
  var DNT = { 'NIKHIL': 1, 'TOURS & TRAVELS': 1, 'THENI': 1, 'LUCIFER': 1, 'UDYAM-TN-23-0051387': 1, 'NIKHIL TOURS & TRAVELS – THENI': 1, 'Nikhil Tours & Travels': 1, 'WhatsApp': 1, 'Instagram': 1, 'YouTube': 1, 'Jeeva': 1, 'A': 1 };
  var DNT_SEL = '.logo,[translate="no"],.dev .dv b,.udy strong,#plc,.av,.cnt';
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'label'];
  var XPAT = [
    [/^Open (.+) in Google Maps$/, 'Open {x} in Google Maps'],
    [/^Open (.+)$/, 'Open {x}'],
    [/^(.+) — places$/, '{x} — places'],
    [/^We haven't listed “([\s\S]+)” yet$/, "We haven't listed “{x}” yet"],
    [/^Request “([\s\S]+)” on WhatsApp$/, 'Request “{x}” on WhatsApp']
  ];
  var cur = 'en', dict = {}, loaded = { en: true }, applying = false;
  var tracked = new Set();                 // text nodes we manage
  var orig = new WeakMap();                // text node -> English nodeValue
  var written = new WeakMap();             // text node -> last value we wrote
  var attrOrig = new WeakMap();            // element -> {attr:{o:English,w:written}}
  var htmlOrig = new WeakMap();            // element -> original innerHTML
  var obs = null;

  function split(v) {
    var pre = (v.match(/^\s*/) || [''])[0], post = (v.match(/\s*$/) || [''])[0];
    var inner = v.trim();
    if (!inner) return null;
    var lead = (inner.match(/^[^\p{L}\p{N}]*/u) || [''])[0];
    var rest = inner.slice(lead.length);
    var tail = (rest.match(/[\s→↗↓”’"]*$/u) || [''])[0];
    var core = rest.slice(0, rest.length - tail.length);
    if (!core || !/\p{L}/u.test(core)) return null;
    return { pre: pre, lead: lead, core: core, tail: tail, post: post };
  }
  function nb(t) { return t.replace(/ ([\u2192\u2197\u2193])/g, '\u00a0$1'); }
  function absNum(s) { var n = []; var k = s.replace(/\d+/g, function (m) { n.push(m); return '{' + (n.length - 1) + '}'; }); return [k, n]; }
  function fill(t, nums) { return t.replace(/\{(\d+)\}/g, function (m, i) { return nums[+i] !== undefined ? nums[+i] : m; }); }
  function lookup(core) {
    if (DNT[core]) return null;
    var d = dict;
    if (d[core] != null) return d[core];
    var a = absNum(core);
    if (a[1].length && d[a[0]] != null) return fill(d[a[0]], a[1]);
    var pm = core.match(/^(.+?) \((.+)\)$/);
    if (pm) { var l1 = lookup(pm[1]), l2 = lookup(pm[2]); if (l1 != null && l2 != null) return l1 + ' (' + l2 + ')'; }
    for (var i = 0; i < XPAT.length; i++) {
      var m = core.match(XPAT[i][0]);
      if (m && d[XPAT[i][1]] != null) { var x = m[1]; var tx = lookup(x); return d[XPAT[i][1]].replace('{x}', tx != null ? tx : x); }
    }
    return null;
  }
  function T(s) { if (cur === 'en' || !s) return s; var sp = split(s); if (!sp) return s; var t = lookup(sp.core); return t == null ? s : nb(sp.pre + sp.lead + t + sp.tail + sp.post); }

  function skipEl(el) { return el && el.closest && el.closest(DNT_SEL); }
  function applyText(node) {
    var p = node.parentNode;
    if (!p || p.nodeType !== 1) return;
    var tag = p.nodeName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'TITLE') return;
    if (p.closest && p.closest('[data-i18n-html]')) return;
    if (skipEl(p)) return;
    var english = orig.has(node) ? orig.get(node) : node.nodeValue;
    var sp = split(english);
    if (!sp) return;
    if (!orig.has(node)) { orig.set(node, english); }
    tracked.add(node);
    var out = english;
    if (cur !== 'en') { var t = lookup(sp.core); if (t != null) out = nb(sp.pre + sp.lead + t + sp.tail + sp.post); }
    if (node.nodeValue !== out) node.nodeValue = out;
    written.set(node, out);
  }
  function applyAttrs(el) {
    if (el.nodeType !== 1 || skipEl(el)) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (!el.hasAttribute(a)) continue;
      var rec = attrOrig.get(el); if (!rec) { rec = {}; attrOrig.set(el, rec); }
      var cur_ = el.getAttribute(a);
      if (rec[a] && rec[a].w === cur_) { /* ours */ } else { rec[a] = { o: cur_, w: cur_ }; }
      var sp = split(rec[a].o);
      var out = rec[a].o;
      if (cur !== 'en' && sp) { var t = lookup(sp.core); if (t != null) out = nb(sp.pre + sp.lead + t + sp.tail + sp.post); }
      if (cur_ !== out) el.setAttribute(a, out);
      rec[a].w = out;
    }
  }
  function applyHtml(el) {
    var key = el.getAttribute('data-i18n-html');
    if (!htmlOrig.has(el)) htmlOrig.set(el, el.innerHTML);
    var out = htmlOrig.get(el);
    if (cur !== 'en' && dict['html:' + key] != null) out = dict['html:' + key];
    if (el.innerHTML !== out) el.innerHTML = out;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyText(root); return; }
    if (root.nodeType !== 1) return;
    if (root.hasAttribute && root.hasAttribute('data-i18n-html')) { applyHtml(root); return; }
    applyAttrs(root);
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
    var n = tw.nextNode(), htmlEls = [];
    while (n) {
      if (n.nodeType === 3) applyText(n);
      else if (n.hasAttribute('data-i18n-html')) { htmlEls.push(n); }
      else applyAttrs(n);
      n = tw.nextNode();
    }
    htmlEls.forEach(applyHtml);
  }
  function applyAll() {
    stopObs(); applying = true;
    try {
      tracked.forEach(function (n) { if (!n.isConnected) tracked.delete(n); else applyText(n); });
      walk(document.body);
      var tt = document.querySelector('title'); if (tt) { if (!tt.__en) tt.__en = tt.textContent; var t = cur === 'en' ? tt.__en : lookup(split(tt.__en).core); tt.textContent = t != null ? t : tt.__en; }
      var md = document.querySelector('meta[name="description"]'); if (md) { if (!md.__en) md.__en = md.getAttribute('content'); var t2 = cur === 'en' ? md.__en : lookup(split(md.__en).core); md.setAttribute('content', t2 != null ? t2 : md.__en); }
    } finally { applying = false; startObs(); }
  }
  function startObs() {
    if (!obs) {
      obs = new MutationObserver(function (recs) {
        if (applying) return;
        stopObs(); applying = true;
        try {
          recs.forEach(function (r) {
            if (r.type === 'childList') { r.addedNodes.forEach(function (n) { walk(n); }); }
            else if (r.type === 'characterData') {
              var n = r.target;
              if (written.has(n) && written.get(n) === n.nodeValue) return;
              orig.delete(n); applyText(n);
            } else if (r.type === 'attributes') { applyAttrs(r.target); }
          });
        } finally { applying = false; startObs(); }
      });
    }
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function stopObs() { if (obs) obs.disconnect(); }

  function setLang(code, done) {
    var L = LANGS.filter(function (l) { return l.c === code; })[0]; if (!L) return;
    function go() {
      cur = code; dict = loaded[code] === true ? {} : loaded[code];
      document.documentElement.setAttribute('lang', L.tag);
      applyAll(); updateUI();
      try { localStorage.setItem('nt_lang', code); } catch (e) { }
      document.dispatchEvent(new CustomEvent('langchange', { detail: code }));
      if (done) done();
    }
    if (loaded[code]) return go();
    fetch('i18n/' + code + '.json?v=5').then(function (r) { return r.json(); }).then(function (j) { loaded[code] = j; go(); })
      .catch(function () { /* stay on current language */ });
  }
  /* ---------- language dropdown ---------- */
  var btn, menu;
  function updateUI() {
    if (!btn) return;
    var L = LANGS.filter(function (l) { return l.c === cur; })[0];
    btn.querySelector('.lg-i').textContent = L.icon; btn.querySelector('.lg-n').textContent = L.name;
    btn.setAttribute('aria-label', 'Language: ' + L.name);
    [].forEach.call(menu.children, function (li) { li.setAttribute('aria-selected', li.getAttribute('data-c') === cur ? 'true' : 'false'); });
  }
  function closeMenu() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
  function buildUI() {
    var theme = document.getElementById('theme'); if (!theme) return;
    var wrap = document.createElement('div'); wrap.className = 'lg'; wrap.setAttribute('translate', 'no');
    wrap.innerHTML = '<button class="btn lgb" type="button" aria-haspopup="listbox" aria-expanded="false"><span class="lg-i" aria-hidden="true"></span><span class="lg-n"></span><svg class="lg-c" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><ul class="lgm" role="listbox" hidden></ul>';
    theme.parentNode.insertBefore(wrap, theme);
    btn = wrap.querySelector('.lgb'); menu = wrap.querySelector('.lgm');
    LANGS.forEach(function (l) {
      var li = document.createElement('li'); li.setAttribute('role', 'option'); li.setAttribute('data-c', l.c); li.setAttribute('tabindex', '-1'); li.setAttribute('lang', l.tag);
      li.innerHTML = '<span class="lg-i" aria-hidden="true">' + l.icon + '</span><span class="lg-n">' + l.name + '</span><svg class="lg-k" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      li.addEventListener('click', function () { closeMenu(); setLang(l.c); btn.focus(); });
      li.addEventListener('keydown', function (e) {
        var items = [].slice.call(menu.children), i = items.indexOf(li);
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); }
        else if (e.key === 'Escape') { closeMenu(); btn.focus(); }
      });
      menu.appendChild(li);
    });
    btn.addEventListener('click', function (e) { e.stopPropagation(); var open = menu.hidden; menu.hidden = !open; btn.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) { var s = menu.querySelector('[aria-selected="true"]') || menu.firstChild; s.focus(); } });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) closeMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) closeMenu(); });
    updateUI();
  }
  /* ---------- extraction (build step): every translatable unit currently in the DOM ---------- */
  function extract() {
    var units = {}, html = {};
    function add(core) { if (DNT[core]) return; var a = absNum(core); units[a[0]] = 1; }
    function addVal(v) { var sp = split(v); if (!sp) return; var m = null; for (var i = 0; i < XPAT.length; i++) { m = v.trim().match(XPAT[i][0]); if (m) break; } if (m) { add(XPAT[(function () { for (var j = 0; j < XPAT.length; j++) if (v.trim().match(XPAT[j][0])) return j; })()][1]); add(m[1]); return; } add(sp.core); }
    var tw = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null), n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) {
        var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.nodeName) || skipEl(p) || (p.closest && p.closest('[data-i18n-html]'))) continue;
        var sp = split(orig.has(n) ? orig.get(n) : n.nodeValue); if (sp) addVal(orig.has(n) ? orig.get(n) : n.nodeValue);
      } else {
        if (n.hasAttribute('data-i18n-html')) { html[n.getAttribute('data-i18n-html')] = n.innerHTML; continue; }
        if (skipEl(n)) continue;
        ATTRS.concat(['data-t', 'data-l']).forEach(function (a) { if (n.hasAttribute(a)) { var v = n.getAttribute(a); addVal(v); } });
      }
    }
    var t = document.querySelector('title'); if (t) addVal(t.textContent);
    var md = document.querySelector('meta[name="description"]'); if (md) addVal(md.getAttribute('content'));
    return { units: Object.keys(units), html: html };
  }
  window.I18N = { langs: LANGS, setLang: setLang, T: T, lookup: lookup, lang: function () { return cur; }, extract: extract, applyAll: applyAll };

  function init() {
    buildUI();
    var saved = 'en'; try { saved = localStorage.getItem('nt_lang') || 'en'; } catch (e) { }
    var q = (location.search.match(/[?&]lang=(\w+)/) || [])[1]; if (q) saved = q;
    startObs();
    if (saved !== 'en') setLang(saved);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 0); }); else setTimeout(init, 0);
})();
