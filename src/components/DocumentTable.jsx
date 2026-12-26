import { Download, FolderOpen } from 'lucide-react';
import { Button } from './ui';
import { money, showDate } from '../lib/gst';

export default function DocumentTable({ records, onOpen, onDownload, showType }) {
  return (
    <div className="table-wrap">
      <table className="stack">
        <thead>
          <tr><th>Number</th><th>Customer</th>{showType && <th>Type</th>}<th>Date</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {records.map(r => (
            <tr key={`${r.type}-${r.id}`}>
              <td data-label="Number"><strong>{r.id}</strong></td>
              <td data-label="Customer">{r.customerName || '-'}</td>
              {showType && <td data-label="Type">{r.type === 'GST' ? 'Invoice' : 'Work order'}</td>}
              <td data-label="Date">{showDate(r.date)}</td>
              <td data-label="Total" className="num">{money(r.amount)}</td>
              <td className="row-actions">
                {r.data ? <>
                  <Button variant="quiet" icon={FolderOpen} onClick={() => onOpen(r)} aria-label={`Open ${r.id}`}>Open</Button>
                  <Button variant="quiet" icon={Download} onClick={() => onDownload(r)} aria-label={`Download PDF of ${r.id}`}>PDF</Button>
                </> : <span className="muted small">Summary only</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
