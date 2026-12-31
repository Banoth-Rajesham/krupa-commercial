import { Fragment, useCallback, useEffect, useState } from 'react';
import { Copy, Eye, FileSpreadsheet, LocateFixed, MapPin, MessageCircle, Pause, Pencil, Play, Plus, Trash2, Undo2, UserCheck } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { BUSINESS } from '../business';
import { Button, Confirm, Empty, Field, Modal, PageHeader, Stats, Tabs } from '../components/ui';
import FacePhoto from '../components/FacePhoto';
import { dayPay, holidayName, isPaid, monthRegister, salaryOf, statusOf } from '../lib/attendance';
import { attendanceSheet, excelFile, saveFile } from '../lib/files';
import { fromIso } from '../lib/gst';
import { findPlace, showTime } from '../lib/place';

const TABS = [['days', 'Day'], ['month', 'Month'], ['holidays', 'Holidays'], ['team', 'Technicians'], ['office', 'Office']];
const BOX = { present: ['P', 'Present'], absent: ['A', 'Absent'], holiday: ['H', 'Holiday'], waiting: ['', 'Not yet'], none: ['', ''] };
const linkFor = technician => `${window.location.origin}/attendance.html#${technician.token}`;
const weekday = day => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
const rupees = amount => `₹${Math.round(amount).toLocaleString('en-IN')}`;
const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const mapLink = ({ lat, lng }) => `https://www.google.com/maps?q=${lat},${lng}`;

// Suggestions only. Any other designation can be typed.
const DESIGNATIONS = ['Technician', 'Senior technician', 'Helper', 'Supervisor', 'Manager', 'Accountant', 'Office staff', 'Driver'];

function TechnicianPanel({ technician, used, onSave, onClose }) {
  const [name, setName] = useState(technician?.name || '');
  const [designation, setDesignation] = useState(technician?.designation || '');
  const [face, setFace] = useState(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async e => {
    e.preventDefault();
    if (!face && !technician?.hasFace) { setProblem('Take or choose a face photo first.'); return; }
    setBusy(true);
    setProblem('');
    try {
      await onSave(technician?.id || crypto.randomUUID(), { name: name.trim(), designation: designation.trim(), face: face ?? undefined });
      onClose();
    } catch (error) {
      setProblem(error.message);
      setBusy(false);
    }
  };

  return (
    <Modal kind="panel" title={technician ? 'Edit technician' : 'Add technician'} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="technician-form" disabled={busy || checking}>{busy ? 'Saving…' : checking ? 'Checking the face…' : 'Save'}</Button></>}>
      <form id="technician-form" className="fields" onSubmit={submit}>
        <Field label="Name" className="wide" required pattern=".*\S.*" value={name} onChange={e => setName(e.target.value)} />
        <Field label="Designation" className="wide" maxLength="60" list="designations" autoComplete="off" placeholder="Technician" hint="Choose one or type your own" value={designation} onChange={e => setDesignation(e.target.value)} />
        <datalist id="designations">{[...new Set([...DESIGNATIONS, ...used])].map(d => <option key={d} value={d} />)}</datalist>
        <FacePhoto label={technician?.hasFace ? 'New face photo (only to replace the old one)' : 'Face photo'} error={problem}
          onFace={(found, reading) => { setFace(found); setChecking(reading); setProblem(''); }} />
      </form>
    </Modal>
  );
}

