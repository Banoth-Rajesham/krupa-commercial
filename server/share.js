const crypto = require('crypto');

// A quotation's own secret link, for the customer. It gives only the finished PDF, so the stamp picture stays behind the sign-in.
// "version" is when the quotation was last edited. A PDF older than the saved quotation is never given to the customer.
// These are not in the backup, because the PDFs are big and sharing the quotation again makes a new link.
const SHARE_SCHEMA = `
  create table if not exists quotation_links (
    id text primary key, token text not null unique, version text not null, pdf bytea not null,
    "createdAt" timestamptz not null default now()
  );
  alter table quotation_links enable row level security;
`;

const FROM_LINK = `from quotation_links l join history h on h.id = l.id and h.type = 'Quotation' and coalesce(h.data->>'editedAt', '') = l.version
  where l.token = $1`;
const GONE = { error: 'This quotation is not available. Ask us for a new link.' };

function sharing(getDb) {
  const query = async (...args) => (await getDb().query(...args)).rows;

  // ---- Without signing in ----
  const details = async (req, res) => {
    const [quotation] = await query(
      `select h.id, h."customerName", h.date, h.amount, h.data->>'validUntil' as "validUntil" ${FROM_LINK}`, [req.params.token]);
    return quotation ? res.json(quotation) : res.status(404).json(GONE);
  };

  const pdf = async (req, res) => {
    const [found] = await query(`select l.id, l.pdf ${FROM_LINK}`, [req.params.token]);
    if (!found) return res.status(404).json(GONE);
    return res.attachment(`Quotation-${found.id.replace(/[^\w.-]/g, '-')}.pdf`).type('application/pdf').send(found.pdf);
  };

  // ---- Only for the signed-in office ----
  // Sharing again keeps the same link and replaces its PDF.
  const share = async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'The PDF could not be read.' });
    const [link] = await query(
      `insert into quotation_links (id, token, version, pdf) select id, $2, $3, $4 from history where type = 'Quotation' and id = $1
       on conflict (id) do update set version = excluded.version, pdf = excluded.pdf returning token`,
      [req.params.id, crypto.randomBytes(16).toString('hex'), String(req.query.version ?? ''), req.body]
    );
    return link ? res.json(link) : res.status(404).json({ error: 'Save the quotation first.' });
  };

  // Numbers are used again after deleting, so an old link must never open the next quotation with that number.
  const forget = id => query('delete from quotation_links where id = $1', [id]);

  return { details, pdf, share, forget };
}

module.exports = { SHARE_SCHEMA, sharing };
