const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

// Postgres returns NUMERIC as text; the website expects numbers.
types.setTypeParser(types.builtins.NUMERIC, Number);

// Which columns each table accepts from the website, and which one(s) identify a record.
const TABLES = {
  history: { key: ['id', 'type'], columns: ['id', 'type', 'date', 'amount', 'customerName', 'data'] },
  ca_bills: {
    key: ['id'],
    columns: ['id', 'type', 'month', 'gstin', 'name', 'invoiceNo', 'date', 'hsn', 'rate', 'taxableValue', 'cgst', 'sgst', 'igst', 'totalValue'],
  },
  links: { key: ['id'], columns: ['id', 'name', 'detail', 'url', 'username', 'password'] },
  notes: { key: ['id'], columns: ['id', 'title', 'body', 'person', 'amount', 'day'] },
  rates: { key: ['id'], columns: ['id', 'card', 'name', 'city'] },
  ecom_bills: {
    key: ['id'],
    columns: ['id', 'platform', 'beneficiaryName', 'monthOfSupply', 'buyerInvoiceId', 'orderId', 'hsnCode', 'quantity', 'usualPrice', 'rate', 'cgst', 'sgst', 'igst', 'total', 'state'],
  },
};

const NUMBERS = new Set(['amount', 'rate', 'taxableValue', 'cgst', 'sgst', 'igst', 'totalValue', 'quantity', 'usualPrice', 'total', 'city']);

// Blue Star's printed room AC charges for the city. Used once, to fill the rate card when its table is first made.
const FIRST_AC_RATES = [
  ['Site Inspection', 400],
  ['Installation / Re-installation - Window AC / Portable AC', 650],
  ['Dismantling charges - Window AC / Portable AC', 475],
  ['Installation / Re-installation - Split AC (Fixed Speed / Inverter)', 1500],
  ['Dismantling charges - Split AC / Inverter AC', 750],
  ['Installation / Re-installation - Cassette AC / Vertical (Tower) AC / Floor Standing AC', 3000],
  ['Dismantling of Cassette AC / Vertical (Tower) AC / Floor Standing AC', 950],
  ['Additional Copper Piping provided by customer per RMT (labour only)', 200],
  ['Nitrogen Flushing / Nitrogen Pressure Testing of already installed Copper Piping', 600],
  ['Additional Copper Pipe with insulation per RMT', 950],
  ['Additional Drain Pipe (PVC) 1" Insulated Wire Mesh per RMT', 105],
  ['4 Core Wire 1.5 sq. mm Interconnecting Cable IDU - ODU per RMT', 150],
  ['3 Core Wire 2.5 sq. mm for power supply per RMT', 125],
  ['Supply and installation of ODU Stand', 845],
  ['Installation of ODU Stand (labour only)', 300],
];
const firstRates = FIRST_AC_RATES.map(([name, city], i) => `('ac-${String(i + 1).padStart(2, '0')}', 'ac', '${name}', ${city})`).join(',\n        ');

// Row level security is on with no policies: Supabase's public API cannot read these tables, only this server can.
const SCHEMA = `
  create table if not exists history (
    id text not null, type text not null, date text, amount numeric, "customerName" text, data jsonb,
    "createdAt" timestamptz not null default now(), primary key (id, type)
  );
  create table if not exists ca_bills (
    id text primary key, type text not null, month text, gstin text, name text, "invoiceNo" text, date text, hsn text,
    rate numeric, "taxableValue" numeric, cgst numeric, sgst numeric, igst numeric, "totalValue" numeric,
    "createdAt" timestamptz not null default now()
  );
  create table if not exists ecom_bills (
    id text primary key, platform text not null, "beneficiaryName" text, "monthOfSupply" text, "buyerInvoiceId" text,
    "orderId" text, "hsnCode" text, quantity numeric, "usualPrice" numeric, rate numeric, cgst numeric, sgst numeric,
    igst numeric, total numeric, state text, "createdAt" timestamptz not null default now()
  );
  create table if not exists links (
    id text primary key, name text not null, detail text, url text not null, username text, password text,
    "createdAt" timestamptz not null default now()
  );
  create table if not exists notes (
    id text primary key, title text not null, body text, person text, amount numeric, day text,
    "createdAt" timestamptz not null default now()
  );
  do $$ begin
    if to_regclass('rates') is null then
      create table rates (
        id text primary key, card text not null, name text not null, city numeric,
        "createdAt" timestamptz not null default now()
      );
      insert into rates (id, card, name, city) values
        ${firstRates};
    end if;
  end $$;
  create table if not exists drafts (key text primary key, data jsonb);
  alter table history enable row level security;
  alter table ca_bills enable row level security;
  alter table ecom_bills enable row level security;
  alter table links enable row level security;
  alter table notes enable row level security;
  alter table rates enable row level security;
  alter table drafts enable row level security;
`;

