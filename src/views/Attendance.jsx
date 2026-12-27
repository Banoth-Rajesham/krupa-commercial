import { useCallback, useEffect, useState } from 'react';
import { Copy, Eye, FileSpreadsheet, LocateFixed, MapPin, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { BUSINESS } from '../business';
import { Button, Confirm, Empty, Field, Modal, PageHeader, Tabs } from '../components/ui';
import { faceFromFile } from '../lib/face';
import { attendanceSheet, excelFile, saveFile } from '../lib/files';
import { findPlace, showTime } from '../lib/place';

const TABS = [['days', 'Attendance'], ['team', 'Technicians'], ['office', 'Office location']];
const linkFor = technician => `${window.location.origin}/attendance.html#${technician.token}`;
const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const mapLink = ({ lat, lng }) => `https://www.google.com/maps?q=${lat},${lng}`;

function TechnicianPanel({ technician, onSave, onClose }) {
  const [name, setName] = useState(technician?.name || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const face = file ? await faceFromFile(file) : undefined;
      await onSave(technician?.id || crypto.randomUUID(), { name: name.trim(), face });
      onClose();
    } catch (error) {
      setProblem(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal kind="panel" title={technician ? 'Edit technician' : 'Add technician'} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="technician-form" disabled={busy}>{busy ? 'Reading the face…' : 'Save'}</Button></>}>
      <form id="technician-form" className="fields" onSubmit={submit}>
        <Field label="Name" className="wide" required pattern=".*\S.*" value={name} onChange={e => setName(e.target.value)} />
        <Field label={technician?.hasFace ? 'New face photo (only to replace the old one)' : 'Face photo'} className="wide" type="file" accept="image/*" required={!technician?.hasFace}
          hint="One clear photo from the front, without a cap, mask or sunglasses" error={problem} onChange={e => { setFile(e.target.files[0] || null); setProblem(''); }} />
      </form>
    </Modal>
  );
}

function Office({ office, onSave, notify }) {
  const [place, setPlace] = useState(office ? `${office.lat}, ${office.lng}` : '');
  const [radius, setRadius] = useState(office?.radius ?? 10);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null);
  const numbers = place.split(',').map(p => (p.trim() ? Number(p) : NaN));
  const [lat, lng] = numbers;
  const valid = numbers.length === 2 && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  const locate = async () => {
    setBusy(true);
    try {
      const here = await findPlace();
      setPlace(`${here.lat.toFixed(6)}, ${here.lng.toFixed(6)}`);
      setFound(Math.round(here.accuracy));
    } catch (error) {
      notify(error.message, 'error');
    }
    setBusy(false);
  };
  const submit = async e => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    await onSave({ lat, lng, radius: Number(radius) });
    setBusy(false);
  };

  return (
    <section className="card">
      <h2>Office location</h2>
      <form className="fields" onSubmit={submit}>
        <Field label="Latitude, longitude" className="wide" required placeholder="17.385000, 78.486700" value={place} onChange={e => { setPlace(e.target.value); setFound(null); }}
          error={place && !valid ? 'Enter two numbers with a comma between them.' : ''} warning={found > 10 ? `This reading can be wrong by about ${found} m. The numbers from Google Maps are better.` : ''}
          hint="In Google Maps, press and hold on the office, then copy the two numbers" />
        <Field label="Distance allowed (metres)" type="number" min="5" max="1000" required value={radius} onChange={e => setRadius(e.target.value)}
          warning={Number(radius) < 30 ? 'Phone GPS is often wrong by 5 to 20 m. If technicians at the office are refused, make this bigger.' : ''} />
        <div className="wide actions">
          <Button variant="primary" type="submit" disabled={busy}>Save office location</Button>
          <Button icon={LocateFixed} onClick={locate} disabled={busy}>{busy ? 'Please wait…' : 'Use where I am now'}</Button>
          {valid && <Button icon={MapPin} href={mapLink({ lat, lng })} target="_blank" rel="noreferrer">See on map</Button>}
        </div>
      </form>
    </section>
  );
}

