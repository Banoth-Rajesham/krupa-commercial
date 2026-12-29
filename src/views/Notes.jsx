import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, User } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { Button, LongList, Confirm, Empty, Field, Modal, PageHeader } from '../components/ui';
import { fromIso, money, toIso, todayStr } from '../lib/gst';

// Suggestions only. Any other title can be typed.
const TITLES = ['Salary given', 'Advance given', 'Payment received', 'Payment made', 'Reminder'];
const unique = list => [...new Set(list.filter(Boolean))];
const newestFirst = (a, b) => (b.day || '').localeCompare(a.day || '') || (b.createdAt || '').localeCompare(a.createdAt || '');

function NotePanel({ note, people, onSave, onClose }) {
  const [start] = useState(() => ({ title: note?.title || '', body: note?.body || '', person: note?.person || '', amount: note?.amount ?? '', day: note ? note.day || '' : toIso(todayStr()) }));
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [leaving, setLeaving] = useState(false);
  const bind = field => ({ value: form[field], onChange: e => { setForm({ ...form, [field]: e.target.value }); setProblem(''); } });
  const close = () => { if (Object.keys(start).some(k => String(form[k]) !== String(start[k]))) setLeaving(true); else onClose(); };

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave({ ...form, id: note?.id || crypto.randomUUID(), title: form.title.trim(), person: form.person.trim() });
      onClose();
    } catch (error) {
      setProblem(`Not saved. ${error.message}`);
      setBusy(false);
    }
  };

  return (
    <Modal kind="panel" title={note ? 'Edit note' : 'New note'} onClose={close}
      footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" type="submit" form="note-form" disabled={busy}>{busy ? 'Saving…' : 'Save note'}</Button></>}>
      <form id="note-form" className="fields" onSubmit={submit}>
        {problem && <p className="wide note note-error" role="alert">{problem}</p>}
        <Field label="Title" className="wide" required pattern=".*\S.*" maxLength="120" list="note-titles" autoComplete="off" placeholder="Salary given" {...bind('title')} />
        <Field label="Note" as="textarea" rows={7} className="wide" maxLength="10000" placeholder="Write anything here" {...bind('body')} />
        <Field label="Person (optional)" maxLength="80" list="note-people" autoComplete="off" {...bind('person')} />
        <Field label="Amount ₹ (optional)" type="number" min="0" max="1000000000" step="0.01" inputMode="decimal" {...bind('amount')} />
        <Field label="Date" type="date" required {...bind('day')} />
        <datalist id="note-titles">{TITLES.map(t => <option key={t} value={t} />)}</datalist>
        <datalist id="note-people">{people.map(p => <option key={p} value={p} />)}</datalist>
      </form>
      {leaving && <Confirm danger title="Close without saving?" action="Close without saving" message="What you wrote in this note will be lost." onConfirm={onClose} onClose={() => setLeaving(false)} />}
    </Modal>
  );
}

export default function Notes({ notify }) {
  const [notes, setNotes] = useState(null);
  const [team, setTeam] = useState([]);
  const [problem, setProblem] = useState('');
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    try {
      setNotes(await apiRequest('notes'));
      setProblem('');
    } catch (error) { setProblem(error.message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request finishes
  useEffect(() => { load(); }, [load]);
  // The names of the technicians, only to suggest them.
  useEffect(() => { apiRequest('attendance/team').then(data => setTeam(data.technicians.map(t => t.name)), () => {}); }, []);

  const save = async note => {
    const saved = await apiRequest(`notes/${note.id}`, jsonRequest('PUT', note));
    setNotes(list => [saved, ...list.filter(n => n.id !== saved.id)]);
    notify('Note saved.');
  };
  const remove = async id => {
    try {
      await apiRequest(`notes/${id}`, { method: 'DELETE' });
      setNotes(list => list.filter(n => n.id !== id));
      notify('Note deleted.');
    } catch (error) { notify(`Not deleted. ${error.message}`, 'error'); }
  };

  // Every word must be found somewhere, so "salary rajesh" finds the salary notes of Rajesh.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (notes || []).filter(n => {
    const text = [n.title, n.body, n.person, n.amount, fromIso(n.day || '')].join(' ').toLowerCase();
    return words.every(w => text.includes(w));
  }).sort(newestFirst);
  const paid = shown.filter(n => Number(n.amount) > 0);

  return (
    <>
      <PageHeader title="Notes" description="Write down anything, such as a salary or advance you gave">
        <Button variant="primary" icon={Plus} onClick={() => setPanel({})} disabled={!notes}>New note</Button>
      </PageHeader>
      {problem && <div className="banner" role="alert"><div><strong>The notes could not be loaded.</strong><p>{problem}</p></div><Button onClick={load}>Try again</Button></div>}
      {notes && (
        <section className="card">
          <div className="toolbar">
            <input type="search" aria-label="Search notes" placeholder="Search by name, title or text" value={query} onChange={e => setQuery(e.target.value)} />
            {paid.length > 0 && <p className="notes-total">{words.length ? 'Total found' : 'Total of all amounts'} <strong>{money(paid.reduce((sum, n) => sum + Number(n.amount), 0))}</strong></p>}
          </div>
          {shown.length ? (
            <LongList key={query} items={shown}>{part => <ul className="notes">
              {part.map(n => (
                <li key={n.id}>
                  <div className="notes-head">
                    <div><h3>{n.title}</h3><span className="sub">{fromIso(n.day || '')}</span></div>
                    <button type="button" className="icon-btn" aria-label={`Edit ${n.title}`} onClick={() => setPanel({ note: n })}><Pencil size={18} /></button>
                    <button type="button" className="icon-btn danger" aria-label={`Delete ${n.title}`} onClick={() => setDeleting(n)}><Trash2 size={18} /></button>
                  </div>
                  {(n.person || Number(n.amount) > 0) && <p className="notes-person">{n.person && <span><User size={16} aria-hidden="true" /> {n.person}</span>}{Number(n.amount) > 0 && <strong>{money(n.amount)}</strong>}</p>}
                  {n.body && <p className="notes-body">{n.body}</p>}
                </li>
              ))}
            </ul>}</LongList>
          ) : <Empty title={notes.length ? `No notes match "${query}"` : 'No notes yet'}>{!notes.length && <p>Write your first one and it will appear here.</p>}</Empty>}
        </section>
      )}
      {panel && <NotePanel note={panel.note} people={unique([...team, ...(notes || []).map(n => n.person)])} onSave={save} onClose={() => setPanel(null)} />}
      {deleting && <Confirm danger title={`Delete "${deleting.title}"?`} action="Delete note" message="This note will be removed for everyone. This cannot be undone." onConfirm={() => remove(deleting.id)} onClose={() => setDeleting(null)} />}
    </>
  );
}
