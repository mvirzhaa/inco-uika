#!/usr/bin/env node
// Pakai: ADMIN_PASSWORD='...' node scripts/create-admin.js email@kampus.ac.id "Nama" [superadmin|editor]
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/db');
(async () => {
  const [email, name, role = 'editor'] = process.argv.slice(2);
  const pw = process.env.ADMIN_PASSWORD;
  if (!email || !name || !pw || pw.length < 10 || !['superadmin', 'editor'].includes(role)) { console.error('Pakai: ADMIN_PASSWORD=<min 10 karakter> node scripts/create-admin.js email "Nama" [superadmin|editor]'); process.exit(1); }
  await db.query(`INSERT INTO users(name,email,password_hash,role) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, active=true, failed_logins=0, locked_until=NULL`, [name, email.toLowerCase(), await bcrypt.hash(pw, 12), role]);
  console.log('OK:', email, role); await db.pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
