import { useEffect, useRef, useState } from 'react';
import { buildPdf } from '../lib/files';

// Shows the real PDF beside the form and redraws it shortly after typing stops.
export default function LivePreview({ type, doc }) {
  const pages = useRef(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const blob = await buildPdf(type, doc);
        if (cancelled) return;
        const { renderPdf } = await import('../lib/pdf');
        // The previous pages stay on screen until the new ones are ready, so nothing flickers.
        await renderPdf(blob, pages.current, () => cancelled);
        if (!cancelled) setState('ready');
      } catch (error) {
        console.error('Live preview failed:', error);
        if (!cancelled) setState('failed');
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [type, doc]);

  return (
    <div className="live" role="region" aria-label="Live preview" tabIndex={0}>
      {state === 'loading' && <p className="muted">Preparing the preview…</p>}
      {state === 'failed' && <p className="note-error" role="alert">The preview could not be updated. Your details are safe, and you can still save.</p>}
      <div ref={pages} className="pdf-pages" />
    </div>
  );
}
