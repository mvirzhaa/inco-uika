// Dwi bahasa: Indonesia (bawaan, tanpa awalan) dan Inggris (awalan /en).
// - Teks antarmuka ditulis dalam bahasa Indonesia di template: t('Ajukan Kerjasama'); kamus Inggris ada di src/i18n/en.js
// - Konten dinamis memakai kolom <nama>_en; bila kosong otomatis jatuh ke bahasa Indonesia.
const labels = require('./labels');
const labelsEn = require('../i18n/labels-en');
const dict = require('../i18n/en');
const { fmtDate, fmtDateTime } = require('./helpers');

const NON_PREFIXED = /^\/(uploads|css|js|img|vendor|api|admin|embed\.js|favicon|health)/;

function labelOf(lang, group, key) {
  if (key === null || key === undefined || key === '') return '';
  if (lang === 'en') {
    const e = labelsEn[group] && labelsEn[group][key];
    if (typeof e === 'string') return e;
    if (e && typeof e === 'object') return e.label || e.long || String(key);
  }
  const base = labels[group] && !Array.isArray(labels[group]) ? labels[group][key] : undefined;
  if (typeof base === 'string') return base;
  if (base && typeof base === 'object') return base.label || base.long || String(key);
  return String(key);
}

function makeI18n(lang, settings = {}, basePath = '') {
  const en = lang === 'en';
  const t = (s, vars) => {
    let out = en && dict[s] !== undefined ? dict[s] : s;
    if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return out;
  };
  const tr = (row, field) => {
    if (!row) return '';
    if (en) {
      const v = row[`${field}_en`];
      if (v !== null && v !== undefined && String(v).trim() !== '') return v;
    }
    return row[field] === null || row[field] === undefined ? '' : row[field];
  };
  const u = (p) => {
    if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//')) return p;
    if (basePath && (p === basePath || p.startsWith(basePath + '/'))) return p;
    const localized = !en || NON_PREFIXED.test(p) ? p : (p === '/' ? '/en/' : `/en${p}`);
    return basePath ? `${basePath}${localized}` : localized;
  };
  const S = (key, fallback = '') => {
    if (en && settings[`${key}_en`]) return settings[`${key}_en`];
    return settings[key] !== undefined && settings[key] !== null && settings[key] !== '' ? settings[key] : fallback;
  };
  return {
    lang, isEn: en, t, tr, u, S,
    label: (group, key) => labelOf(lang, group, key),
    groupName: (name) => (en ? (labelsEn.PARTNER_GROUPS[name] || labelsEn.SERVICE_GROUPS[name] || name) : name),
    docLong: (key) => (en ? labelsEn.DOC_TYPES[key].long : labels.DOC_TYPES[key].long),
    docDesc: (key) => (en ? labelsEn.DOC_TYPES[key].desc : labels.DOC_TYPES[key].desc),
    fmtDate: (d) => fmtDate(d, lang),
    fmtDateTime: (d) => fmtDateTime(d, lang),
  };
}

// Mengubah URL saat ini ke bahasa lain (untuk tombol ID | EN dan hreflang)
function altLangUrl(originalUrl, toLang, basePath = '') {
  let path = originalUrl || '/';
  if (basePath && path.startsWith(basePath)) {
    path = path.slice(basePath.length) || '/';
  }
  const stripped = path.replace(/^\/en(?=\/|$|\?)/, '') || '/';
  const localized = toLang === 'en'
    ? (stripped === '/' ? '/en/' : '/en' + stripped)
    : (stripped.startsWith('/') ? stripped : '/' + stripped);
  return basePath ? `${basePath}${localized}` : localized;
}

module.exports = { makeI18n, altLangUrl, labelOf };
