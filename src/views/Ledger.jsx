import { useState } from 'react';
import { Eye, FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Confirm, Empty, Field, LongList, Modal, PageHeader, Stats, Tabs } from '../components/ui';
import { billGst, fromIso, gstinProblem, isInterState, money, monthOf, monthOrder, showDate, splitTax, toIso, todayStr } from '../lib/gst';
import { excelFile, ledgerSheet, saveFile } from '../lib/files';
import { readFile, readLedgerBill } from '../lib/extract';
import FileDrop from '../components/FileDrop';
import SheetPreview from '../components/SheetPreview';

const emptyEntry = { name: '', gstin: '', invoiceNo: '', date: todayStr(), hsn: '', rate: 18, taxableValue: '', supply: 'auto' };
const sameText = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

// scan holds what was read from an uploaded bill
function EntryPanel({ entry, scan, startType, bills, sellerGstin, onSave, onClose }) {
  const [type, setType] = useState(startType);
  const party = type === 'Sales' ? 'Customer' : 'Supplier';
  const [form, setForm] = useState(() => (entry
    ? { ...entry, date: showDate(entry.date), supply: Number(entry.igst) > 0 ? 'inter' : 'intra' }
    : scan
      ? { name: scan.names[startType], gstin: scan.gstin, invoiceNo: scan.invoiceNo, date: scan.date, hsn: scan.hsn, rate: scan.rate ?? '', taxableValue: scan.taxableValue ?? '', supply: scan.supply || 'auto' }
      : emptyEntry));
  const [busy, setBusy] = useState(false);
  const bind = field => ({ value: form[field] ?? '', onChange: e => setForm(f => ({ ...f, [field]: e.target.value })) });
  const inter = isInterState(form.supply, sellerGstin, form.gstin);
  const tax = splitTax(form.taxableValue, form.rate, inter);

  // The other party's name depends on whether this is a sale or a purchase.
  const changeType = next => {
    if (scan) setForm(f => (f.name === scan.names[type] ? { ...f, name: scan.names[next] } : f));
    setType(next);
  };
  const missing = scan && [[scan.names[type], `${party.toLowerCase()} name`], [scan.invoiceNo, 'invoice number'], [scan.date, 'date'], [scan.taxableValue, 'amounts']].filter(([v]) => !v).map(([, label]) => label);
  const wrongSide = scan?.looksLike && scan.looksLike !== type;
  const offTotal = scan?.billTotal && Number(form.taxableValue) > 0 && Math.abs(scan.billTotal - tax.total) > 1;
  const duplicate = form.invoiceNo && bills.find(b => b.id !== entry?.id && b.type === type && sameText(b.invoiceNo, form.invoiceNo)
    && (type === 'Sales' || sameText(b.name, form.name) || (form.gstin && sameText(b.gstin, form.gstin))));

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    const { supply: _SUPPLY, ...rest } = form;
    const saved = await onSave({
      ...rest, id: entry?.id || crypto.randomUUID(), type, month: monthOf(form.date),
      taxableValue: tax.taxable, cgst: tax.cgst, sgst: tax.sgst, igst: tax.igst, totalValue: tax.total,
    });
    setBusy(false);
    if (saved) onClose(saved);
  };

  return (
    <Modal kind="panel" title={`${entry ? 'Edit' : 'Add'} ${type === 'Sales' ? 'sale' : 'purchase'}`} onClose={() => onClose()}
      footer={<><Button onClick={() => onClose()}>Cancel</Button><Button variant="primary" type="submit" form="entry-form" disabled={busy}>{busy ? 'Saving…' : entry ? 'Save changes' : 'Add to ledger'}</Button></>}>
      <form id="entry-form" className="fields" onSubmit={submit}>
        {!entry && <div className="wide"><Tabs label="Type of bill" options={[['Sales', 'Sale'], ['Purchase', 'Purchase']]} value={type} onChange={changeType} /></div>}
        {scan && <p className="wide note" role="status">Read from {scan.fileName}. {missing.length ? `Could not find: ${missing.join(', ')}. ` : ''}Check everything against the bill before you add it.</p>}
        {scan && !scan.taxableValue && <p className="wide note note-warning">{scan.billTotal ? `The bill total looks like ${money(scan.billTotal)}. ` : ''}Type the taxable value and GST rate. If the bill has more than one GST rate, add one entry for each rate.</p>}
        {wrongSide && <p className="wide note note-warning">Your GSTIN is printed as the {type === 'Sales' ? 'buyer' : 'seller'} on this bill, so it looks like a {type === 'Sales' ? 'purchase' : 'sale'}.</p>}
        {duplicate && <p className="wide note note-warning">{duplicate.invoiceNo} for {duplicate.name} is already in {type === 'Sales' ? 'Sales' : 'Purchases'} ({duplicate.month}). Adding it again counts it twice.</p>}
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
        {offTotal && <p className="wide note note-warning">The bill total looks like {money(scan.billTotal)}, which is different from this entry.</p>}
      </form>
    </Modal>
  );
}

