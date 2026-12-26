import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DOC_TYPES } from '../lib/docTypes';
import { toIso, todayStr } from '../lib/gst';
import { Button } from './ui';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// The usual last days for a monthly filer. The government sometimes gives more time.
const GST_DAYS = { 11: 'GSTR-1 last date', 20: 'GSTR-3B last date' };
const words = (date, options) => date.toLocaleDateString('en-IN', options);

export default function Calendar({ history }) {
  const today = toIso(todayStr());
  const [picked, setPicked] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, number] = month.split('-').map(Number);
  const first = new Date(year, number - 1, 1);
  const blanks = (first.getDay() + 6) % 7;
  const count = new Date(year, number, 0).getDate();

  const byDay = {};
  for (const record of history) (byDay[toIso(record.date)] ??= []).push(record);
  const move = step => setMonth(toIso(todayStr(new Date(year, number - 1 + step, 1))).slice(0, 7));

  const [y, m, d] = picked.split('-').map(Number);
  const records = byDay[picked] || [];

  return (
    <section className="card calendar">
      <div className="card-head">
        <h2 aria-live="polite">{words(first, { month: 'long', year: 'numeric' })}</h2>
        <div className="calendar-move">
          {month !== today.slice(0, 7) && <Button variant="quiet" onClick={() => { setMonth(today.slice(0, 7)); setPicked(today); }}>Today</Button>}
          <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <button type="button" className="icon-btn" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
      </div>
      <div className="days">
        {DAYS.map(name => <span key={name} className="day-name" aria-hidden="true">{name}</span>)}
        {Array.from({ length: count }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const documents = byDay[date]?.length;
          const label = [words(new Date(year, number - 1, i + 1), { weekday: 'long', day: 'numeric', month: 'long' }), documents && `${documents} saved`, GST_DAYS[i + 1]].filter(Boolean).join(', ');
          return (
            <button key={date} type="button" style={i ? undefined : { gridColumnStart: blanks + 1 }} aria-label={label} aria-pressed={picked === date}
              aria-current={date === today ? 'date' : undefined} onClick={() => setPicked(date)}>
              {i + 1}
              <span className="dots">{documents && <i />}{GST_DAYS[i + 1] && <i className="gst" />}</span>
            </button>
          );
        })}
      </div>
      <p className="day-key" aria-hidden="true"><i /> Saved document <i className="gst" /> GST last date</p>
      <div className="day-info" role="status">
        <strong>{words(new Date(y, m - 1, d), { weekday: 'long', day: 'numeric', month: 'long' })}</strong>
        {GST_DAYS[d] && <span className="gst-due">{GST_DAYS[d]}</span>}
        {records.slice(0, 3).map(r => <span key={`${r.type}-${r.id}`}>{DOC_TYPES[r.type]?.title || 'Document'} {r.id}, {r.customerName || 'no name'}</span>)}
        {records.length > 3 && <span>and {records.length - 3} more</span>}
        {!records.length && !GST_DAYS[d] && <span>Nothing saved on this day</span>}
      </div>
    </section>
  );
}
