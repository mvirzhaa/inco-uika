require('dotenv').config();
const { Pool } = require('pg');

// Bawaan hanya untuk pengembangan lokal; di produksi DATABASE_URL wajib diisi.
if (!process.env.DATABASE_URL && process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL wajib diisi di produksi');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://inco:dev_only_change_me@127.0.0.1:5432/inco',
  max: 10,
});

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  one: async (text, params) => (await pool.query(text, params)).rows[0] || null,
  all: async (text, params) => (await pool.query(text, params)).rows,
};
