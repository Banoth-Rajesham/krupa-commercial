import { Download, FileCheck, FolderOpen, Link, Trash2 } from 'lucide-react';
import { Button } from './ui';
import { money, showDate } from '../lib/gst';
import { DOC_TYPES } from '../lib/docTypes';

export default function DocumentTable({ records, onOpen, onDownload, onDelete, onMakeInvoice, onShare, invoicedAs, showType }) {
  return (
    <div className="table-wrap">
      <table className="stack docs">
        <thead>
          <tr><th>Number</th><th>Customer</th><th>Date</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr>
        </thead>
        <tbody>
          {records.map(r => (
            <tr key={`${r.type}-${r.id}`}>
              <td data-label="Number"><strong className="nowrap">{r.id}</strong>{showType && <span className="sub">{DOC_TYPES[r.type]?.title || r.type}</span>}{invoicedAs?.(r) && <span className="sub">Invoiced as {invoicedAs(r)}</span>}</td>
              <td data-label="Customer">{r.customerName || '-'}</td>
              <td data-label="Date" className="nowrap">{showDate(r.date)}</td>
              <td data-label="Total" className="num">{money(r.amount)}</td>
              <td className="row-actions">
                {r.data ? <>
                  {onMakeInvoice && !invoicedAs?.(r) && <Button variant="quiet" icon={FileCheck} onClick={() => onMakeInvoice(r.data)} aria-label={`Make invoice from ${r.id}`}>Make invoice</Button>}
                  <Button variant="quiet" className="row-open" icon={FolderOpen} onClick={() => onOpen(r)} aria-label={`Open ${r.id}`}>Open</Button>
                  <Button variant="quiet" icon={Download} onClick={() => onDownload(r)} aria-label={`Download PDF of ${r.id}`}>PDF</Button>
                  {onShare && <Button variant="quiet" icon={Link} onClick={() => onShare(r)} aria-label={`Share link of ${r.id}`}>Share</Button>}
                </> : <span className="muted small">Summary only</span>}
                {onDelete && <Button variant="quiet" icon={Trash2} onClick={() => onDelete(r)} aria-label={`Delete ${r.id}`}>Delete</Button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
