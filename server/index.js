const fs = require('fs');
const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const { SCHEMA, createPool, prepareTables, saveRecord } = require('./db');
const { LOGIN_SCHEMA, requireSetup, requireLogin, login, logout } = require('./auth');
const { ATTENDANCE_SCHEMA, attendance } = require('./attendance');
const { SHARE_SCHEMA, sharing } = require('./share');

const { backup } = require('./backup');

const app = express();
const PORT = process.env.PORT || 5000;
const DATABASE_URL = process.env.DATABASE_URL;

app.disable('x-powered-by');
// Other websites may not change anything here, even while this server runs without a password on your own computer.
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Not allowed.' });
  return next();
});
app.use(express.json({ limit: '4mb' }));
app.use('/api', (req, res, next) => {
  // On your own computer there is no password, so only pages opened from this computer may use the server.
  if (!process.env.VERCEL && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return res.status(403).json({ error: 'Not allowed.' });
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  next();
}, requireSetup);

let pool = null;
let ready = null;

// Creates any missing tables, once. If Supabase was unreachable, the next request tries again.
function connect() {
  ready ??= (async () => {
    if (!DATABASE_URL) throw new Error('DATABASE_URL is missing from server/.env.');
    pool ??= createPool(DATABASE_URL);
    await prepareTables(pool, SCHEMA + LOGIN_SCHEMA + ATTENDANCE_SCHEMA + SHARE_SCHEMA);
    console.log('Supabase connected.');
  })().catch(err => { ready = null; throw err; });
  return ready;
}

const unavailable = err => {
  console.error('Database error:', err.message);
  return { error: DATABASE_URL ? 'Supabase cannot be reached. Check the project is not paused and DATABASE_URL is correct.' : err.message };
};

app.get('/', (req, res) => {
  res.send('GST Invoice API is running...');
});

app.get('/api/health', async (req, res) => {
  try {
    await connect();
    await pool.query('select 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'unavailable', database: 'disconnected', ...unavailable(err) });
  }
});

app.use('/api', async (req, res, next) => {
  try {
    await connect();
    next();
  } catch (err) {
    res.status(503).json(unavailable(err));
  }
});

app.post('/api/login', login(() => pool));
app.post('/api/logout', logout);
// Technicians use these without signing in: they read the rate card, and check in with the secret code in their own link.
app.get('/api/rates', async (req, res) => {
  const { rows } = await pool.query('select id, card, name, city from rates order by "createdAt", id');
  // Vercel answers the technicians' page from its own copy for 30 seconds, so many visitors do not reach the database.
  if (req.query.view === 'public') res.set('Cache-Control', 'public, max-age=0, s-maxage=30');
  res.json(rows);
});
const staff = attendance(() => pool);
app.post('/api/attendance/open', staff.open);
app.post('/api/attendance/place', staff.place);
app.post('/api/attendance/check-in', staff.checkIn);
// Customers open their quotation with the secret code in its link.
const shared = sharing(() => pool);
app.get('/api/shared/:token', shared.details);
app.get('/api/shared/:token/pdf', shared.pdf);
app.get('/api/backup', backup(() => pool)); // checks its own key
app.use('/api', requireLogin); // everything below needs a signed-in user

const list = (table, order) => async (req, res) => {
  const { rows } = await pool.query(`select * from ${table} order by "createdAt" ${order}, id ${order}`);
  res.json(rows);
};
const save = table => async (req, res) => {
  res.json(await saveRecord(pool, table, { ...req.body, id: req.params.id }));
};
const remove = table => async (req, res) => {
  await pool.query(`delete from ${table} where id = $1`, [req.params.id]);
  res.json({ message: 'Deleted successfully' });
};

app.get('/api/history', list('history', 'desc'));
app.put('/api/history/:id', save('history'));
// A quotation and an invoice can have the same number, so the type is needed too.
app.delete('/api/history/:type/:id', async (req, res) => {
  if (req.params.type === 'Quotation') await shared.forget(req.params.id);
  await pool.query('delete from history where type = $1 and id = $2', [req.params.type, req.params.id]);
  res.json({ message: 'Deleted successfully' });
});

app.put('/api/quotations/:id/link', express.raw({ type: 'application/pdf', limit: '4mb' }), shared.share);

app.get('/api/cabills', list('ca_bills', 'asc'));
app.put('/api/cabills/:id', save('ca_bills'));
app.delete('/api/cabills/:id', remove('ca_bills'));

app.get('/api/ecombills', list('ecom_bills', 'asc'));
app.put('/api/ecombills/:id', save('ecom_bills'));
app.delete('/api/ecombills/:id', remove('ecom_bills'));

app.get('/api/links', list('links', 'asc'));
app.put('/api/links/:id', save('links'));
app.delete('/api/links/:id', remove('links'));

app.get('/api/notes', list('notes', 'desc'));
app.put('/api/notes/:id', save('notes'));
app.delete('/api/notes/:id', remove('notes'));

app.put('/api/rates/:id', save('rates'));
app.delete('/api/rates/:id', remove('rates'));

app.get('/api/attendance/team', staff.team);
app.get('/api/attendance', staff.month);
app.get('/api/attendance/:id/photo', staff.photo);
app.put('/api/attendance/:id/:day', staff.markPresent);
app.delete('/api/attendance/:id/:day', staff.undoPresent);
app.put('/api/technicians/:id', staff.saveTechnician);
app.put('/api/technicians/:id/outside', staff.allowOutside);
app.put('/api/technicians/:id/salary', staff.saveSalary);
app.delete('/api/technicians/:id', staff.removeTechnician);
app.put('/api/office', staff.saveOffice);
app.put('/api/attendance/rules', staff.saveRules);
app.put('/api/holidays/:day', staff.saveHoliday);
app.delete('/api/holidays/:day', staff.removeHoliday);

app.get('/api/stamp', (req, res) => {
  res.type('png').send(fs.readFileSync(path.join(__dirname, 'private', 'stamp_sig.png')));
});

app.get('/api/draft', async (req, res) => {
  const { rows } = await pool.query(`select data from drafts where key = 'invoice_draft'`);
  res.json(rows[0]?.data ?? null);
});
app.post('/api/draft', async (req, res) => {
  if (!Array.isArray(req.body?.items)) return res.status(400).json({ error: 'The draft is not complete.' });
  await pool.query(
    `insert into drafts (key, data) values ('invoice_draft', $1) on conflict (key) do update set data = excluded.data`,
    [JSON.stringify(req.body)]
  );
  return res.json({ message: 'Draft saved' });
});

// The last GST status someone looked up and saved on the Settings page
app.get('/api/gst-status', async (req, res) => {
  const { rows } = await pool.query(`select data from drafts where key = 'gst_status'`);
  res.json(rows[0]?.data ?? null);
});
app.put('/api/gst-status', async (req, res) => {
  const { gstin, status, checked } = req.body ?? {};
  if (!/^[0-9A-Z]{15}$/.test(gstin) || !['Active', 'Suspended', 'Cancelled'].includes(status) || !/^\d{2}-\d{2}-\d{4}$/.test(checked)) {
    return res.status(400).json({ error: 'The GST status is not complete.' });
  }
  const { rows } = await pool.query(
    `insert into drafts (key, data) values ('gst_status', $1) on conflict (key) do update set data = excluded.data returning data`,
    [JSON.stringify({ gstin, status, checked })]
  );
  res.json(rows[0].data);
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(`${req.method} ${req.path} failed:`, err.message);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'The database could not complete this request.' });
});

// On Vercel the app is only exported. Run directly, it listens on this computer only, not on the network.
if (require.main === module) {
  app.listen(PORT, '127.0.0.1', err => {
    if (err) {
      console.error(err.code === 'EADDRINUSE'
        ? `Port ${PORT} is already in use. Another copy of the backend is running; stop it first.`
        : `The server could not start: ${err.message}`);
      process.exit(1);
    }
    console.log(`Server is running on port ${PORT}`);
    connect().catch(err => console.error('Supabase connection failed:', err.message));
  });
}

module.exports = app;
