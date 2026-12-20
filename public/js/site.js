/* INCO UIKA — skrip situs publik (tanpa inline script: CSP ketat) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var LANG = document.documentElement.lang === 'en' ? 'en' : 'id';
  var BASE = document.documentElement.dataset.base || '';
  var P = function (p) { return BASE + (LANG === 'en' ? '/en' + p : p); };

  // ---- navigasi mobile & dropdown ----
  var burger = $('.burger'), nav = $('#nav');
  if (burger && nav) {
    burger.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  $$('.nav > li > button').forEach(function (b) {
    b.addEventListener('click', function () {
      var li = b.parentElement, was = li.classList.contains('open');
      $$('.nav > li.open').forEach(function (x) { x.classList.remove('open'); });
      if (!was) li.classList.add('open');
      b.setAttribute('aria-expanded', !was ? 'true' : 'false');
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $$('.nav > li.open').forEach(function (x) { x.classList.remove('open'); }); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.nav')) $$('.nav > li.open').forEach(function (x) { x.classList.remove('open'); }); });

  // ---- hero slider ----
  var slides = $$('.slide');
  if (slides.length) {
    var cur = 0, timer = null, dots = $('.hero-dots');
    var show = function (i) {
      cur = (i + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.classList.toggle('on', k === cur); });
      if (dots) $$('button', dots).forEach(function (d, k) { d.setAttribute('aria-current', k === cur ? 'true' : 'false'); });
    };
    var play = function () { stop(); if (slides.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(function () { show(cur + 1); }, 7000); };
    var stop = function () { if (timer) clearInterval(timer); };
    if (dots) {
      slides.forEach(function (_, k) { var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', (k + 1) + ''); b.addEventListener('click', function () { show(k); play(); }); dots.appendChild(b); });
    }
    var pv = $('.hero-nav.prev'), nx = $('.hero-nav.next');
    if (pv) pv.addEventListener('click', function () { show(cur - 1); play(); });
    if (nx) nx.addEventListener('click', function () { show(cur + 1); play(); });
    if (slides.length < 2) { if (pv) pv.hidden = true; if (nx) nx.hidden = true; if (dots) dots.hidden = true; }
    show(0); play();
  }

  // ---- penghitung angka ----
  var counters = $$('[data-count]');
  if (counters.length) {
    var run = function (el) {
      var to = parseInt(el.getAttribute('data-count'), 10) || 0, t0 = null, dur = 1200;
      var fmt = new Intl.NumberFormat(LANG === 'en' ? 'en-US' : 'id-ID');
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || to < 2) { el.textContent = fmt.format(to); return; }
      var step = function (ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / dur); el.textContent = fmt.format(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { run(x.target); io.unobserve(x.target); } }); }, { threshold: .4 });
      counters.forEach(function (c) { io.observe(c); });
    } else counters.forEach(run);
  }

  // ---- peta mitra (Leaflet, data dari /api/map) ----
  var mapEl = $('#partner-map');
  if (mapEl && window.L) {
    var map = L.map(mapEl, { scrollWheelZoom: false, worldCopyJump: true }).setView([5, 105], 3);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO' }).addTo(map);
    var COL = { pt_internasional: '#116e63', pt_nasional: '#1fa593', industri_internasional: '#fda31b', industri_nasional: '#e48a00', pemerintah_lembaga: '#3b6fb6', konsorsium: '#8a5cc2' };
    fetch(BASE + '/api/map?lang=' + LANG).then(function (r) { return r.json(); }).then(function (d) {
      var pts = [];
      (d.partners || d.data || d || []).forEach(function (p) {
        if (p.lat == null || p.lng == null) return;
        var m = L.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: COL[p.category] || '#116e63', fillOpacity: .95 }).addTo(map);
        var box = document.createElement('div'), a = document.createElement('a');
        a.textContent = p.name; a.href = P('/mitra/' + p.slug); box.appendChild(a);
        var sub = document.createElement('div'); sub.textContent = [p.city, p.country].filter(Boolean).join(', '); sub.style.fontSize = '.85em'; box.appendChild(sub);
        m.bindPopup(box); pts.push([p.lat, p.lng]);
      });
      if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30], maxZoom: 6 });
    }).catch(function () { mapEl.insertAdjacentHTML('afterend', '<p class="hint">' + (LANG === 'en' ? 'The map could not be loaded.' : 'Peta tidak dapat dimuat.') + '</p>'); });
  }

  // ---- filter otomatis kirim ----
  $$('form[data-autosubmit] select').forEach(function (s) { s.addEventListener('change', function () { s.form.submit(); }); });

  // ---- filter prodi mengikuti fakultas ----
  $$('select[data-prodi-for]').forEach(function (ps) {
    var fs = document.getElementById(ps.getAttribute('data-prodi-for'));
    if (!fs) return;
    var apply = function () { var f = fs.value; $$('option', ps).forEach(function (o) { var of = o.getAttribute('data-faculty'); o.hidden = !!(f && of && of !== f); }); if (ps.selectedOptions[0] && ps.selectedOptions[0].hidden) ps.value = ''; };
    fs.addEventListener('change', apply); apply();
  });

  // ---- saran nama instansi di formulir usulan (API publik mitra) ----
  var org = $('#org_name'), dl = $('#org_suggest');
  if (org && dl) {
    var tm = null;
    org.addEventListener('input', function () {
      clearTimeout(tm); var q = org.value.trim(); if (q.length < 3) return;
      tm = setTimeout(function () {
        fetch(BASE + '/api/v1/partners?limit=8&lang=' + LANG + '&q=' + encodeURIComponent(q)).then(function (r) { return r.json(); }).then(function (d) {
          dl.textContent = ''; (d.data || d || []).forEach(function (p) { var o = document.createElement('option'); o.value = p.name; dl.appendChild(o); });
          var hit = (d.data || d || []).some(function (p) { return (p.name || '').toLowerCase() === q.toLowerCase(); });
          var h = $('#org_exists'); if (h) h.hidden = !hit;
        }).catch(function () {});
      }, 250);
    });
  }

  // ---- konfirmasi & toggle umum ----
  $$('[data-confirm]').forEach(function (el) { el.addEventListener('click', function (e) { if (!confirm(el.getAttribute('data-confirm'))) e.preventDefault(); }); });
  $$('[data-toggle]').forEach(function (cb) {
    var t = document.getElementById(cb.getAttribute('data-toggle')); if (!t) return;
    var f = function () { t.hidden = !cb.checked; }; cb.addEventListener('change', f); f();
  });
})();
