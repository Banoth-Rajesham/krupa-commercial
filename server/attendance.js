const crypto = require('crypto');

// Technicians check in from their own private link. The server decides everything: the place, the face and the time.
const DEFAULT_RADIUS = 10; // metres
const WORST_ACCURACY = 50; // a phone reading less exact than this says too little about where the phone is
const SAME_FACE = 0.47; // difference between two faces. In tests the same person stayed below 0.43 and others above 0.53
const PHOTO_DAYS = 60;
const DEFAULT_RULES = { opens: '00:00', closes: '16:00', sundayOff: false, stopped: false };

const ATTENDANCE_SCHEMA = `
  create table if not exists technicians (
    id text primary key, name text not null, token text not null unique, face jsonb, "outsideOn" text,
    "createdAt" timestamptz not null default now()
  );
  create table if not exists attendance (
    id text primary key, "technicianId" text not null, name text not null, day text not null, at timestamptz not null default now(),
    lat numeric, lng numeric, accuracy numeric, distance numeric, outside boolean not null default false, photo text,
    unique ("technicianId", day)
  );
  alter table technicians add column if not exists salaries jsonb not null default '{}';
  alter table technicians add column if not exists designation text not null default '';
  alter table attendance add column if not exists manual boolean not null default false;
  create table if not exists holidays (day text primary key, name text not null);
  alter table holidays enable row level security;
  alter table technicians enable row level security;
  alter table attendance enable row level security;
`;

