/* INCO UIKA — widget tempel untuk website fakultas/prodi/universitas.
   <div data-inco-widget="agreements" data-faculty="FAI" data-type="MoA" data-limit="10" data-lang="id"></div>
   <script src="https://<host-inco>/embed.js" async></script>
   Semua data dirender lewat textContent (bukan innerHTML) dan memakai Shadow DOM agar gaya tidak bentrok. */
(function () {
  'use strict';
  var me = document.currentScript || (function () { var s = document.querySelectorAll('script[src$="/embed.js"]'); return s[s.length - 1]; })();
  var ORIGIN = '';
  if (me && me.src) {
    var su = new URL(me.src);
    ORIGIN = su.origin + su.pathname.replace(/\/embed\.js$/, '');
  }
  var CSS = ':host{display:block;font:15px/1.5 system-ui,Segoe UI,Roboto,Arial,sans-serif;color:#1b2b29}' +
    '.box{border:1px solid #dde7e5;border-radius:12px;overflow:hidden;background:#fff}.hd{background:#116e63;color:#fff;padding:.6rem 1rem;font-weight:700;display:flex;justify-content:space-between;gap:.6rem;align-items:center}' +
    '.hd a{color:#fda31b;font-size:.85em;text-decoration:none}ul{list-style:none;margin:0;padding:0}li{padding:.7rem 1rem;border-top:1px solid #eef3f2}li:first-child{border-top:0}' +
    'a{color:#116e63}.m{color:#5a6b68;font-size:.85em}.c{display:inline-block;padding:.05rem .55rem;border-radius:99px;background:#e3f3f0;color:#0d5c52;font-size:.75em;font-weight:700;margin-right:.4rem}.c.x{background:#fde4e2;color:#b3261e}' +
    '.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:.6rem;padding:1rem}.g div{text-align:center;background:#f6f9f8;border-radius:10px;padding:.6rem}.g b{display:block;font-size:1.5em;color:#116e63}' +
    '.e{padding:1rem;color:#5a6b68}';
  var T = { id: { agreements: 'Dokumen Kerjasama', partners: 'Mitra Kerjasama', activities: 'Kegiatan Kerjasama', stats: 'Kerjasama dalam Angka', more: 'Selengkapnya di INCO UIKA', none: 'Belum ada data.', err: 'Data tidak dapat dimuat.', aktif: 'Aktif', kedaluwarsa: 'Kedaluwarsa',
      mou: 'MoU', moa: 'MoA', impl: 'PKS/IA', partners_n: 'Mitra', countries: 'Negara', activities_n: 'Kegiatan', active: 'Dokumen aktif', until: 's.d.' },
    en: { agreements: 'Partnership Documents', partners: 'Partners', activities: 'Partnership Activities', stats: 'Partnerships at a Glance', more: 'More at INCO UIKA', none: 'No data yet.', err: 'Data could not be loaded.', aktif: 'Active', kedaluwarsa: 'Expired',
      mou: 'MoU', moa: 'MoA', impl: 'PKS/IA', partners_n: 'Partners', countries: 'Countries', activities_n: 'Activities', active: 'Active documents', until: 'until' } };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; };
  var safe = function (u) { try { var x = new URL(u, ORIGIN); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; } };
  var fmt = function (d, lang) { if (!d) return ''; var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString(lang === 'en' ? 'en-GB' : 'id-ID', { year: 'numeric', month: 'short', day: 'numeric' }); };

  function qsOf(host, keys) {
    var q = new URLSearchParams();
    keys.forEach(function (k) { var v = host.getAttribute('data-' + k); if (v) q.set(k, v); });
    return q;
  }
  function link(text, href) { var u = safe(href); if (!u) return el('span', '', text); var a = el('a', '', text); a.href = u; a.target = '_blank'; a.rel = 'noopener'; return a; }

  function render(host) {
    var type = host.getAttribute('data-inco-widget'), lang = host.getAttribute('data-lang') === 'en' ? 'en' : 'id', t = T[lang];
    var root = host.shadowRoot || host.attachShadow({ mode: 'open' });
    root.textContent = '';
    var st = el('style', '', CSS); root.appendChild(st);
    var box = el('div', 'box'), hd = el('div', 'hd'); hd.appendChild(el('span', '', t[type] || type));
    var more = link(t.more + ' ›', ORIGIN + (lang === 'en' ? '/en' : '') + (type === 'partners' ? '/mitra' : type === 'activities' ? '/kerjasama/realisasi' : '/kerjasama/dokumen'));
    hd.appendChild(more); box.appendChild(hd); root.appendChild(box);
    var path = { agreements: '/api/v1/agreements', partners: '/api/v1/partners', activities: '/api/v1/activities', stats: '/api/v1/stats' }[type];
    if (!path) { box.appendChild(el('div', 'e', 'data-inco-widget?')); return; }
    var q = qsOf(host, ['faculty', 'prodi', 'type', 'status', 'category', 'partner', 'year', 'q']);
    q.set('lang', lang); q.set('limit', String(Math.min(parseInt(host.getAttribute('data-limit'), 10) || 10, 50)));
    box.appendChild(el('div', 'e', '…'));
    fetch(ORIGIN + path + '?' + q.toString()).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (j) {
      box.removeChild(box.lastChild);
      var d = j.data;
      if (type === 'stats') {
        var g = el('div', 'g');
        [[d.active_agreements, t.active], [d.mou, t.mou], [d.moa, t.moa], [d.implementation, t.impl], [d.partners, t.partners_n], [d.countries, t.countries], [d.activities, t.activities_n]].forEach(function (x) { var c = el('div'); c.appendChild(el('b', '', String(x[0] == null ? 0 : x[0]))); c.appendChild(el('span', 'm', x[1])); g.appendChild(c); });
        box.appendChild(g); return;
      }
      if (!d || !d.length) { box.appendChild(el('div', 'e', t.none)); return; }
      var ul = el('ul');
      d.forEach(function (x) {
        var li = el('li');
        if (type === 'agreements') {
          var h = el('div'); h.appendChild(el('span', 'c' + (x.status === 'aktif' ? '' : ' x'), x.type)); h.appendChild(link(x.title || x.number, x.url)); li.appendChild(h);
          li.appendChild(el('div', 'm', [x.partner && x.partner.name, x.partner && x.partner.country, x.number].filter(Boolean).join(' · ')));
          li.appendChild(el('div', 'm', (t[x.status] || x.status) + (x.end_date ? ' · ' + t.until + ' ' + fmt(x.end_date, lang) : '')));
        } else if (type === 'partners') {
          li.appendChild(link(x.name, ORIGIN + (lang === 'en' ? '/en' : '') + '/mitra/' + encodeURIComponent(x.slug))); li.appendChild(el('div', 'm', [x.city, x.country].filter(Boolean).join(', ')));
        } else {
          li.appendChild(link(x.title, x.url)); li.appendChild(el('div', 'm', [x.partner, fmt(x.start_date, lang)].filter(Boolean).join(' · ')));
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }).catch(function () { box.removeChild(box.lastChild); box.appendChild(el('div', 'e', t.err)); });
  }
  function init() { Array.prototype.forEach.call(document.querySelectorAll('[data-inco-widget]'), render); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.INCOWidget = { render: render, init: init };
})();
