import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, MapPin, ScanFace } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { BUSINESS } from '../business';
import TreeLogo from '../components/TreeLogo';
import { Button } from '../components/ui';
import { drawToCanvas, findFaces, loadFaceReader } from '../lib/face';
import { findPlace, showTime } from '../lib/place';

const NEAR_ENOUGH = 0.2; // the face fills at least this much of the picture's width
const token = () => window.location.hash.slice(1);
const post = (path, body) => apiRequest(`attendance/${path}`, jsonRequest('POST', { token: token(), ...body }));

function Camera({ onFace, onProblem }) {
  const video = useRef(null);
  const [hint, setHint] = useState('Starting the camera…');

  useEffect(() => {
    let stream = null;
    let stopped = false;
    const run = async () => {
      try {
        const reader = loadFaceReader();
        reader.catch(() => {}); // reported below, after the camera has opened
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } } })
          .catch(() => { throw new Error('The camera did not open. Allow Camera for this website in your browser settings, then try again.'); });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        await reader;
        while (!stopped) {
          const { videoWidth, videoHeight } = video.current;
          const picture = drawToCanvas(video.current, videoWidth, videoHeight, 640);
          const faces = await findFaces(picture);
          if (stopped) return;
          if (faces.length === 1 && faces[0].size >= NEAR_ENOUGH) {
            onFace(faces[0].face, drawToCanvas(picture, picture.width, picture.height, 360).toDataURL('image/jpeg', 0.8));
            return;
          }
          setHint(faces.length > 1 ? 'Only one person should be in the picture.' : faces.length ? 'Come a little closer.' : 'Look straight at the camera.');
          await new Promise(next => setTimeout(next, 300));
        }
      } catch (error) {
        if (!stopped) onProblem(error.message);
      }
    };
    run();
    return () => { stopped = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [onFace, onProblem]);

  return (
    <>
      <video ref={video} className="face-video" playsInline muted aria-label="Your camera" />
      <p role="status">{hint}</p>
    </>
  );
}

// What a technician sees: no sign-in, only their own check-in. The camera opens only after the place is accepted.
export default function PublicAttendance() {
  const [person, setPerson] = useState(null);
  const [step, setStep] = useState({ name: 'opening' });
  const placeRef = useRef(null);

  const open = useCallback(async () => {
    try {
      const found = await post('open');
      setPerson(found);
      if (found.checkedInAt) { setStep({ name: 'done', at: found.checkedInAt }); return; }
      if (!found.hasFace) { setStep({ name: 'closed', text: 'Your face photo is not added yet. Tell the office.' }); return; }
      loadFaceReader().catch(() => {}); // gets ready while they read the page
      setStep({ name: 'ready' });
    } catch (error) {
      setStep({ name: 'closed', text: error.message, retry: error.status !== 404 });
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request finishes
  useEffect(() => { open(); }, [open]);

  const start = async () => {
    setStep({ name: 'locating' });
    try {
      placeRef.current = await findPlace();
      await post('place', placeRef.current);
      setStep({ name: 'camera' });
    } catch (error) {
      setStep({ name: 'ready', problem: error.message });
    }
  };
  const onProblem = useCallback(text => setStep({ name: 'ready', problem: text }), []);
  const onFace = useCallback(async (face, photo) => {
    setStep({ name: 'saving' });
    try {
      const { checkedInAt } = await post('check-in', { ...placeRef.current, face, photo });
      setStep({ name: 'done', at: checkedInAt });
    } catch (error) {
      setStep({ name: 'ready', problem: error.message });
    }
  }, []);

  return (
    <main className="rates-page">
      <div className="container">
        <div className="brand"><TreeLogo />{BUSINESS.displayName}</div>
        <section className="card check-in">
          <h1>{person ? person.name : 'Attendance'}</h1>
          {step.name === 'opening' && <p>Opening…</p>}
          {step.name === 'closed' && <><p role="alert">{step.text}</p>{step.retry && <Button onClick={open}>Try again</Button>}</>}
          {step.name === 'ready' && (
            <>
              {step.problem && <p className="banner" role="alert">{step.problem}</p>}
              <p>Stand at the office, then check in with your face.</p>
              <Button variant="primary" icon={ScanFace} onClick={start}>{step.problem ? 'Try again' : 'Check in'}</Button>
              <p className="muted small">Your photo, location and time are saved for the office. Photos are deleted after 60 days.</p>
            </>
          )}
          {step.name === 'locating' && <p role="status"><MapPin size={20} aria-hidden="true" /> Checking your location. This can take 15 seconds…</p>}
          {step.name === 'camera' && <Camera onFace={onFace} onProblem={onProblem} />}
          {step.name === 'saving' && <p role="status">Checking your face…</p>}
          {step.name === 'done' && <p className="checked-in" role="status"><CircleCheck size={48} aria-hidden="true" /><strong>Checked in at {showTime(step.at)}</strong>You are done for today.</p>}
        </section>
      </div>
    </main>
  );
}
