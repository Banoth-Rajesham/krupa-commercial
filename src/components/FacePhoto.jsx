import { useEffect, useRef, useState } from 'react';
import { Camera, CircleCheck, Image as ImageIcon, SwitchCamera } from 'lucide-react';
import { drawToCanvas, faceFromFile } from '../lib/face';
import { Button } from './ui';

function CameraView({ onPhoto, onProblem, onCancel }) {
  const video = useRef(null);
  const [side, setSide] = useState('environment'); // the back camera of a phone. A laptop uses the one it has
  const [view, setView] = useState({ ready: false, mirror: false, several: false });

  useEffect(() => {
    let stream = null;
    let stopped = false;
    const run = async () => {
      if (!navigator.mediaDevices) throw new Error('This browser cannot open the camera here. Choose a photo instead.');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: side, width: { ideal: 1280 } } })
        .catch(() => { throw new Error('The camera did not open. Allow Camera for this website in your browser settings, or choose a photo instead.'); });
      if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
      video.current.srcObject = stream;
      await video.current.play();
      const cameras = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      // Like a mirror, except with the back camera. The saved photo is never mirrored.
      if (!stopped) setView({ ready: true, mirror: stream.getVideoTracks()[0].getSettings().facingMode !== 'environment', several: cameras.length > 1 });
    };
    run().catch(error => { if (!stopped) onProblem(error.message); });
    return () => { stopped = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [side, onProblem]);

  const take = () => {
    const { videoWidth, videoHeight } = video.current;
    drawToCanvas(video.current, videoWidth, videoHeight, 1000).toBlob(photo => (photo ? onPhoto(photo) : onProblem('The photo was not taken. Try again.')), 'image/jpeg', 0.92);
  };
  const turn = () => { setView(v => ({ ...v, ready: false })); setSide(s => (s === 'environment' ? 'user' : 'environment')); };

  return (
    <>
      <div className={`photo-frame ${view.mirror ? 'is-mirror' : ''}`}>
        <video ref={video} playsInline muted aria-label="Camera" />
        {view.several && <button type="button" className="icon-btn" aria-label="Use the other camera" onClick={turn}><SwitchCamera size={22} /></button>}
      </div>
      <div className="actions">
        <Button variant="primary" icon={Camera} onClick={take} disabled={!view.ready}>{view.ready ? 'Take photo' : 'Opening camera…'}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </>
  );
}

// Takes a photo with the camera or from the device, and checks at once that it shows one face.
// onFace gets the face when it is good, nothing when there is none, and busy while it is being checked.
export default function FacePhoto({ label, onFace, error }) {
  const [camera, setCamera] = useState(false);
  const [photo, setPhoto] = useState({ url: '', status: '', problem: '' });
  const latest = useRef(0);

  useEffect(() => () => { if (photo.url) URL.revokeObjectURL(photo.url); }, [photo.url]);
  useEffect(() => () => { latest.current = -1; }, []); // the window was closed while a photo was being checked

  const check = async file => {
    const turn = ++latest.current;
    const url = URL.createObjectURL(file);
    setCamera(false);
    setPhoto({ url, status: 'checking', problem: '' });
    onFace(null, true);
    let face = null;
    let problem = '';
    try { face = await faceFromFile(file); } catch (e) { problem = e.message; }
    if (latest.current !== turn) return;
    setPhoto({ url, status: face ? 'good' : 'bad', problem });
    onFace(face, false);
  };
  const [cameraProblem] = useState(() => problem => { setCamera(false); setPhoto(p => ({ ...p, problem })); });
  const choose = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) check(file);
  };
  const problem = !camera && (photo.problem || error);

  return (
    <div className="wide face-photo" role="group" aria-label={label}>
      <p className="face-photo-label">{label}</p>
      {camera
        ? <CameraView onPhoto={check} onProblem={cameraProblem} onCancel={() => setCamera(false)} />
        : <>
            {photo.url && <div className="photo-frame"><img src={photo.url} alt="The chosen face" /></div>}
            <div className="actions">
              <Button variant={photo.url ? 'secondary' : 'primary'} icon={Camera} onClick={() => { setPhoto(p => ({ ...p, problem: '' })); setCamera(true); }}>{photo.url ? 'Take again' : 'Take photo'}</Button>
              <label className="btn btn-secondary"><ImageIcon size={18} aria-hidden="true" /> Choose photo<input type="file" className="sr-only" accept="image/*" onChange={choose} /></label>
            </div>
          </>}
      <p className={`note ${problem ? 'note-error' : photo.status === 'good' ? 'note-good' : ''}`} role="status">
        {problem || { checking: 'Checking the face…', good: <><CircleCheck size={16} aria-hidden="true" /> Face found. This photo is good.</> }[photo.status] || 'One clear photo from the front, without a cap, mask or sunglasses'}
      </p>
    </div>
  );
}
