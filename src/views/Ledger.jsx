import { useState } from 'react';
import { FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Confirm, Empty, Field, Modal, PageHeader, Stats, Tabs } from '../components/ui';
import { billGst, fromIso, gstinProblem, isInterState, money, monthOf, monthOrder, showDate, splitTax, toIso, todayStr } from '../lib/gst';
import { ledgerExcel, saveFile } from '../lib/files';

function EntryPanel({ entry, type, sellerGstin, onSave, onClose }) {
  const party = type === 'Sales' ? 'Customer' : 'Supplier';
  const [form, setForm] = useState(() => (entry
    ? { ...entry, date: showDate(entry.date), supply: Number(entry.igst) > 0 ? 'inter' : 'intra' }
    : { name: '', gstin: '', invoiceNo: '', date: todayStr(), hsn: '', rate: 18, taxableValue: '', supply: 'auto' }));
  const [busy, setBusy] = useState(false);
  const bind = field => ({ value: form[field] ?? '', onChange: e => setForm(f => ({ ...f, [field]: e.target.value })) });
  const inter = isInterState(form.supply, sellerGstin, form.gstin);
  const tax = splitTax(form.taxableValue, form.rate, inter);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    const { supply: _SUPPLY, ...rest } = form;
    const saved = await onSave({
      ...rest, id: entry?.id || crypto.randomUUID(), type, month: monthOf(form.date),
      taxableValue: tax.taxable, cgst: tax.cgst, sgst: tax.sgst, igst: tax.igst, totalValue: tax.total,
    });
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Modal kind="panel" title={`${entry ? 'Edit' : 'Add'} ${type === 'Sales' ? 'sale' : 'purchase'}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="entry-form" disabled={busy}>{busy ? 'Saving…' : entry ? 'Save changes' : 'Add to ledger'}</Button></>}>
      <form id="entry-form" className="fields" onSubmit={submit}>
        <Field label={`${party} name`} className="wide" required {...bind('name')} />
        <Field label={`${party} GSTIN`} className="wide" warning={gstinProblem(form.gstin)} {...bind('gstin')} onChange={e => setForm(f => ({ ...f, gstin: e.target.value.toUpperCase() }))} />
        <Field label="Invoice number" required {...bind('invoiceNo')} />
        <Field label="Invoice date" type="date" required value={toIso(form.date)} onChange={e => setForm(f => ({ ...f, date: fromIso(e.target.value) }))} />
        <Field label="Taxable value (₹)" type="number" min="0.01" step="0.01" required {...bind('taxableValue')} />
        <Field label="GST rate (%)" type="number" min="0" step="any" required {...bind('rate')} />
        <Field label="HSN/SAC" {...bind('hsn')} />
        <Field label="Place of supply" as="select" {...bind('supply')}>
          <option value="auto">Decide from GSTIN</option><option value="intra">Same state</option><option value="inter">Another state</option>
        </Field>
        <p className="wide total-line"><span>{inter ? `IGST ${money(tax.igst)}` : `CGST ${money(tax.cgst)} + SGST ${money(tax.sgst)}`}</span><strong>{money(tax.total)}</strong></p>
      </form>
    </Modal>
  );
}

export default function Ledger({ bills, sellerGstin, onSave, onDelete, notify }) {
  const [type, setType] = useState('Sales');
  const [month, setMonth] = useState(() => monthOf(todayStr()));
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const months = [...new Set([monthOf(todayStr()), ...bills.map(b => b.month).filter(Boolean)])].sort((a, b) => monthOrder(b) - monthOrder(a));
  const inMonth = bills.filter(b => month === 'all' || b.month === month);
  const shown = inMonth.filter(b => b.type === type);
  const sum = get => shown.reduce((total, b) => total + (Number(get(b)) || 0), 0);
  const party = type === 'Sales' ? 'Customer' : 'Supplier';

  const exportExcel = async () => {
    try {
      await saveFile(ledgerExcel(inMonth, showDate), `CA-ledger-${month === 'all' ? 'all-months' : month}.xls`);
    } catch (error) {
      notify(error.message || 'The export did not finish.', 'error');
    }
  };

  return (
    <>
      <PageHeader title="CA ledger" description="Sales and purchases, ready for your CA">
        <select aria-label="Month" value={month} onChange={e => setMonth(e.target.value)}>
          {months.map(m => <option key={m}>{m}</option>)}
          <option value="all">All months</option>
        </select>
        <Button variant="primary" icon={FileSpreadsheet} onClick={exportExcel} disabled={!inMonth.length}>Export for CA</Button>
      </PageHeader>

      <Stats items={[
        ['Taxable value', money(sum(b => b.taxableValue))], ['GST', money(sum(billGst))],
        ['Total with GST', money(sum(b => b.totalValue))], ['Entries', shown.length],
      ]} />

      <section className="card">
        <div className="toolbar">
          <Tabs label="Ledger" options={[['Sales', 'Sales'], ['Purchase', 'Purchases']]} value={type} onChange={setType} />
          <Button icon={Plus} onClick={() => setPanel({})}>{type === 'Sales' ? 'Add sale' : 'Add purchase'}</Button>
        </div>
        {shown.length ? (
          <div className="table-wrap">
            <table className="stack">
              <thead><tr><th>{party}</th><th>Invoice</th><th>Date</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map(b => (
                  <tr key={b.id}>
                    <td data-label={party}><strong>{b.name}</strong><span className="sub">{b.gstin || 'No GSTIN'}</span></td>
                    <td data-label="Invoice">{b.invoiceNo || '-'}</td>
                    <td data-label="Date" className="nowrap">{showDate(b.date)}</td>
                    <td data-label="Taxable" className="num">{money(b.taxableValue)}</td>
                    <td data-label="CGST" className="num">{money(b.cgst)}</td>
                    <td data-label="SGST" className="num">{money(b.sgst)}</td>
                    <td data-label="IGST" className="num">{money(b.igst)}</td>
                    <td data-label="Total" className="num"><strong>{money(b.totalValue)}</strong></td>
                    <td className="row-actions">
                      <button type="button" className="icon-btn" aria-label={`Edit ${b.invoiceNo || b.name}`} onClick={() => setPanel({ entry: b })}><Pencil size={18} /></button>
                      <button type="button" className="icon-btn danger" aria-label={`Delete ${b.invoiceNo || b.name}`} onClick={() => setDeleting(b)}><Trash2 size={18} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title={`No ${type === 'Sales' ? 'sales' : 'purchases'} ${month === 'all' ? 'yet' : `in ${month}`}`}>
              <p>{type === 'Sales' ? 'Saved invoices are added here automatically.' : 'Add your supplier bills so your CA can claim the credit.'}</p>
            </Empty>}
      </section>

      {panel && <EntryPanel entry={panel.entry} type={type} sellerGstin={sellerGstin} onSave={onSave} onClose={() => setPanel(null)} />}
      {deleting && <Confirm danger title="Delete this entry?" action="Delete entry" message={`${deleting.invoiceNo || 'This entry'} for ${deleting.name} will be removed from the ledger and the CA export. This cannot be undone.`} onConfirm={() => onDelete(deleting.id)} onClose={() => setDeleting(null)} />}
    </>
  );
}
