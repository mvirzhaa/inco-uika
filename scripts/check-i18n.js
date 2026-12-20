#!/usr/bin/env node
// Memeriksa semua t('…') di views & routes sudah punya terjemahan Inggris di src/i18n/en.js.
// Pakai:  node scripts/check-i18n.js          (daftar yang belum ada; exit 1 bila ada)
//         node scripts/check-i18n.js --dump   (cetak semua kunci sebagai JSON)
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..', 'src');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(ejs|js)$/.test(f.name) && !p.includes(path.join('i18n', ''))) files.push(p); } })(root);
const keys = new Map();
const re = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)\s*[,)]/g;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'); let m;
  while ((m = re.exec(src))) {
    const raw = m[1] ?? m[2] ?? m[3];
    const k = raw.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n');
    if (!keys.has(k)) keys.set(k, path.relative(root, f));
  }
}
if (process.argv.includes('--dump')) { console.log(JSON.stringify([...keys.keys()], null, 1)); process.exit(0); }
const en = require('../src/i18n/en.js');
const missing = [...keys.keys()].filter((k) => !(k in en));
const unused = Object.keys(en).filter((k) => !keys.has(k));
console.log(`${keys.size} teks ditemukan, ${missing.length} belum diterjemahkan, ${unused.length} entri kamus tak terpakai.`);
missing.forEach((k) => console.log('  - ' + JSON.stringify(k) + '   (' + keys.get(k) + ')'));
process.exit(missing.length ? 1 : 0);
