import { useState } from 'react';
import { Copy, ExternalLink, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { BUSINESS } from '../business';
import RateLists from '../components/RateLists';
import { Button, Confirm, Empty, Field, Modal, PageHeader } from '../components/ui';
import { RATE_GST, showRate, withGst } from '../lib/rates';

function RatePanel({ rate, card, onSave, onClose }) {
  const [form, setForm] = useState(() => ({ name: '', ...rate, city: rate?.city ?? '' }));
  const [busy, setBusy] = useState(false);
  const bind = field => ({ value: form[field], onChange: e => setForm(f => ({ ...f, [field]: e.target.value })) });

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    const saved = await onSave({ id: rate?.id || crypto.randomUUID(), card: card.key, name: form.name.trim(), city: form.city });
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Modal kind="panel" title={`${rate ? 'Edit' : 'Add'} rate`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="rate-form" disabled={busy}>{busy ? 'Saving…' : rate ? 'Save changes' : 'Add rate'}</Button></>}>
      <form id="rate-form" className="fields" onSubmit={submit}>
        <Field label="Work" className="wide" required pattern=".*\S.*" {...bind('name')} />
        <Field label="Charge before GST (₹)" className="wide" type="number" min="0" step="0.01" required {...bind('city')} />
        <p className="wide total-line"><span>{`GST ${RATE_GST}% ${showRate(withGst(form.city).gst)}`}</span><strong>{`Total ${showRate(withGst(form.city).total)}`}</strong></p>
      </form>
    </Modal>
  );
}

function ShareRates({ notify }) {
  const link = `${window.location.origin}/rates.html`;
  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const message = `${BUSINESS.displayName} rate card. This link always shows the latest rates:\n${link}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      notify('Link copied.');
    } catch {
      notify('The link was not copied. Select it and copy it yourself.', 'error');
    }
  };
  return (
    <section className="card">
      <h2>Link for technicians</h2>
      <p className="share-link">{link}</p>
      <div className="actions">
        <Button variant="primary" icon={MessageCircle} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Send on WhatsApp</Button>
        <Button icon={Copy} onClick={copy}>Copy link</Button>
        <Button icon={ExternalLink} href={link} target="_blank" rel="noreferrer">Open</Button>
      </div>
      <p className={`note ${local ? 'note-warning' : ''}`}>{local
        ? 'This link works only on this computer. Open your online website to get the link for technicians.'
        : 'Anyone with this link can read the rates without signing in. They cannot change them or see anything else. Technicians also have the rate card inside their own attendance link.'}</p>
    </section>
  );
}

// Without a card, this is the sharing page with all the rates. With one, it is that card's list to edit.
export default function RateCard({ card, rates, onSave, onDelete, notify }) {
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);

  if (!card) {
    return (
      <>
        <PageHeader title="Rate card" description="One link for technicians, always up to date" />
        <ShareRates notify={notify} />
        {rates && <RateLists rates={rates} />}
      </>
    );
  }

  const shown = (rates || []).filter(r => r.card === card.key);
  return (
    <>
      <PageHeader title={card.title} description="Changes show on the technicians' link by themselves">
        <Button href="#rate-card">Share link</Button>
        <Button variant="primary" icon={Plus} onClick={() => setPanel({})} disabled={!rates}>Add rate</Button>
      </PageHeader>
      <section className="card">
        {shown.length ? (
          <div className="table-wrap">
            <table className="stack rates">
              <thead><tr><th>Work</th><th className="num">Charge</th><th className="num">GST {RATE_GST}%</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.id}>
                    <td className="wide"><strong>{r.name}</strong></td>
                    <td data-label="Charge" className="num">{showRate(r.city)}</td>
                    <td data-label={`GST ${RATE_GST}%`} className="num">{showRate(withGst(r.city).gst)}</td>
                    <td data-label="Total" className="num"><strong>{showRate(withGst(r.city).total)}</strong></td>
                    <td className="row-actions">
                      <button type="button" className="icon-btn" aria-label={`Edit ${r.name}`} onClick={() => setPanel({ rate: r })}><Pencil size={18} /></button>
                      <button type="button" className="icon-btn danger" aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2 size={18} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : rates ? <Empty title={`No ${card.title} yet`}><p>Add a rate to show it on the technicians' link.</p></Empty> : <p className="muted">Loading rates…</p>}
      </section>
      {panel && <RatePanel rate={panel.rate} card={card} onSave={onSave} onClose={() => setPanel(null)} />}
      {deleting && <Confirm danger title="Delete this rate?" action="Delete rate" message={`"${deleting.name}" will be removed from the rate card and the technicians' link. This cannot be undone.`} onConfirm={() => onDelete(deleting.id)} onClose={() => setDeleting(null)} />}
    </>
  );
}
