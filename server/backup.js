const crypto = require('crypto');

// Google Drive asks for a copy of all records with its own key (BACKUP_KEY). See backup/google-drive.gs and server/restore.js.
const TABLES = {
  history: 'id, type', ca_bills: 'id', ecom_bills: 'id', links: 'id', notes: 'id', rates: 'id',
  technicians: 'id', attendance: 'id', holidays: 'day', drafts: 'key',
};
const PART = 200; // rows in one answer, because Vercel limits how big an answer can be

const digest = text => crypto.createHash('sha256').update(text).digest();

function allowed(req) {
  const key = process.env.BACKUP_KEY || '';
  const given = String(req.headers.authorization || '').replace(/^Bearer /, '');
  return key.length >= 32 && crypto.timingSafeEqual(digest(given), digest(key));
}

const backup = getDb => async (req, res) => {
  if (!allowed(req)) return res.status(401).json({ error: 'The backup key is not correct.' });
  const { table } = req.query;
  if (table === undefined) return res.json({ tables: Object.keys(TABLES) });
  const from = Number(req.query.from ?? 0);
  if (typeof table !== 'string' || !Object.hasOwn(TABLES, table) || !Number.isSafeInteger(from) || from < 0) return res.status(400).json({ error: 'This backup request is not correct.' });
  // Check-in photos are big and are deleted after 60 days anyway, so they are left out.
  const { rows } = await getDb().query(`select to_jsonb(t) - 'photo' as record from ${table} t order by ${TABLES[table]} limit $1 offset $2`, [PART + 1, from]);
  return res.json({ rows: rows.slice(0, PART).map(r => r.record), next: rows.length > PART ? from + PART : null });
};

module.exports = { TABLES, backup };
