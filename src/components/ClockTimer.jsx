import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from './ui';

const CHOICES = [5, 15, 30, 60];
const two = n => String(n).padStart(2, '0');

export default function ClockTimer({ timer }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 250);
    return () => clearInterval(tick);
  }, []);

  const running = Boolean(timer.endsAt);
  const seconds = Math.ceil(Math.max(0, running ? Math.min(timer.minutes * 60000, timer.endsAt - now) : timer.left) / 1000);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const started = running || timer.done || timer.left !== timer.minutes * 60000;
  const own = CHOICES.includes(timer.minutes) ? '' : timer.minutes;

  return (
    <section className={`card timer ${timer.done ? 'is-done' : ''}`}>
      <div className="card-head">
        <h2>Timer</h2>
        <time className="clock">{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).toUpperCase()}</time>
      </div>
      <p className="time-left" role="timer" aria-label={timer.done ? 'Time is up' : `${h * 60 + m} minutes ${s} seconds left`}>{timer.done ? 'Time is up' : `${h ? `${h}:` : ''}${two(m)}:${two(s)}`}</p>
      <p className="minutes-label" id="timer-minutes">Minutes</p>
      <div className="minutes" role="group" aria-labelledby="timer-minutes">
        {CHOICES.map(n => <button key={n} type="button" disabled={running} aria-pressed={timer.minutes === n} onClick={() => timer.set(n)}>{n}</button>)}
        <input type="number" min="1" max="600" inputMode="numeric" placeholder="Other" aria-label="Other number of minutes" disabled={running} value={own}
          onChange={e => { const n = Math.round(Number(e.target.value)); timer.set(n >= 1 ? Math.min(600, n) : 15); }} />
      </div>
      <div className="actions">
        {running
          ? <Button variant="primary" icon={Pause} onClick={timer.pause}>Pause</Button>
          : <Button variant="primary" icon={Play} onClick={timer.start}>{timer.done ? 'Start again' : started ? 'Continue' : 'Start'}</Button>}
        <Button icon={RotateCcw} onClick={timer.reset} disabled={!started}>Reset</Button>
      </div>
    </section>
  );
}
