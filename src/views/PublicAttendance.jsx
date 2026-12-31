import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeIndianRupee, CalendarHeart, Check, CircleAlert, CircleCheck, Clock, MapPin, ScanFace, UserX } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import PublicPage from '../components/PublicPage';
import TechnicianRates from '../components/TechnicianRates';
import { Button } from '../components/ui';
import { drawToCanvas, findFaces, loadFaceReader } from '../lib/face';
import { findPlace, showTime } from '../lib/place';

const NEAR_ENOUGH = 0.2; // the face fills at least this much of the picture's width
const STEADY = 3; // times in a row the face must be seen
const SHORTEST = 2000; // the camera is on screen at least this long before the face is checked
const WRONG_FACE = 422;
const MOST_TRIES = 4;
const token = () => window.location.hash.slice(1);
const post = (path, body) => apiRequest(`attendance/${path}`, jsonRequest('POST', { token: token(), ...body }));

const wait = ms => new Promise(next => { setTimeout(next, ms); });

// The circle is white while looking, orange when a face is found, green only after the server says it is the right
// face, and red when it is not. The camera stays open for all of it.
function Camera({ onFace, onDone, onProblem }) {
  const video = useRef(null);
  const [view, setView] = useState({ state: 'looking', hint: 'Starting the camera…' });

  useEffect(() => {
    let stream = null;
    let stopped = false;
    const show = (state, hint) => { if (!stopped) setView({ state, hint }); };
    const run = async () => {
      const reader = loadFaceReader();
      reader.catch(() => {}); // reported below, after the camera has opened
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } } })
        .catch(() => { throw new Error('The camera did not open. Allow Camera for this website in your browser settings, then try again.'); });
      if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
      video.current.srcObject = stream;
      await video.current.play();
      show('looking', 'Put your face in the circle.');
      await reader;
      const opened = Date.now();
      let steady = 0;
      let wrong = 0;
      while (!stopped) {
        const { videoWidth, videoHeight } = video.current;
        const picture = drawToCanvas(video.current, videoWidth, videoHeight, 640);
        const faces = await findFaces(picture);
        if (stopped) return;
        if (faces.length === 1 && faces[0].size >= NEAR_ENOUGH) {
          steady += 1;
          show('found', 'Hold still…');
          if (steady >= STEADY && Date.now() - opened >= SHORTEST) {
            steady = 0;
            show('found', 'Checking your face…');
            try {
              const at = await onFace(faces[0].face, drawToCanvas(picture, picture.width, picture.height, 360).toDataURL('image/jpeg', 0.8));
              show('right', 'Face matched. Attendance saved.');
              await wait(2500);
              if (!stopped) onDone(at);
              return;
            } catch (error) {
              wrong += 1;
              if (error.status !== WRONG_FACE || wrong >= MOST_TRIES) throw error;
              show('wrong', error.message);
              await wait(3000);
            }
          }
        } else {
          steady = 0;
          show('looking', faces.length > 1 ? 'Only one person should be in the picture.' : faces.length ? 'Come a little closer.' : 'Put your face in the circle.');
        }
        await wait(250);
      }
    };
    run().catch(error => { if (!stopped) onProblem(error.message); });
    return () => { stopped = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [onFace, onDone, onProblem]);

  return (
    <>
      <div className={`face-circle is-${view.state}`}>
        <video ref={video} playsInline muted aria-label="Your camera" />
        {view.state === 'right' && <CircleCheck size={56} aria-hidden="true" />}
      </div>
      <p className="face-hint" role="status">{view.hint}</p>
    </>
  );
}

const inIndia = options => new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options });
const greeting = () => {
  const hour = Number(inIndia({ hour: 'numeric', hourCycle: 'h23' }));
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};