// Making the tables locks them, so it is done only when they have changed, not each time a new copy of the server starts.
// Sent as one query, so Postgres keeps all of it or none of it. The lock makes copies that start together wait for each other.
async function prepareTables(db, schema) {
  const version = crypto.createHash('sha256').update(schema).digest('hex');
  const current = await db.query(`select data from drafts where key = 'schema_version'`)
    .then(({ rows }) => rows[0]?.data === version, err => { if (err.code === '42P01') return false; throw err; }); // 42P01: no table yet
  if (current) return;
  await db.query(`select pg_advisory_xact_lock(5173); ${schema}
    insert into drafts (key, data) values ('schema_version', '"${version}"') on conflict (key) do update set data = excluded.data`);
}

function sslFor(url) {
  if (['localhost', '127.0.0.1'].includes(new URL(url).hostname)) return false;
  // Supabase's public certificate proves that this really is Supabase, so nobody in between can read the password or data.
  return { ca: fs.readFileSync(process.env.SUPABASE_CA_FILE || path.join(__dirname, 'supabase-ca.crt'), 'utf8') };
}

function createPool(address) {
  const hosted = Boolean(process.env.VERCEL);
  // Vercel runs many short-lived copies, so there it uses Supabase's shared (transaction) pooler on port 6543.
  const url = hosted ? address.replace(/(\.pooler\.supabase\.com):5432/, '$1:6543') : address;
  const pool = new Pool({
    connectionString: url,
    ssl: sslFor(url),
    max: 5,
    connectionTimeoutMillis: 10000,
    query_timeout: 15000, // a stuck question to the database is given up instead of blocking everyone else
    // Opening a connection to Supabase takes about a second, so keep them open between requests.
    idleTimeoutMillis: hosted ? 10 * 1000 : 10 * 60 * 1000,
    keepAlive: true,
  });
  // Without this, an idle connection closed by Supabase would stop the whole server.
  pool.on('error', err => console.error('Database connection lost:', err.message));

  // Tries once more when the network drops. Safe because every statement this server runs can be repeated.
  const query = async (...args) => {
    try {
      return await pool.query(...args);
    } catch (err) {
      const fromPostgres = /^[0-9A-Z]{5}$/.test(err.code || '') && err.severity;
      if (fromPostgres || err.message === 'Query read timeout') throw err;
      return pool.query(...args);
    }
  };
  return { query, connect: () => pool.connect() };
}

const toColumn = (name, value) => {
  if (value === undefined || value === null) return null;
  if (name === 'data') return JSON.stringify(value);
  if (!NUMBERS.has(name)) return String(value);
  if (value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) throw Object.assign(new Error(`${name} must be a number.`), { status: 400 });
  return number;
};

// Creates the record, or updates only the given fields if it exists.
async function saveRecord(db, table, record) {
  const { key, columns } = TABLES[table];
  const names = columns.filter(c => record[c] !== undefined);
  const values = names.map(c => toColumn(c, record[c]));
  const quoted = names.map(n => `"${n}"`);
  const updates = names.filter(n => n !== 'id').map(n => `"${n}" = excluded."${n}"`);
  const { rows } = await db.query(
    `insert into ${table} (${quoted.join(', ')}) values (${quoted.map((_, i) => `$${i + 1}`).join(', ')})
     on conflict (${key.map(k => `"${k}"`).join(', ')}) do update set ${updates.join(', ')} returning *`,
    values
  );
  return rows[0];
}

module.exports = { SCHEMA, createPool, prepareTables, saveRecord };