const fail = (status, message) => Object.assign(new Error(message), { status });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const clock = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
const isClosed = rules => clock() >= rules.closes;
const isTime = time => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const isSunday = day => new Date(`${day}T00:00:00Z`).getUTCDay() === 0;
const isDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day));
const spoken = time => { const [h, m] = time.split(':'); return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`; };
const isFace = face => Array.isArray(face) && face.length === 128 && face.every(Number.isFinite);
const isPlace = ({ lat, lng }) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const faceDistance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));

function metresBetween(a, b) {
  const rad = degrees => degrees * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function attendance(getDb) {
  const query = async (...args) => (await getDb().query(...args)).rows;
  const setting = async key => (await query('select data from drafts where key = $1', [key]))[0]?.data ?? null;
  const getOffice = () => setting('office');
  const getRules = async () => ({ ...DEFAULT_RULES, ...await setting('attendance_rules') });

  // Everything about the technician comes in one question, because each trip to the database takes time.
  async function findTechnician(req) {
    const [technician] = await query(
      `select t.*, a.at as "checkedInAt", a.manual, (select data from drafts where key = 'office') as office,
         (select data from drafts where key = 'attendance_rules') as rules, (select name from holidays where day = $2) as holiday
       from technicians t left join attendance a on a."technicianId" = t.id and a.day = $2 where t.token = $1`,
      [String(req.body?.token ?? ''), today()]
    );
    if (!technician) throw fail(404, 'This link is not correct. Ask the office for your link.');
    return technician;
  }

  // Why nobody can check in now, or nothing when attendance is open.
  function closedReason(technician) {
    const rules = { ...DEFAULT_RULES, ...technician.rules };
    const holiday = technician.holiday || (rules.sundayOff && isSunday(today()) ? 'Sunday' : '');
    if (holiday) return `Today is a holiday (${holiday}). No attendance is needed.`;
    if (isClosed(rules)) return `Attendance closed at ${spoken(rules.closes)}. You are marked absent for today. Tell the office if this is wrong.`;
    if (rules.stopped) return 'The office has stopped attendance for now. Ask the office when it will start again.';
    if (clock() < rules.opens) return `Attendance opens at ${spoken(rules.opens)}. Come back then.`;
    return '';
  }

  // Refuses anyone who is not at the office, unless the office allowed this technician to check in elsewhere today.
  function checkPlace(technician, { lat, lng, accuracy }) {
    const closed = closedReason(technician);
    if (closed) throw fail(403, closed);
    if (!isPlace({ lat, lng }) || !(accuracy >= 0)) throw fail(400, 'Your location could not be read. Turn on Location and try again.');
    const { office } = technician;
    const outside = technician.outsideOn === today();
    const distance = office ? metresBetween(office, { lat, lng }) : null;
    if (outside) return { distance, outside: !office || distance > office.radius };
    if (!office) throw fail(409, 'The office location is not set yet. Tell the office.');
    if (accuracy > WORST_ACCURACY) throw fail(403, `Your phone's location is not exact enough (about ${Math.round(accuracy)} m). Turn on precise location, stand near a door or window and try again.`);
    if (distance > office.radius) throw fail(403, `You are about ${Math.round(distance)} m from the office. Attendance opens within ${office.radius} m.`);
    return { distance, outside: false };
  }

  const open = async (req, res) => {
    const technician = await findTechnician(req);
    res.json({ name: technician.name, designation: technician.designation, checkedInAt: technician.checkedInAt, byOffice: Boolean(technician.manual), hasFace: Boolean(technician.face), closed: closedReason(technician) });
  };

  const place = async (req, res) => {
    checkPlace(await findTechnician(req), req.body);
    res.json({ ok: true });
  };

  const checkIn = async (req, res) => {
    const technician = await findTechnician(req);
    if (technician.checkedInAt) return res.json({ checkedInAt: technician.checkedInAt });
    const { lat, lng, accuracy, face, photo } = req.body;
    const { distance, outside } = checkPlace(technician, req.body);
    if (!technician.face) throw fail(409, 'Your face photo is not added yet. Tell the office.');
    if (!isFace(face) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,300000}$/.test(photo)) throw fail(400, 'The photo could not be read. Try again.');
    if (faceDistance(technician.face, face) > SAME_FACE) throw fail(422, `This face does not match ${technician.name}. Face the light, remove your cap or mask and try again.`);
    const [[saved]] = await Promise.all([
      query(
        `insert into attendance (id, "technicianId", name, day, lat, lng, accuracy, distance, outside, photo)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         on conflict ("technicianId", day) do update set day = excluded.day returning at`, // a second try keeps the first time
        [crypto.randomUUID(), technician.id, technician.name, today(), lat, lng, accuracy, distance, outside, photo]
      ),
      query(`update attendance set photo = null where photo is not null and at < now() - interval '${PHOTO_DAYS} days'`),
    ]);
    return res.json({ checkedInAt: saved.at });
  };

  // ---- Below: only for the signed-in office ----
  const TECHNICIAN = `id, name, designation, token, face is not null as "hasFace", "outsideOn", salaries,
    to_char("createdAt" at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as since`;

  const team = async (req, res) => {
    const [office, rules, holidays, technicians] = await Promise.all([
      getOffice(), getRules(), query('select day, name from holidays order by day desc'), query(`select ${TECHNICIAN} from technicians order by name, id`),
    ]);
    res.json({ today: today(), closed: isClosed(rules), office, rules, holidays, technicians });
  };

  const saveTechnician = async (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    // Not sent means no change. An empty one removes it.
    const designation = req.body?.designation === undefined ? null : String(req.body.designation ?? '').trim().slice(0, 60);
    const face = req.body?.face ?? null;
    if (!name) throw fail(400, 'Enter the name.');
    if (face && !isFace(face)) throw fail(400, 'The face photo could not be read.');
    const [saved] = await query(
      `insert into technicians (id, name, token, face, designation) values ($1, $2, $3, $4, coalesce($5, ''))
       on conflict (id) do update set name = excluded.name, face = coalesce(excluded.face, technicians.face),
         designation = coalesce($5, technicians.designation) returning ${TECHNICIAN}`,
      [req.params.id, name, crypto.randomBytes(16).toString('hex'), face && JSON.stringify(face), designation]
    );
    res.json(saved);
  };

  const allowOutside = async (req, res) => {
    const [saved] = await query(`update technicians set "outsideOn" = $2 where id = $1 returning ${TECHNICIAN}`, [req.params.id, req.body?.allowed ? today() : null]);
    if (!saved) throw fail(404, 'This technician was not found.');
    res.json(saved);
  };

  // Kept by month, so a raise counts from this month and earlier months keep the old salary.
  const saveSalary = async (req, res) => {
    const amount = req.body?.salary;
    if (!Number.isFinite(amount) || amount < 0 || amount > 10000000) throw fail(400, 'Enter the monthly salary.');
    const [saved] = await query(
      `update technicians set salaries = salaries || jsonb_build_object($2::text, $3::numeric) where id = $1 returning ${TECHNICIAN}`,
      [req.params.id, today().slice(0, 7), amount]
    );
    if (!saved) throw fail(404, 'This technician was not found.');
    res.json(saved);
  };

  const removeTechnician = async (req, res) => {
    await query('delete from technicians where id = $1', [req.params.id]);
    res.json({ message: 'Deleted successfully' });
  };

  const saveOffice = async (req, res) => {
    const { lat, lng, radius = DEFAULT_RADIUS } = req.body ?? {};
    if (!isPlace({ lat, lng }) || !(radius >= 5 && radius <= 1000)) throw fail(400, 'The office location is not complete.');
    const [saved] = await query(
      `insert into drafts (key, data) values ('office', $1) on conflict (key) do update set data = excluded.data returning data`,
      [JSON.stringify({ lat, lng, radius })]
    );
    res.json(saved.data);
  };

  const saveRules = async (req, res) => {
    // Only what is sent changes, so stopping the links does not touch the times.
    const { opens, closes, sundayOff, stopped } = { ...await getRules(), ...req.body };
    if (!isTime(opens) || !isTime(closes)) throw fail(400, 'Choose the opening and closing time.');
    if (opens >= closes) throw fail(400, 'The closing time must be after the opening time.');
    const rules = { opens, closes, sundayOff: Boolean(sundayOff), stopped: Boolean(stopped) };
    await query(`insert into drafts (key, data) values ('attendance_rules', $1) on conflict (key) do update set data = excluded.data`, [JSON.stringify(rules)]);
    res.json({ rules, closed: isClosed(rules) });
  };

  const saveHoliday = async (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 60);
    if (!isDay(req.params.day) || !name) throw fail(400, 'Choose the date and write the name of the holiday.');
    const [saved] = await query('insert into holidays (day, name) values ($1, $2) on conflict (day) do update set name = excluded.name returning day, name', [req.params.day, name]);
    res.json(saved);
  };

  const removeHoliday = async (req, res) => {
    await query('delete from holidays where day = $1', [req.params.day]);
    res.json({ message: 'Deleted successfully' });
  };

  const RECORD = `id, "technicianId", name, day, at, lat, lng, accuracy, distance, outside, manual, photo is not null as "hasPhoto"`;

  // For someone who came but could not check in. If they did check in, their own check-in is kept.
  const markPresent = async (req, res) => {
    const { id, day } = req.params;
    if (!isDay(day) || day > today()) throw fail(400, 'Choose today or an earlier day.');
    await query(
      `insert into attendance (id, "technicianId", name, day, manual)
       select $1, id, name, $3, true from technicians where id = $2 and to_char("createdAt" at time zone 'Asia/Kolkata', 'YYYY-MM-DD') <= $3
       on conflict ("technicianId", day) do nothing`,
      [crypto.randomUUID(), id, day]
    );
    const [saved] = await query(`select ${RECORD} from attendance where "technicianId" = $1 and day = $2`, [id, day]);
    if (!saved) throw fail(404, 'This technician was not in the team on that day.');
    res.json(saved);
  };

  // Only what the office marked can be undone, never a check-in with a face.
  const undoPresent = async (req, res) => {
    await query('delete from attendance where "technicianId" = $1 and day = $2 and manual', [req.params.id, req.params.day]);
    res.json({ message: 'Deleted successfully' });
  };

  const month = async (req, res) => {
    if (!/^\d{4}-\d{2}$/.test(req.query.month)) throw fail(400, 'Choose a month.');
    res.json(await query(
      `select ${RECORD}
       from attendance where day like $1 order by at`, [`${req.query.month}-%`]
    ));
  };

  const photo = async (req, res) => {
    const [found] = await query('select photo from attendance where id = $1', [req.params.id]);
    if (!found?.photo) throw fail(404, 'This photo is no longer kept.');
    res.type('jpeg').send(Buffer.from(found.photo.split(',')[1], 'base64'));
  };

  return { open, place, checkIn, team, saveTechnician, allowOutside, saveSalary, removeTechnician, saveOffice, saveRules, saveHoliday, removeHoliday, markPresent, undoPresent, month, photo };
}

module.exports = { ATTENDANCE_SCHEMA, attendance };
