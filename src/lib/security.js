const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'));
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- CSRF (token per sesi; dibaca dari query, header, atau body) ----------
function csrfToken(req) {
  if (!req.session) return '';
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}
function csrfCheck(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const sent = req.query._csrf || req.get('x-csrf-token') || (req.body && req.body._csrf);
  const want = req.session && req.session.csrf;
  if (want && sent && sent.length === want.length &&
      crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(want))) return next();
  discardUploads(req);
  res.status(403);
  return res.render('error', { code: 403, message: 'Sesi formulir tidak valid atau kedaluwarsa. Muat ulang halaman lalu coba lagi.' });
}

// ---------- Upload ----------
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const FILE_EXT = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip', '.svg', '.png', '.jpg', '.jpeg'];
const SUBMISSION_EXT = ['.pdf', '.doc', '.docx'];

const MAGIC = {
  '.pdf': [Buffer.from('%PDF')],
  '.png': [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  '.jpg': [Buffer.from([0xff, 0xd8, 0xff])],
  '.jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
  '.gif': [Buffer.from('GIF8')],
  '.webp': [Buffer.from('RIFF')],
  '.docx': [Buffer.from('PK')], '.xlsx': [Buffer.from('PK')], '.pptx': [Buffer.from('PK')], '.zip': [Buffer.from('PK')],
  '.doc': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])], '.xls': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
  '.ppt': [Buffer.from([0xd0, 0xcf, 0x11, 0xe0])],
};

function magicOk(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.svg') {
    const head = fs.readFileSync(file.path, { encoding: 'utf8', flag: 'r' }).slice(0, 2048).toLowerCase();
    return head.includes('<svg') && !/<script|onload=|javascript:/i.test(fs.readFileSync(file.path, 'utf8'));
  }
  const sigs = MAGIC[ext];
  if (!sigs) return false;
  const fd = fs.openSync(file.path, 'r');
  const buf = Buffer.alloc(8);
  fs.readSync(fd, buf, 0, 8, 0);
  fs.closeSync(fd);
  return sigs.some((s) => buf.subarray(0, s.length).equals(s));
}

function makeUploader(allowed, maxMb) {
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        const dir = path.join(UPLOAD_DIR, String(new Date().getFullYear()));
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
      },
    }),
    limits: { fileSize: maxMb * 1024 * 1024, files: 10 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (!allowed.includes(ext)) return cb(new Error(`Jenis berkas ${ext || ''} tidak diizinkan`));
      cb(null, true);
    },
  });
}

const adminUpload = makeUploader(Array.from(new Set([...IMAGE_EXT, ...FILE_EXT])), 20);
const submissionUpload = makeUploader(SUBMISSION_EXT, 10);

function toPublicPath(file) {
  return '/uploads/' + path.relative(UPLOAD_DIR, file.path).split(path.sep).join('/');
}
function removeUploaded(publicPath) {
  if (!publicPath || !publicPath.startsWith('/uploads/')) return;
  const abs = path.resolve(UPLOAD_DIR, publicPath.slice('/uploads/'.length));
  if (abs.startsWith(UPLOAD_DIR + path.sep)) fs.unlink(abs, () => {});
}
function discardUploads(req) {
  [].concat(req.files || [], req.file || []).forEach((f) => f && f.path && fs.unlink(f.path, () => {}));
}

// Bungkus multer agar kesalahan upload tampil sebagai pesan, bukan crash
function runUpload(handler) {
  return (req, res, next) => handler(req, res, (err) => {
    if (!err) return next();
    req.uploadError = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran berkas melebihi batas.' : err.message;
    next();
  });
}

module.exports = {
  UPLOAD_DIR, csrfToken, csrfCheck, adminUpload, submissionUpload, magicOk, toPublicPath, removeUploaded,
  discardUploads, runUpload, IMAGE_EXT, FILE_EXT,
};
