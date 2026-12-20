const sanitizeHtml = require('sanitize-html');
const slugify = require('slugify');
const db = require('../db');

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function toDate(d) {
  if (!d) return null;
  const x = d instanceof Date ? d : new Date(d);
  return isNaN(x) ? null : x;
}
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function fmtDate(d, lang = 'id') {
  const x = toDate(d);
  if (!x) return '';
  if (lang === 'en') return `${MONTHS_EN[x.getMonth()]} ${x.getDate()}, ${x.getFullYear()}`;
  return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}
function fmtDateShort(d) {
  const x = toDate(d);
  if (!x) return '';
  return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
}
function fmtDateTime(d, lang = 'id') {
  const x = toDate(d);
  if (!x) return '';
  const sep = lang === 'en' ? ':' : '.';
  return `${fmtDate(x, lang)}, ${String(x.getHours()).padStart(2, '0')}${sep}${String(x.getMinutes()).padStart(2, '0')}`;
}
function inputDate(d) {
  const x = toDate(d);
  if (!x) return '';
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function inputDateTime(d) {
  const x = toDate(d);
  if (!x) return '';
  return `${inputDate(x)}T${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
}
function money(n, cur = 'IDR') {
  if (n === null || n === undefined || n === '') return '';
  const v = Number(n);
  if (isNaN(v)) return '';
  return `${cur} ${v.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
}
function stripHtml(s) {
  return sanitizeHtml(s || '', { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, ' ').trim();
}
function truncate(s, n = 160) {
  const t = stripHtml(s);
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
}

const RICH_OPTS = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote',
    'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'span', 'sub', 'sup'],
  allowedAttributes: { a: ['href', 'title', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], '*': ['class'] },
  allowedClasses: { '*': ['ql-align-center', 'ql-align-right', 'ql-align-justify', 'ql-indent-1', 'ql-indent-2'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  transformTags: {
    a: (tag, attribs) => ({
      tagName: 'a',
      attribs: { ...attribs, rel: 'noopener noreferrer', ...(attribs.target ? { target: '_blank' } : {}) },
    }),
  },
};
const cleanRich = (html) => sanitizeHtml(html || '', RICH_OPTS);

function makeSlug(text) {
  return slugify(String(text || ''), { lower: true, strict: true, trim: true }).slice(0, 90) || 'item';
}
async function uniqueSlug(table, base, excludeId) {
  let slug = makeSlug(base);
  let n = 1;
  // table dipilih dari konfigurasi internal, bukan input pengguna
  for (;;) {
    const params = [slug];
    let sql = `SELECT 1 FROM ${table} WHERE slug=$1`;
    if (excludeId) { sql += ' AND id<>$2'; params.push(excludeId); }
    const r = await db.query(sql, params);
    if (!r.rowCount) return slug;
    n += 1;
    slug = `${makeSlug(base)}-${n}`;
  }
}

function safeUrl(u) {
  if (!u) return '';
  const s = String(u).trim();
  if (/^https?:\/\//i.test(s) || s.startsWith('/')) return s;
  return '';
}
function youtubeId(url) {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  return m ? m[1] : null;
}
function pageNumbers(page, pages) {
  const out = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) out.push(i);
    else if (out[out.length - 1] !== '…') out.push('…');
  }
  return out;
}
function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `INCO-${new Date().getFullYear()}-${s}`;
}

module.exports = {
  fmtDate, fmtDateShort, fmtDateTime, inputDate, inputDateTime, money, stripHtml, truncate, cleanRich,
  makeSlug, uniqueSlug, safeUrl, youtubeId, pageNumbers, genCode, MONTHS,
};