export default function Ledger({ bills, sellerGstin, onSave, onDelete, notify }) {
  const [type, setType] = useState('Sales');
  const [month, setMonth] = useState(() => monthOf(todayStr()));
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [upload, setUpload] = useState({ busy: false, message: '', failed: false });
  const [previewing, setPreviewing] = useState(false);

  const months = [...new Set([monthOf(todayStr()), ...bills.map(b => b.month).filter(Boolean)])].sort((a, b) => monthOrder(b) - monthOrder(a));
  const inMonth = bills.filter(b => month === 'all' || b.month === month);
  const shown = inMonth.filter(b => b.type === type);
  const sum = get => shown.reduce((total, b) => total + (Number(get(b)) || 0), 0);
  const party = type === 'Sales' ? 'Customer' : 'Supplier';

  const handleFile = async (file, count) => {
    setUpload({ busy: true, message: `Reading ${file.name}…`, failed: false });
    try {
      const scan = readLedgerBill(await readFile(file), sellerGstin);
      setUpload({ busy: false, failed: false, message: count > 1 ? `Only ${file.name} was read. Add bills one at a time.` : '' });
      setPanel({ scan: { ...scan, fileName: file.name } });
    } catch (error) {
      console.error('Reading the bill failed:', error);
      setUpload({ busy: false, failed: true, message: error.message || 'The file could not be read.' });
    }
  };

  // Show the new entry even when the bill belongs to another month or to the other tab.
  const closePanel = saved => {
    setPanel(null);
    if (!saved?.id) return;
    setType(saved.type);
    if (month !== 'all' && saved.month) setMonth(saved.month);
    notify(`${saved.invoiceNo} saved in ${saved.type === 'Sales' ? 'Sales' : 'Purchases'}, ${saved.month}.`);
  };

  const exportExcel = async () => {
    try {
      await saveFile(excelFile(ledgerSheet(inMonth, showDate)), `CA-ledger-${month === 'all' ? 'all-months' : month}.xls`);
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
        <Button icon={Eye} onClick={() => setPreviewing(true)}>Preview Excel</Button>
        <Button variant="primary" icon={FileSpreadsheet} onClick={exportExcel} disabled={!inMonth.length}>Export for CA</Button>
      </PageHeader>

      <Stats items={[
        ['Taxable value', money(sum(b => b.taxableValue))], ['GST', money(sum(billGst))],
        ['Total with GST', money(sum(b => b.totalValue))], ['Entries', shown.length],
      ]} />

      <FileDrop title="Add a bill from a PDF or photo" status={upload} onFile={handleFile} hint={<><span className="wide-only">Drag a bill here or choose one. </span>You check the details before it is added.</>}>
        <Tabs label="Add the bill as" options={[['Sales', 'Sale'], ['Purchase', 'Purchase']]} value={type} onChange={setType} />
      </FileDrop>

      <section className="card">
        <div className="toolbar">
          <Tabs label="Ledger" options={[['Sales', 'Sales'], ['Purchase', 'Purchases']]} value={type} onChange={setType} />
          <Button icon={Plus} onClick={() => setPanel({})}>{type === 'Sales' ? 'Add sale' : 'Add purchase'}</Button>
        </div>
        {shown.length ? (
          <LongList key={`${type} ${month}`} items={shown}>{part => <div className="table-wrap">
            <table className="stack">
              <thead><tr><th>{party}</th><th>Invoice</th><th>Date</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {part.map(b => (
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
          </div>}</LongList>
        ) : <Empty title={`No ${type === 'Sales' ? 'sales' : 'purchases'} ${month === 'all' ? 'yet' : `in ${month}`}`}>
              <p>{type === 'Sales' ? 'Saved invoices and work orders are added here automatically.' : 'Add your supplier bills so your CA can claim the credit.'}</p>
            </Empty>}
      </section>

      {panel && <EntryPanel entry={panel.entry} scan={panel.scan} startType={type} bills={bills} sellerGstin={sellerGstin} onSave={onSave} onClose={closePanel} />}
      {previewing && <SheetPreview title={`CA ledger, ${month === 'all' ? 'all months' : month}`} html={ledgerSheet(inMonth, showDate)} canExport={inMonth.length > 0} onExport={exportExcel} onClose={() => setPreviewing(false)} />}
      {deleting && <Confirm danger title="Delete this entry?" action="Delete entry" message={`${deleting.invoiceNo || 'This entry'} for ${deleting.name} will be removed from the ledger and the CA export. This cannot be undone.`} onConfirm={() => onDelete(deleting.id)} onClose={() => setDeleting(null)} />}
    </>
  );
}