function SalaryPanel({ technician, month, onSave, onClose }) {
  const [salary, setSalary] = useState(salaryOf(technician, month) || '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(technician, Number(salary));
      onClose();
    } catch (error) {
      setProblem(error.message);
      setBusy(false);
    }
  };
  return (
    <Modal kind="panel" title={`Salary of ${technician.name}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="salary-form" disabled={busy}>Save</Button></>}>
      <form id="salary-form" className="fields" onSubmit={submit}>
        <Field label="Monthly salary (₹)" className="wide" type="number" min="0" max="10000000" step="0.01" inputMode="decimal" required value={salary} error={problem}
          hint={`${salary ? `${rupees(dayPay({ salaries: { [month]: Number(salary) } }, month))} for each day this month. ` : ''}A change counts from this month. Earlier months keep the old salary.`}
          onChange={e => { setSalary(e.target.value); setProblem(''); }} />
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

function Rules({ rules, onSave }) {
  const [opens, setOpens] = useState(rules.opens);
  const [closes, setCloses] = useState(rules.closes);
  const [sundayOff, setSundayOff] = useState(rules.sundayOff);
  return (
    <section className="card">
      <h2>Office timing</h2>
      <form className="fields" onSubmit={e => { e.preventDefault(); onSave({ opens, closes, sundayOff }); }}>
        <Field label="Attendance opens at" type="time" required value={opens} onChange={e => setOpens(e.target.value)} hint="Before this, nobody can check in" />
        <Field label="Attendance closes at" type="time" required value={closes} onChange={e => setCloses(e.target.value)} error={opens && closes && opens >= closes ? 'The closing time must be after the opening time.' : ''} hint="After this, the link is closed and anyone who has not checked in is absent" />
        <label className="check wide"><input type="checkbox" checked={sundayOff} onChange={e => setSundayOff(e.target.checked)} />Every Sunday is a holiday</label>
        <div className="wide actions"><Button variant="primary" type="submit" disabled={opens >= closes}>Save timing</Button></div>
      </form>
    </section>
  );
}

function LinkSwitch({ stopped, onChange }) {
  const [busy, setBusy] = useState(false);
  const change = async () => { setBusy(true); await onChange(!stopped); setBusy(false); };
  return (
    <section className="card">
      <h2>Attendance links</h2>
      <p>{stopped ? 'Stopped. Nobody can check in until you start the links again.' : 'On. Technicians can check in during the office timing.'}</p>
      <p className="muted small">Anyone who has not checked in by the closing time is still marked absent. For a day off, add a holiday.</p>
      <div className="actions"><Button variant={stopped ? 'primary' : 'danger'} icon={stopped ? Play : Pause} onClick={change} disabled={busy}>{stopped ? 'Start links' : 'Stop links'}</Button></div>
    </section>
  );
}

function Holidays({ holidays, today, onSave, onDelete }) {
  const [day, setDay] = useState(today);
  const [name, setName] = useState('');
  const submit = async e => { e.preventDefault(); if (await onSave(day, name.trim())) setName(''); };
  return (
    <section className="card">
      <h2>Holidays</h2>
      <form className="fields" onSubmit={submit}>
        <Field label="Date" type="date" required value={day} onChange={e => setDay(e.target.value)} />
        <Field label="Holiday name" required maxLength="60" pattern=".*\S.*" placeholder="Diwali" value={name} onChange={e => setName(e.target.value)} />
        <div className="wide actions"><Button variant="primary" icon={Plus} type="submit">Add holiday</Button></div>
      </form>
      {holidays.length > 0 && (
        <ul className="holidays">
          {holidays.map(h => (
            <li key={h.day}><span><strong>{h.name}</strong><span className="sub">{fromIso(h.day)}</span></span>
              <button type="button" className="icon-btn danger" aria-label={`Remove ${h.name}`} onClick={() => onDelete(h)}><Trash2 size={18} /></button></li>
          ))}
        </ul>
      )}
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
  const [paying, setPaying] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [marking, setMarking] = useState(null);
  const month = day.slice(0, 7);
  const thisMonth = team?.today.slice(0, 7);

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
        const [rows, data] = await Promise.all([apiRequest(`attendance?month=${month}`), apiRequest('attendance/team')]);
        if (current) { setRecords(rows); setTeam(data); setProblem(''); }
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
  const saveSalary = async (technician, salary) => { changed(await apiRequest(`technicians/${technician.id}/salary`, jsonRequest('PUT', { salary }))); notify('Salary saved.'); };
  const setOutside = (technician, allowed) => attempt(async () => changed(await apiRequest(`technicians/${technician.id}/outside`, jsonRequest('PUT', { allowed }))),
    allowed ? `${technician.name} can check in from any place today.` : `${technician.name} must be at the office again.`);
  const removeTechnician = technician => attempt(async () => {
    await apiRequest(`technicians/${technician.id}`, { method: 'DELETE' });
    setTeam(t => ({ ...t, technicians: t.technicians.filter(x => x.id !== technician.id) }));
  }, 'Technician deleted.');
  // For a technician who came but could not check in
  const markPresent = ({ id, name }) => attempt(async () => {
    const saved = await apiRequest(`attendance/${id}/${day}`, jsonRequest('PUT', {}));
    setRecords(list => [...list.filter(r => r.id !== saved.id), saved]);
  }, `${name} is marked present.`);
  const undoPresent = ({ name, record }) => attempt(async () => {
    await apiRequest(`attendance/${record.technicianId}/${record.day}`, { method: 'DELETE' });
    setRecords(list => list.filter(r => r.id !== record.id));
  }, `${name} is no longer marked present.`);
  const saveOffice = body => attempt(async () => { const office = await apiRequest('office', jsonRequest('PUT', body)); setTeam(t => ({ ...t, office })); }, 'Office location saved.');
  const saveRules = (body, message = 'Office timing saved.') => attempt(async () => { const saved = await apiRequest('attendance/rules', jsonRequest('PUT', body)); setTeam(t => ({ ...t, ...saved })); }, message);
  const setStopped = stopped => saveRules({ stopped }, stopped ? 'Attendance links stopped.' : 'Attendance links started.');
  const saveHoliday = async (date, name) => {
    let done = false;
    await attempt(async () => {
      const saved = await apiRequest(`holidays/${date}`, jsonRequest('PUT', { name }));
      setTeam(t => ({ ...t, holidays: [...t.holidays.filter(h => h.day !== saved.day), saved].sort((a, b) => b.day.localeCompare(a.day)) }));
      done = true;
    }, 'Holiday saved.');
    return done;
  };
  const removeHoliday = holiday => attempt(async () => {
    await apiRequest(`holidays/${holiday.day}`, { method: 'DELETE' });
    setTeam(t => ({ ...t, holidays: t.holidays.filter(h => h.day !== holiday.day) }));
  }, 'Holiday removed.');
  const copy = technician => navigator.clipboard.writeText(linkFor(technician)).then(() => notify('Link copied.'), () => notify('The link was not copied.', 'error'));
  const whatsapp = technician => `https://wa.me/?text=${encodeURIComponent(`Hello ${technician.name}, this is your own link for ${BUSINESS.displayName}. Open it at the office every day to check in. It also has the latest rate card:\n${linkFor(technician)}`)}`;

  // Someone deleted from the team still shows on the days they checked in.
  const ofMonth = records.filter(r => r.day.startsWith(month));
  const ofDay = ofMonth.filter(r => r.day === day);
  const people = team ? [...team.technicians, ...ofMonth.filter((r, i) => !team.technicians.some(t => t.id === r.technicianId) && ofMonth.findIndex(x => x.technicianId === r.technicianId) === i).map(r => ({ id: r.technicianId, name: r.name, left: true }))] : [];
  const shown = people.map(p => {
    const record = ofDay.find(r => r.technicianId === p.id);
    const status = statusOf(p, day, record, team);
    const pay = !salaryOf(p, month) || status === 'waiting' || status === 'none' ? null : isPaid(p, day, status, team) ? dayPay(p, month) : 0;
    return { ...p, record, status, pay };
  }).filter(p => p.record || !p.left);
  const count = status => shown.filter(p => p.status === status).length;
  const holiday = team && day && holidayName(day, team);
  const register = team && month ? monthRegister(people, ofMonth, month, team) : [];

  const exportExcel = () => attempt(() => saveFile(excelFile(attendanceSheet(register, showTime)), `Attendance-${month}.xls`));

  return (
    <>
      <PageHeader title="Attendance" description="Technicians check in with their face at the office">
        <Button variant="primary" icon={FileSpreadsheet} onClick={exportExcel} disabled={!register.length}>Export month</Button>
      </PageHeader>
      {problem && <p className="banner" role="alert">{problem}</p>}
      {team && !team.office && tab !== 'office' && (
        <div className="banner"><div><strong>Set the office location first.</strong><p>Technicians cannot check in until it is saved.</p></div><Button onClick={() => setTab('office')}>Set location</Button></div>
      )}
      {team?.rules.stopped && tab !== 'office' && (
        <div className="banner"><div><strong>Attendance links are stopped.</strong><p>Technicians cannot check in until you start them again.</p></div><Button onClick={() => setTab('office')}>Open Office tab</Button></div>
      )}
      <div><Tabs label="Attendance pages" options={TABS} value={tab} onChange={setTab} /></div>

      {team && tab === 'days' && <Stats items={[['Present', count('present')], ['Absent', count('absent')], ['Not yet', count('waiting')], ['Technicians', shown.length]]} />}
      {team && tab === 'days' && (
        <section className="card">
          <div className="toolbar">
            <h2>{holiday ? `Holiday: ${holiday}` : fromIso(day)}</h2>
            <input className="day-pick" type="date" aria-label="Day" max={team.today} value={day} onChange={e => e.target.value && setDay(e.target.value)} />
          </div>
          {shown.length ? (
            <div className="table-wrap">
              <table className="stack">
                <thead><tr><th>Technician</th><th>Check-in</th><th>Place</th><th>Salary for the day</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {shown.map(({ id, name, designation, record, status, pay }) => (
                    <tr key={id}>
                      <td className="wide"><strong>{name}</strong>{designation && <span className="sub">{designation}</span>}</td>
                      <td data-label="Check-in">{record ? <span className="tag tag-saved">{record.manual ? 'Present' : showTime(record.at)}</span> : status === 'absent' ? <span className="tag tag-bad">Absent</span> : status === 'waiting' ? <span className="tag tag-draft">Not yet</span> : status === 'holiday' ? 'Holiday' : '-'}</td>
                      <td data-label="Place">{!record ? '-' : record.manual ? 'Marked by office' : record.outside ? 'Outside office' : 'Office'}{record && record.distance !== null && <span className="sub">{`${Math.round(record.distance).toLocaleString('en-IN')} m from office`}</span>}</td>
                      <td data-label="Salary for the day">{pay === null ? '-' : rupees(pay)}</td>
                      <td className="row-actions">
                        {record && !record.manual && <Button icon={Eye} onClick={() => setViewing(record)}>View</Button>}
                        {record?.manual && <Button icon={Undo2} aria-label={`Undo present for ${name}`} onClick={() => undoPresent({ name, record })}>Undo</Button>}
                        {(status === 'absent' || status === 'waiting') && <Button icon={UserCheck} aria-label={`Mark ${name} present`} onClick={() => setMarking({ id, name })}>Mark present</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No technicians yet"><p>Add your technicians in the Technicians tab.</p></Empty>}
        </section>
      )}

      {team && tab === 'month' && (
        <section className="card">
          <div className="toolbar">
            <h2>Month</h2>
            <input className="day-pick" type="month" aria-label="Month" max={team.today.slice(0, 7)} value={month} onChange={e => e.target.value && setDay(e.target.value === team.today.slice(0, 7) ? team.today : `${e.target.value}-01`)} />
          </div>
          {register.length ? register.map(({ person, days, present, absent, holidays, salary, earned }) => (
            <div className="register" key={person.id}>
              <p><span><strong>{person.name}</strong>{person.designation && <span className="muted">{` · ${person.designation}`}</span>}</span><span className="muted">{`${present} present, ${absent} absent, ${holidays} holiday`}{salary > 0 && <strong>{` · ${rupees(earned)} earned of ${rupees(salary)}`}</strong>}</span></p>
              <ol>
                {days.map(d => {
                  const [letter, word] = BOX[d.status];
                  return <li key={d.day} className={`is-${d.status}`} title={word && `${fromIso(d.day)}: ${word}${d.record?.manual ? ' (marked by office)' : d.record ? ` ${showTime(d.record.at)}` : ''}`}><small>{Number(d.day.slice(8))} <span>{weekday(d.day)}</span></small><b aria-hidden="true">{letter}</b><span className="sr-only">{word}</span>{d.pay > 0 && <span className="pay">{rupees(d.pay)}</span>}</li>;
                })}
              </ol>
            </div>
          )) : <Empty title="No technicians yet"><p>Add your technicians in the Technicians tab.</p></Empty>}
        </section>
      )}

      {team && tab === 'holidays' && <Holidays holidays={team.holidays} today={team.today} onSave={saveHoliday} onDelete={removeHoliday} />}

      {team && tab === 'team' && (
        <section className="card">
          <div className="toolbar"><h2>Technicians</h2><Button icon={Plus} onClick={() => setPanel({})}>Add technician</Button></div>
          {isLocal && <p className="note note-warning">Links from this computer do not work on phones. Open your online website to send them.</p>}
          {team.technicians.length ? (
            <div className="table-wrap">
              <table className="stack">
                <thead><tr><th>Technician</th><th>Monthly salary</th><th>Today</th><th>Their own link</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {team.technicians.map(t => (
                    <tr key={t.id}>
                      <td className="wide"><strong>{t.name}</strong>{t.designation ? <span className="sub">{t.designation}</span> : <Button variant="quiet" className="add-designation" aria-label={`Add designation for ${t.name}`} onClick={() => setPanel({ technician: t })}>Add designation</Button>}{!t.hasFace && <span className="sub">Face photo missing</span>}</td>
                      <td className="wide"><Button icon={Pencil} aria-label={`Edit salary of ${t.name}`} onClick={() => setPaying(t)}>{salaryOf(t, thisMonth) ? rupees(salaryOf(t, thisMonth)) : 'Set salary'}</Button>{salaryOf(t, thisMonth) > 0 && <span className="sub">{`${rupees(dayPay(t, thisMonth))} a day`}</span>}</td>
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

      {team && tab === 'office' && <Fragment><Office office={team.office} onSave={saveOffice} notify={notify} /><Rules rules={team.rules} onSave={saveRules} /><LinkSwitch stopped={team.rules.stopped} onChange={setStopped} /></Fragment>}

      {panel && <TechnicianPanel technician={panel.technician} used={team.technicians.map(t => t.designation).filter(Boolean)} onSave={saveTechnician} onClose={() => setPanel(null)} />}
      {paying && <SalaryPanel technician={paying} month={thisMonth} onSave={saveSalary} onClose={() => setPaying(null)} />}
      {deleting && <Confirm danger title={`Delete ${deleting.name}?`} action="Delete technician" message="Their link will stop working and their face will be removed. Their past attendance stays." onConfirm={() => removeTechnician(deleting)} onClose={() => setDeleting(null)} />}
      {marking && <Confirm title={`Mark ${marking.name} present?`} action="Mark present" message={`Use this only if they came to work on ${fromIso(day)} but could not check in. It will show as marked by the office, and the day will be paid.`} onConfirm={() => markPresent(marking)} onClose={() => setMarking(null)} />}
      {viewing && (
        <Modal title={`${viewing.name}, ${showTime(viewing.at)}`} onClose={() => setViewing(null)} footer={<Button icon={MapPin} href={mapLink(viewing)} target="_blank" rel="noreferrer">See place on map</Button>}>
          {viewing.hasPhoto ? <img className="check-photo" src={`/api/attendance/${viewing.id}/photo`} alt={`${viewing.name} at check-in`} /> : <p>Photos are deleted after 60 days.</p>}
        </Modal>
      )}
    </>
  );
}
