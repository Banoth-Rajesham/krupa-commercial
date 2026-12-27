const crypto = require('crypto');

// Technicians check in from their own private link. The server decides everything: the place, the face and the time.
const DEFAULT_RADIUS = 10; // metres
const WORST_ACCURACY = 50; // a phone reading less exact than this says too little about where the phone is
const SAME_FACE = 0.47; // difference between two faces. In tests the same person stayed below 0.43 and others above 0.53
const PHOTO_DAYS = 60;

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
  alter table technicians enable row level security;
  alter table attendance enable row level security;
`;

const fail = (status, message) => Object.assign(new Error(message), { status });
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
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
  const getOffice = async () => (await query(`select data from drafts where key = 'office'`))[0]?.data ?? null;

  // Everything about the technician comes in one question, because each trip to the database takes time.
  async function findTechnician(req) {
    const [technician] = await query(
      `select t.*, a.at as "checkedInAt", (select data from drafts where key = 'office') as office
       from technicians t left join attendance a on a."technicianId" = t.id and a.day = $2 where t.token = $1`,
      [String(req.body?.token ?? ''), today()]
    );
    if (!technician) throw fail(404, 'This link is not correct. Ask the office for your link.');
    return technician;
  }

  // Refuses anyone who is not at the office, unless the office allowed this technician to check in elsewhere today.
  function checkPlace(technician, { lat, lng, accuracy }) {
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
    res.json({ name: technician.name, checkedInAt: technician.checkedInAt, hasFace: Boolean(technician.face) });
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
  const TECHNICIAN = `id, name, token, face is not null as "hasFace", "outsideOn"`;

  const team = async (req, res) => {
    const [office, technicians] = await Promise.all([getOffice(), query(`select ${TECHNICIAN} from technicians order by name, id`)]);
    res.json({ today: today(), office, technicians });
  };

  const saveTechnician = async (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const face = req.body?.face ?? null;
    if (!name) throw fail(400, 'Enter the name.');
    if (face && !isFace(face)) throw fail(400, 'The face photo could not be read.');
    const [saved] = await query(
      `insert into technicians (id, name, token, face) values ($1, $2, $3, $4)
       on conflict (id) do update set name = excluded.name, face = coalesce(excluded.face, technicians.face) returning ${TECHNICIAN}`,
      [req.params.id, name, crypto.randomBytes(16).toString('hex'), face && JSON.stringify(face)]
    );
    res.json(saved);
  };

  const allowOutside = async (req, res) => {
    const [saved] = await query(`update technicians set "outsideOn" = $2 where id = $1 returning ${TECHNICIAN}`, [req.params.id, req.body?.allowed ? today() : null]);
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

  const month = async (req, res) => {
    if (!/^\d{4}-\d{2}$/.test(req.query.month)) throw fail(400, 'Choose a month.');
    res.json(await query(
      `select id, "technicianId", name, day, at, lat, lng, accuracy, distance, outside, photo is not null as "hasPhoto"
       from attendance where day like $1 order by at`, [`${req.query.month}-%`]
    ));
  };

  const photo = async (req, res) => {
    const [found] = await query('select photo from attendance where id = $1', [req.params.id]);
    if (!found?.photo) throw fail(404, 'This photo is no longer kept.');
    res.type('jpeg').send(Buffer.from(found.photo.split(',')[1], 'base64'));
  };

  return { open, place, checkIn, team, saveTechnician, allowOutside, removeTechnician, saveOffice, month, photo };
}

module.exports = { ATTENDANCE_SCHEMA, attendance };
