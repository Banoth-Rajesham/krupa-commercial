// Puts a backup from Google Drive into a new, empty database: node server/restore.js "krupa-backup.json"
// DATABASE_URL in server/.env must already be the address of the new database.
const fs = require('fs');
const path = require('path');
const { SCHEMA, createPool, prepareTables } = require('./db');
const { LOGIN_SCHEMA } = require('./auth');
const { ATTENDANCE_SCHEMA } = require('./attendance');
const { SHARE_SCHEMA } = require('./share');
const { TABLES } = require('./backup');

const quote = name => `"${name.replaceAll('"', '""')}"`;
const FILLED_BY_ITSELF = ['rates', 'drafts']; // a new database already has something in these

// All of it is put back, or none of it.
async function restore(db, tables) {
  const names = Object.keys(TABLES);
  if (!names.every(name => Array.isArray(tables?.[name]))) throw new Error('This file is not a complete backup.');
  const counts = {};
  await db.query('begin');
  try {
    for (const name of names.filter(n => !FILLED_BY_ITSELF.includes(n))) {
      if ((await db.query(`select 1 from ${name} limit 1`)).rows.length) throw new Error(`This database already has records in ${name}. Nothing was changed.`);
    }
    await db.query('delete from rates');
    await db.query(`delete from drafts where key <> 'schema_version'`);
    for (const name of names) {
      const rows = name === 'drafts' ? tables[name].filter(r => r.key !== 'schema_version') : tables[name];
      counts[name] = rows.length;
      for (let i = 0; i < rows.length; i += 500) {
        const columns = Object.keys(rows[0]).map(quote).join(', ');
        await db.query(`insert into ${name} (${columns}) select ${columns} from jsonb_populate_recordset(null::${name}, $1::jsonb)`, [JSON.stringify(rows.slice(i, i + 500))]);
      }
    }
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
  return counts;
}

async function main(file) {
  if (!file) throw new Error('Give the backup file: node server/restore.js "file.json"');
  const { tables } = JSON.parse(fs.readFileSync(file, 'utf8'));
  require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
  const pool = createPool(process.env.DATABASE_URL);
  await prepareTables(pool, SCHEMA + LOGIN_SCHEMA + ATTENDANCE_SCHEMA + SHARE_SCHEMA);
  console.log('Records put back:', await restore(await pool.connect(), tables));
}

if (require.main === module) main(process.argv[2]).then(() => process.exit(0), err => { console.error(err.message); process.exit(1); });

module.exports = { restore };
