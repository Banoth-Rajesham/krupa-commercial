import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';

const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');

// A card that takes a file by drag and drop, or from the file picker.
export default function FileDrop({ title, hint, status, onFile, accept = 'application/pdf,image/*', children }) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const { busy, message, failed } = status;

  // A file dropped outside the card would otherwise replace the whole page with that file.
  useEffect(() => {
    const stop = e => { if (hasFiles(e)) e.preventDefault(); };
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, []);

  const move = step => e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth.current = Math.max(0, depth.current + step);
    setOver(depth.current > 0);
  };
  const drop = e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    if (!busy && e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0], e.dataTransfer.files.length);
  };
  const choose = e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onFile(file, 1);
  };

  return (
    <section className={`card autofill ${over && !busy ? 'is-over' : ''}`} aria-label={title} onDragEnter={move(1)} onDragLeave={move(-1)} onDrop={drop}>
      <div>
        <h2>{title}</h2>
        <p className="muted" role="status">{over && !busy ? 'Drop the file to read it.' : message ? <span className={failed ? 'note-error' : ''}>{message}</span> : hint}</p>
      </div>
      {children}
      <label className={`btn btn-secondary ${busy ? 'is-disabled' : ''}`}>
        <Upload size={18} aria-hidden="true" /> {busy ? 'Reading…' : 'Choose a file'}
        <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={choose} />
      </label>
    </section>
  );
}
