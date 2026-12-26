const crypto = require('crypto');

// One shared password (APP_PASSWORD) protects the app. Signing in sets a signed cookie that scripts cannot read.
const COOKIE = 'krupa_session';
const DAYS = 30;
const MAX_TRIES = 5;
const hosted = Boolean(process.env.VERCEL);
const password = process.env.APP_PASSWORD || '';

const LOGIN_SCHEMA = `
  create table if not exists login_failures (address text not null, at timestamptz not null default now());
  create index if not exists login_failures_address_at on login_failures (address, at);
  alter table login_failures enable row level security;
`;

const digest = text => crypto.createHash('sha256').update(text).digest();
const equal = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

// The key comes from the password, so changing the password signs everyone out.
let key;
const sign = text => {
  key ??= crypto.scryptSync(password, 'krupa-session', 32);
  return crypto.createHmac('sha256', key).update(text).digest('hex');
};

function hasSession(req) {
  const cookie = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`));
  const [expires, signature] = (cookie?.slice(COOKIE.length + 1) || '').split('.');
  return Boolean(signature) && Number(expires) > Date.now() && equal(signature, sign(expires));
}

const setCookie = (res, value, seconds) =>
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${seconds}${hosted ? '; Secure' : ''}`);

// Online, the app stays closed until a strong enough password is set. On your own computer it is optional.
const setupProblem = () => {
  if (hosted && !password) return 'APP_PASSWORD is not set in Vercel.';
  if (password && password.length < 12) return 'APP_PASSWORD must have at least 12 characters.';
  return '';
};

function requireSetup(req, res, next) {
  const problem = setupProblem();
  return problem ? res.status(503).json({ error: problem }) : next();
}

function requireLogin(req, res, next) {
  if (!password || hasSession(req)) return next();
  return res.status(401).json({ error: 'Sign in to continue.' });
}

const login = getDb => async (req, res) => {
  const db = getDb();
  // Vercel sets x-real-ip itself, so a visitor cannot fake it there.
  const address = String((hosted && req.headers['x-real-ip']) || req.socket.remoteAddress || 'unknown');
  await db.query(`delete from login_failures where at < now() - interval '15 minutes'`);
  // Count the attempt before checking it, so many guesses sent at once cannot slip through.
  await db.query('insert into login_failures (address) values ($1)', [address]);
  const { rows } = await db.query('select count(*)::int as tries from login_failures where address = $1', [address]);
  if (rows[0].tries > MAX_TRIES) return res.status(429).json({ error: 'Too many wrong passwords. Try again in 15 minutes.' });
  if (!password || !equal(String(req.body?.password ?? ''), password)) return res.status(401).json({ error: 'That password is not correct.' });
  await db.query('delete from login_failures where address = $1', [address]);
  const expires = String(Date.now() + DAYS * 86400000);
  setCookie(res, `${expires}.${sign(expires)}`, DAYS * 86400);
  return res.json({ ok: true });
};

const logout = (req, res) => {
  setCookie(res, '', 0);
  res.json({ ok: true });
};

module.exports = { LOGIN_SCHEMA, requireSetup, requireLogin, login, logout };
