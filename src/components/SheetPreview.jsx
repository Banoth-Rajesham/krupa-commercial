import { FileSpreadsheet } from 'lucide-react';
import { Button, Modal } from './ui';

const SCREEN_STYLE = '<style>body{margin:16px;font:14px Calibri,Arial,sans-serif;color:#000;background:#fff}td{white-space:nowrap}</style>';

// Shows the same sheet that the export writes. The frame is sandboxed, so nothing in it can run.
export default function SheetPreview({ title, html, canExport, onExport, onClose }) {
  return (
    <Modal kind="sheet" title={title} onClose={onClose}
      footer={<>
        <Button onClick={onClose}>Close</Button>
        <Button variant="primary" icon={FileSpreadsheet} onClick={onExport} disabled={!canExport}>Download Excel</Button>
      </>}>
      {!canExport && <p className="muted">There are no entries yet. This is how your sheet will look.</p>}
      <iframe className="sheet" title={title} sandbox="" srcDoc={html.replace('</head>', `${SCREEN_STYLE}</head>`)} />
    </Modal>
  );
}