export default function Attendance({ notify }) {
  const [tab, setTab] = useState('days');
  const [team, setTeam] = useState(null);
  const [day, setDay] = useState('');
  const [records, setRecords] = useState([]);
  const [problem, setProblem] = useState('');
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [viewing, setViewing] = useState(null);
  const month = day.slice(0, 7);

  const load = useCallback(async () => {
    try {
      const data = await apiRequest('attendance/team');
      setTeam(data);
      setDay(d => d || data.today);
      setProblem('');
    } catch (error) { setProblem(error.message); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request finishes
  useEffect(() => { load(); }, [load]);

  // Checks again every minute, so new check-ins appear while the page is open.
  useEffect(() => {
    if (!month) return undefined;
    let current = true;
    const get = async () => {
      if (document.hidden) return;
      try {
        const rows = await apiRequest(`attendance?month=${month}`);
        if (current) { setRecords(rows); setProblem(''); }
      } catch (error) { if (current) setProblem(error.message); }
    };
    get();
    const timer = setInterval(get, 60 * 1000);
    return () => { current = false; clearInterval(timer); };
  }, [month]);

  const changed = saved => setTeam(t => ({ ...t, technicians: [...t.technicians.filter(x => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)) }));
  const attempt = async (work, message) => {
    try { await work(); if (message) notify(message); } catch (error) { notify(`Not saved. ${error.message}`, 'error'); }
  };
  const saveTechnician = async (id, body) => { changed(await apiRequest(`technicians/${id}`, jsonRequest('PUT', body))); notify('Technician saved.'); };
  const setOutside = (technician, allowed) => attempt(async () => changed(await apiRequest(`technicians/${technician.id}/outside`, jsonRequest('PUT', { allowed }))),
    allowed ? `${technician.name} can check in from any place today.` : `${technician.name} must be at the office again.`);
  const removeTechnician = technician => attempt(async () => {
    await apiRequest(`technicians/${technician.id}`, { method: 'DELETE' });
    setTeam(t => ({ ...t, technicians: t.technicians.filter(x => x.id !== technician.id) }));
  }, 'Technician deleted.');
  const saveOffice = body => attempt(async () => { const office = await apiRequest('office', jsonRequest('PUT', body)); setTeam(t => ({ ...t, office })); }, 'Office location saved.');
  const copy = technician => navigator.clipboard.writeText(linkFor(technician)).then(() => notify('Link copied.'), () => notify('The link was not copied.', 'error'));
  const whatsapp = technician => `https://wa.me/?text=${encodeURIComponent(`Hello ${technician.name}, this is your own attendance link for ${BUSINESS.displayName}. Open it at the office every day to check in:\n${linkFor(technician)}`)}`;

  // Someone deleted from the team still shows on the days they checked in.
  const ofMonth = records.filter(r => r.day.startsWith(month));
  const ofDay = ofMonth.filter(r => r.day === day);
  const people = team ? [...team.technicians, ...ofMonth.filter((r, i) => !team.technicians.some(t => t.id === r.technicianId) && ofMonth.findIndex(x => x.technicianId === r.technicianId) === i).map(r => ({ id: r.technicianId, name: r.name, left: true }))] : [];
  const shown = people.map(p => ({ ...p, record: ofDay.find(r => r.technicianId === p.id) })).filter(p => p.record || !p.left);

  const exportExcel = () => attempt(() => saveFile(excelFile(attendanceSheet(people, ofMonth, month, showTime)), `Attendance-${month}.xls`));

  return (
    <>
      <PageHeader title="Attendance" description="Technicians check in with their face at the office">
        <Button variant="primary" icon={FileSpreadsheet} onClick={exportExcel} disabled={!ofMonth.length}>Export month</Button>
      </PageHeader>
      {problem && <p className="banner" role="alert">{problem}</p>}
      {team && !team.office && tab !== 'office' && (
        <div className="banner"><div><strong>Set the office location first.</strong><p>Technicians cannot check in until it is saved.</p></div><Button onClick={() => setTab('office')}>Set location</Button></div>
      )}
      <div><Tabs label="Attendance pages" options={TABS} value={tab} onChange={setTab} /></div>

      {team && tab === 'days' && (
        <section className="card">
          <div className="toolbar">
            <h2>{`${ofDay.length} checked in`}</h2>
            <input className="day-pick" type="date" aria-label="Day" max={team.today} value={day} onChange={e => e.target.value && setDay(e.target.value)} />
          </div>
          {shown.length ? (
            <div className="table-wrap">
              <table className="stack">
                <thead><tr><th>Technician</th><th>Check-in</th><th>Place</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {shown.map(({ id, name, record }) => (
                    <tr key={id}>
                      <td className="wide"><strong>{name}</strong></td>
                      <td data-label="Check-in">{record ? <span className="tag tag-saved">{showTime(record.at)}</span> : <span className="tag tag-draft">Not checked in</span>}</td>
                      <td data-label="Place">{!record ? '-' : record.outside ? 'Outside office' : 'Office'}{record && record.distance !== null && <span className="sub">{`${Math.round(record.distance).toLocaleString('en-IN')} m from office`}</span>}</td>
                      <td className="row-actions">{record && <Button icon={Eye} onClick={() => setViewing(record)}>View</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No technicians yet"><p>Add your technicians in the Technicians tab.</p></Empty>}
        </section>
      )}

      {team && tab === 'team' && (
        <section className="card">
          <div className="toolbar"><h2>Technicians</h2><Button icon={Plus} onClick={() => setPanel({})}>Add technician</Button></div>
          {isLocal && <p className="note note-warning">Links from this computer do not work on phones. Open your online website to send them.</p>}
          {team.technicians.length ? (
            <div className="table-wrap">
              <table className="stack">
                <thead><tr><th>Technician</th><th>Today</th><th>Their own link</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {team.technicians.map(t => (
                    <tr key={t.id}>
                      <td className="wide"><strong>{t.name}</strong>{!t.hasFace && <span className="sub">Face photo missing</span>}</td>
                      <td className="wide"><label className="check"><input type="checkbox" checked={t.outsideOn === team.today} onChange={e => setOutside(t, e.target.checked)} />Allow outside office today</label></td>
                      <td className="wide"><div className="actions"><Button icon={MessageCircle} href={whatsapp(t)} target="_blank" rel="noreferrer">WhatsApp</Button><Button icon={Copy} onClick={() => copy(t)}>Copy</Button></div></td>
                      <td className="row-actions">
                        <button type="button" className="icon-btn" aria-label={`Edit ${t.name}`} onClick={() => setPanel({ technician: t })}><Pencil size={18} /></button>
                        <button type="button" className="icon-btn danger" aria-label={`Delete ${t.name}`} onClick={() => setDeleting(t)}><Trash2 size={18} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No technicians yet"><p>Add each technician once with a face photo. Tell them that their face, photo and location are saved for attendance.</p></Empty>}
        </section>
      )}

      {team && tab === 'office' && <Office office={team.office} onSave={saveOffice} notify={notify} />}

      {panel && <TechnicianPanel technician={panel.technician} onSave={saveTechnician} onClose={() => setPanel(null)} />}
      {deleting && <Confirm danger title={`Delete ${deleting.name}?`} action="Delete technician" message="Their link will stop working and their face will be removed. Their past attendance stays." onConfirm={() => removeTechnician(deleting)} onClose={() => setDeleting(null)} />}
      {viewing && (
        <Modal title={`${viewing.name}, ${showTime(viewing.at)}`} onClose={() => setViewing(null)} footer={<Button icon={MapPin} href={mapLink(viewing)} target="_blank" rel="noreferrer">See place on map</Button>}>
          {viewing.hasPhoto ? <img className="check-photo" src={`/api/attendance/${viewing.id}/photo`} alt={`${viewing.name} at check-in`} /> : <p>Photos are deleted after 60 days.</p>}
        </Modal>
      )}
    </>
  );
}
