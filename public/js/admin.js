/* Admin INCO — tanpa inline script (CSP). Konfigurasi dibaca dari atribut data-*. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
  var BASE = document.documentElement.dataset.base || '';

  // ---- Menu samping (mobile)
  var mb = $('#menu-btn'), sb = $('#sidebar');
  if (mb && sb) mb.addEventListener('click', function () { sb.classList.toggle('open'); });

  // ---- Konfirmasi
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-confirm]');
    if (el && !window.confirm(el.getAttribute('data-confirm'))) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // ---- Editor teks kaya (Quill)
  var editors = {};
  if (window.Quill) {
    $$('.rt').forEach(function (box) {
      var ta = document.getElementById(box.getAttribute('data-target'));
      if (!ta) return;
      var ro = box.getAttribute('data-readonly') === '1';
      var q = new window.Quill(box, {
        theme: 'snow', readOnly: ro,
        modules: { toolbar: ro ? false : [[{ header: [2, 3, false] }], ['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['link', 'blockquote'], ['clean']] }
      });
      q.clipboard.dangerouslyPasteHTML(ta.value || '');
      editors[ta.id] = q;
      q.on('text-change', function () { ta.value = q.getText().trim() ? q.root.innerHTML : ''; });
    });
    var form = $('#main-form');
    if (form) form.addEventListener('submit', function () {
      Object.keys(editors).forEach(function (id) {
        var q = editors[id], ta = document.getElementById(id);
        ta.value = q.getText().trim() ? q.root.innerHTML : '';
      });
    });
  }

  // ---- Tombol terjemahkan per kolom
  function getVal(id) {
    if (editors[id]) return editors[id].getText().trim() ? editors[id].root.innerHTML : '';
    var el = document.getElementById(id); return el ? el.value : '';
  }
  function setVal(id, v, html) {
    if (editors[id]) { editors[id].clipboard.dangerouslyPasteHTML(v || ''); return; }
    var el = document.getElementById(id); if (el) el.value = v;
  }
  $$('[data-translate]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var wrap = btn.closest('[data-tr]'), dir = btn.getAttribute('data-translate').split('>');
      var from = dir[0], to = dir[1], name = wrap.getAttribute('data-name');
      var html = wrap.getAttribute('data-html') === '1';
      var srcId = 'f_' + (from === 'id' ? name : name + '_en'), dstId = 'f_' + (to === 'id' ? name : name + '_en');
      var status = $('[data-status]', wrap), text = getVal(srcId);
      if (!text.trim()) { status.textContent = 'Isi dulu kolom ' + (from === 'id' ? 'Indonesia' : 'English') + '.'; return; }
      if (getVal(dstId).trim() && !window.confirm('Kolom tujuan sudah terisi. Timpa dengan hasil terjemahan?')) return;
      btn.disabled = true; status.textContent = 'Menerjemahkan…';
      fetch(BASE + '/admin/translate/preview', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ text: text, from: from, to: to, html: html })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) throw new Error(x.j.error || 'Gagal');
          setVal(dstId, x.j.text, html); status.textContent = 'Selesai — periksa hasilnya sebelum menyimpan.';
        })
        .catch(function (err) { status.textContent = 'Gagal: ' + err.message; })
        .then(function () { btn.disabled = false; });
    });
  });

  // ---- Utilitas select
  function optsOf(sel) { return $$('option', sel); }
  function setVisible(o, show) { o.hidden = !show; o.disabled = !show; }
  function resetIfHidden(sel) { var cur = sel.options[sel.selectedIndex]; if (cur && cur.hidden) sel.value = ''; }
  function byName(n) { var f = $('#main-form'); return f ? f.elements[n] : null; }

  // ---- Prodi mengikuti fakultas (data-depends)
  $$('select[data-depends]').forEach(function (sel) {
    var master = byName(sel.getAttribute('data-depends')), attr = sel.getAttribute('data-depends-attr');
    if (!master) return;
    function apply() {
      var v = master.value;
      optsOf(sel).forEach(function (o) { if (!o.value) return setVisible(o, true); setVisible(o, !v || o.getAttribute('data-' + attr) === v); });
      resetIfHidden(sel);
    }
    master.addEventListener('change', apply); apply();
  });

  // ---- Jenis kegiatan mengikuti kategori
  $$('select[data-by-category]').forEach(function (sel) {
    var master = byName(sel.getAttribute('data-by-category'));
    if (!master) return;
    function apply() {
      optsOf(sel).forEach(function (o) { var c = o.getAttribute('data-cat'); setVisible(o, !o.value || !c || !master.value || c === master.value); });
      resetIfHidden(sel);
    }
    master.addEventListener('change', apply); apply();
  });

  // ---- Induk dokumen: hanya tipe yang diperbolehkan & mitra yang sama
  $$('select[data-parent-types]').forEach(function (sel) {
    var rules = {}; try { rules = JSON.parse(sel.getAttribute('data-parent-types')); } catch (e) { rules = {}; }
    var typeEl = byName(sel.getAttribute('data-type-field')), partnerEl = byName(sel.getAttribute('data-partner-field'));
    if (!typeEl) return;
    function apply() {
      var allowed = rules[typeEl.value] || [], p = partnerEl ? partnerEl.value : '';
      sel.disabled = !allowed.length && !sel.hasAttribute('data-keep');
      optsOf(sel).forEach(function (o) {
        if (!o.value) return setVisible(o, true);
        setVisible(o, allowed.indexOf(o.getAttribute('data-type')) > -1 && (!p || o.getAttribute('data-partner') === p));
      });
      if (!allowed.length) sel.value = '';
      resetIfHidden(sel);
    }
    typeEl.addEventListener('change', apply);
    if (partnerEl) partnerEl.addEventListener('change', apply);
    sel.addEventListener('change', function () {
      var o = sel.options[sel.selectedIndex];
      if (o && o.value && partnerEl && o.getAttribute('data-partner')) partnerEl.value = o.getAttribute('data-partner');
      if (o && o.value && o.getAttribute('data-faculty') && byName('faculty_id') && !byName('faculty_id').value) { byName('faculty_id').value = o.getAttribute('data-faculty'); byName('faculty_id').dispatchEvent(new Event('change')); }
    });
    apply();
  });

  // ---- Pemilih dokumen dasar: kotak cari + isi otomatis mitra/fakultas/prodi
  $$('select[data-searchable]').forEach(function (sel) {
    var box = document.createElement('input');
    box.type = 'search'; box.placeholder = 'Ketik untuk menyaring daftar…'; box.setAttribute('aria-label', 'Saring daftar'); box.style.marginBottom = '.3rem';
    sel.parentNode.insertBefore(box, sel);
    box.addEventListener('input', function () {
      var q = box.value.toLowerCase();
      optsOf(sel).forEach(function (o) { if (!o.value) return; setVisible(o, !q || o.textContent.toLowerCase().indexOf(q) > -1 || o.selected); });
    });
    var fill = (sel.getAttribute('data-fill') || '').split(',');
    var map = { partner_id: 'partner', faculty_id: 'faculty', study_program_id: 'prodi' };
    sel.addEventListener('change', function () {
      var o = sel.options[sel.selectedIndex]; if (!o || !o.value) return;
      fill.forEach(function (n) {
        var el = byName(n), v = o.getAttribute('data-' + map[n]);
        if (el && v && !el.value) { el.value = v; el.dispatchEvent(new Event('change')); }
      });
    });
  });

  // ---- Judul slug otomatis (hanya tampil sebagai petunjuk; server yang menentukan)
})();