function LiveClock() {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick(n => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="public-clock">
      <time>{inIndia({ hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase()}</time>
      <p>{inIndia({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
    </div>
  );
}

const STEPS = [['Location', 'You are at the office', MapPin], ['Face', 'The camera checks it is you', ScanFace], ['Done', 'Your attendance is saved', CircleCheck]];
const STEP_NOW = { ready: 0, locating: 0, camera: 1, done: 3 };

function Steps({ now }) {
  return (
    <ol className="steps">
      {STEPS.map(([name, detail, icon], i) => {
        const Icon = i < now ? Check : icon;
        return <li key={name} className={i < now ? 'is-past' : i === now ? 'is-now' : undefined} aria-current={i === now ? 'step' : undefined}><span><Icon size={20} aria-hidden="true" /></span><div><strong>{name}</strong><small>{detail}</small></div></li>;
      })}
    </ol>
  );
}

// The server explains why check-in is not possible. The title and colour only follow its words, and any other
// message gets the plain look.
const REASONS = [
  [/^Attendance closed/, 'Marked absent', 'bad', UserX],
  [/^Today is a holiday/, 'Holiday today', 'good', CalendarHeart],
  [/^Attendance opens at/, 'Not open yet', 'wait', Clock],
];

function Status({ tone = 'plain', icon, title, children, ...props }) {
  const Icon = icon;
  return (
    <div className={`status status-${tone}`} {...props}>
      <span className="status-icon"><Icon size={36} aria-hidden="true" /></span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

function Closed({ text, onRetry }) {
  const [, title, tone, icon] = REASONS.find(([words]) => words.test(text)) || [null, 'Check-in is not available', 'plain', CircleAlert];
  return <Status tone={tone} icon={icon} title={title} role="alert"><p>{text}</p>{onRetry && <Button onClick={onRetry}>Try again</Button>}</Status>;
}

const TABS = [['attendance', 'Attendance', ScanFace], ['rates', 'Rate card', BadgeIndianRupee]];

// What a technician sees: no sign-in, only their own check-in and the rate card. The camera opens only after the place is accepted.
export default function PublicAttendance() {
  const [person, setPerson] = useState(null);
  const [step, setStep] = useState({ name: 'opening' });
  const [tab, setTab] = useState('attendance');
  const placeRef = useRef(null);

  const open = useCallback(async () => {
    try {
      const found = await post('open');
      setPerson(found);
      if (found.checkedInAt) { setStep({ name: 'done', at: found.checkedInAt, byOffice: found.byOffice }); return; }
      if (found.closed) { setStep({ name: 'closed', text: found.closed, retry: true }); return; }
      if (!found.hasFace) { setStep({ name: 'closed', text: 'Your face photo is not added yet. Tell the office.' }); return; }
      setStep({ name: 'ready' });
    } catch (error) {
      setStep({ name: 'closed', text: error.message, retry: error.status !== 404 });
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request finishes
  useEffect(() => { open(); }, [open]);
  useEffect(() => { loadFaceReader().catch(() => {}); }, []); // gets ready while they read the page

  const start = async () => {
    setStep({ name: 'locating' });
    try {
      placeRef.current = await findPlace(place => post('place', place));
      setStep({ name: 'camera' });
    } catch (error) {
      setStep({ name: 'ready', problem: error.message });
    }
  };
  const onProblem = useCallback(text => setStep({ name: 'ready', problem: text }), []);
  const onFace = useCallback(async (face, photo) => (await post('check-in', { ...placeRef.current, face, photo })).checkedInAt, []);
  const onDone = useCallback(at => setStep({ name: 'done', at }), []);

  // The camera stops when the rate card opens. Coming back asks the server again, because the check-in may be saved by then.
  const changeTab = next => {
    if (next === tab) return;
    setTab(next);
    window.scrollTo(0, 0);
    if (next === 'attendance') { setStep({ name: 'opening' }); open(); }
  };
  const frame = { tabs: TABS, tab, onTab: changeTab, locked: step.name === 'locating' };
  if (tab === 'rates') return <PublicPage label="Rate card" {...frame}><TechnicianRates /></PublicPage>;

  return (
    <PublicPage label="Attendance" {...frame}>
      <div className="public-card">
        <section className="public-side">
          <LiveClock />
          <Steps now={STEP_NOW[step.name] ?? -1} />
        </section>
        <section className="check-in">
          <header>
            {person && <span className="person" aria-hidden="true">{person.name.trim()[0]?.toUpperCase()}</span>}
            <div><p className="muted">{person ? greeting() : 'Welcome'}</p><h1>{person ? person.name : 'Attendance'}</h1>{person?.designation && <p className="muted small">{person.designation}</p>}</div>
          </header>
          {step.name === 'opening' && <p className="muted" role="status">Opening…</p>}
          {step.name === 'closed' && <Closed text={step.text} onRetry={step.retry ? open : undefined} />}
          {step.name === 'ready' && (
            <>
              {step.problem && <p className="banner" role="alert">{step.problem}</p>}
              <Status icon={ScanFace} title="Ready to check in"><p>Stand at the office, then check in with your face.</p></Status>
              <Button variant="primary" icon={ScanFace} onClick={start}>{step.problem ? 'Try again' : 'Check in'}</Button>
              <p className="muted small">Your photo, location and time are saved for the office. Photos are deleted after 60 days.</p>
            </>
          )}
          {step.name === 'locating' && <Status tone="wait" icon={MapPin} title="Checking your location" role="status"><p>Stay where you are…</p></Status>}
          {step.name === 'camera' && <Camera onFace={onFace} onDone={onDone} onProblem={onProblem} />}
          {step.name === 'done' && <Status tone="good" icon={CircleCheck} title={step.byOffice ? 'The office marked you present' : `Checked in at ${showTime(step.at)}`} role="status"><p>You are done for today.</p></Status>}
        </section>
      </div>
    </PublicPage>
  );
}
