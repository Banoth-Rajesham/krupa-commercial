import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal } from './ui';
import { buildPdf } from '../lib/files';

export default function PdfPreview({ type, doc, onDownload, onClose }) {
  const pages = useRef(null);
  const [status, setStatus] = useState('Preparing the PDF…');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const blob = await buildPdf(type, doc);
        const { renderPdf } = await import('../lib/pdf');
        await renderPdf(blob, pages.current, () => cancelled);
        if (!cancelled) setStatus('');
      } catch (error) {
        console.error('PDF preview failed:', error);
        if (!cancelled) setStatus('The preview could not be shown. You can still download the PDF.');
      }
    })();
    return () => { cancelled = true; };
  }, [type, doc]);

  return (
    <Modal
      kind="preview"
      title={`Preview ${doc.invoiceNo || 'draft'}`}
      onClose={onClose}
      footer={<><Button onClick={onClose}>Close</Button><Button variant="primary" icon={Download} onClick={onDownload}>Download PDF</Button></>}
    >
      {status && <p role="status" className="muted">{status}</p>}
      <div ref={pages} className="pdf-pages" />
    </Modal>
  );
}
