import { useEffect, useState } from 'react';
import { Download, Eye, FileCheck, FilePlus2, Link, Plus, Save, Trash2 } from 'lucide-react';
import { Button, Field, PageHeader } from '../components/ui';
import { DOC_TYPES } from '../lib/docTypes';
import { WORK_ORDER_CUSTOMER } from '../business';
import FileDrop from '../components/FileDrop';
import LivePreview from '../components/LivePreview';
import { blankItem, documentProblems, documentTotals, fromIso, gstinProblem, money, splitTax, toIso } from '../lib/gst';
import { readDocument, readFile } from '../lib/extract';

const WIDE = window.matchMedia('(min-width: 1000px)');

function useWideScreen() {
  const [wide, setWide] = useState(WIDE.matches);
  useEffect(() => {
    const update = () => setWide(WIDE.matches);
    WIDE.addEventListener('change', update);
    return () => WIDE.removeEventListener('change', update);
  }, []);
  return wide;
}

const readPreviewChoice = () => {
  try { return localStorage.getItem('show_preview') !== 'no'; } catch { return true; }
};

export default function Editor({ type, doc, totals, status, saving, customers, ledgerEntry, onChange, onNew, onSave, onPreview, onDownload, onMakeInvoice, onShare }) {
  const [problems, setProblems] = useState({});
  const [upload, setUpload] = useState({ busy: false, message: '', failed: false });
  const [downloading, setDownloading] = useState(false);
  const wide = useWideScreen();
  const [showPreview, setShowPreview] = useState(readPreviewChoice);
  const live = wide && showPreview;
  const isInvoice = type === 'GST';
  const isOrder = type === 'WorkOrder';
  const isQuote = type === 'Quotation';
  const { word, title } = DOC_TYPES[type];

  const set = (field, value) => {
    onChange({ [field]: value });
    setProblems(p => ({ ...p, [field]: undefined }));
  };
  const bind = field => ({ value: doc[field] ?? '', onChange: e => set(field, e.target.value), error: problems[field] });
  const setItem = (index, field, value) => set('items', doc.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)));

  const addItem = () => {
    set('items', [...doc.items, blankItem(doc.items.length + 1)]);
    requestAnimationFrame(() => document.querySelector('.items li:last-child textarea')?.focus());
  };

  // Shows what is missing, or runs the action when the form is complete.
  const whenComplete = action => {
    const found = documentProblems(doc);
    setProblems(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], .items-error')?.focus());
      return;
    }
    action();
  };
  const handleSave = () => whenComplete(onSave);
  const handleDownload = async () => {
    setDownloading(true);
    await onDownload();
    setDownloading(false);
  };

  const handleFile = async file => {
    setUpload({ busy: true, message: `Reading ${file.name}…`, failed: false });
    try {
      const { order, updates } = readDocument(await readFile(file), doc, customers);
      // A quotation keeps its own number and date.
      if (isQuote) { delete updates.invoiceNo; delete updates.date; }
      const found = Object.keys(updates).length;
      if (found && isOrder) Object.assign(updates, WORK_ORDER_CUSTOMER);
      if (found) onChange(updates);
      if (order?.received) {
        const total = updates.items ? documentTotals({ ...doc, ...updates }).total : 0;
        const missing = [['customerName', 'customer name'], ['customerAddress', 'address'], ['customerGstn', 'GSTIN'], ['woDate', 'work order date'], ['items', 'items']].filter(([k]) => !updates[k]).map(([, label]) => label);
        const differs = total && order.total && Math.abs(total - order.total) > 1;
        setUpload({
          busy: false, failed: Boolean(missing.length || differs),
          message: `Filled from work order ${order.workOrderNo}. ${missing.length ? `Could not find: ${missing.join(', ')}. ` : ''}${differs ? `The order total is ${money(order.total)}, but these items come to ${money(total)}. ` : ''}Check the details, and set your invoice number and date.`,
        });
        return;
      }
      setUpload({
        busy: false, failed: found < 3,
        message: found && found < 3 ? `Only ${found} ${found === 1 ? 'detail' : 'details'} could be read. Upload the PDF file itself, or a closer and clearer picture of the page.` : found ? `Filled in ${found} ${found === 1 ? 'field' : 'fields'}. Check them against the original.` : 'No invoice details were found in this file. Fill in the form by hand.',
      });
    } catch (error) {
      console.error('Reading the file failed:', error);
      setUpload({ busy: false, failed: true, message: error.message || 'The file could not be read.' });
    }
  };

  const togglePreview = e => {
    setShowPreview(e.target.checked);
    try { localStorage.setItem('show_preview', e.target.checked ? 'yes' : 'no'); } catch { /* storage is optional */ }
  };

  const saveLabel = saving ? 'Saving…' : `Save ${word}`;

  return (
    <div className="editor">
      <PageHeader
        title={<>{title} {doc.invoiceNo} <span className={`tag tag-${status.tone}`}>{status.text}</span></>}
        description={isQuote ? 'Give the customer your price before the work. It does not count as a sale.' : 'Add the customer and items. GST is calculated for you.'}
      >
        {wide && <label className="switch btn btn-secondary"><input type="checkbox" role="switch" checked={showPreview} onChange={togglePreview} /> Live preview</label>}
        {isQuote && <Button icon={Link} onClick={() => whenComplete(onShare)} disabled={saving}>Share link</Button>}
        {isQuote && <Button icon={FileCheck} onClick={onMakeInvoice}>Make invoice</Button>}
        <Button icon={FilePlus2} onClick={onNew}>{`New ${word}`}</Button>
      </PageHeader>

      <div className={`editor-grid ${live ? 'with-preview' : ''}`}>
        <div className="editor-form">
          <FileDrop title="Fill from a PDF or photo" status={upload} onFile={handleFile}
            hint={!isOrder ? <><span className="wide-only">Drag a file here or choose one. </span>{`It reads the customer${isQuote ? '' : ', date'} and items into this ${word}.`}</> : <><span className="wide-only">Drag the work order you received here, or choose the file. </span>It fills in the order number, date and items. The customer is always Blue Star.</>} />

          <section className="card">
            <h2>Customer</h2>
            <div className="fields">
              <Field label="Customer name" {...bind('customerName')} />
              <Field label="GSTIN" hint="Leave empty if not registered" warning={gstinProblem(doc.customerGstn)} {...bind('customerGstn')} onChange={e => set('customerGstn', e.target.value.toUpperCase())} />
              <Field label="Address" as="textarea" rows={3} className="wide" {...bind('customerAddress')} />
              <Field label="Mobile number" type="tel" hint="Used for the WhatsApp message" {...bind('mobileNo')} />
              <Field label="Email" type="email" {...bind('customerEmail')} />
            </div>
          </section>

          <section className="card">
            <h2>{title} details</h2>
            <div className="fields">
              {isOrder && <>
                <Field label="Work order number" {...bind('workOrderNo')} />
                <Field label="Work order date" type="date" {...bind('woDate')} value={toIso(doc.woDate)} onChange={e => set('woDate', fromIso(e.target.value))} />
              </>}
              <Field label={isQuote ? 'Quotation number' : 'Invoice number'} {...bind('invoiceNo')} />
              <Field label={isQuote ? 'Quotation date' : 'Invoice date'} type="date" {...bind('date')} value={toIso(doc.date)} onChange={e => set('date', fromIso(e.target.value))} />
              {isQuote && <Field label="Valid until" type="date" {...bind('validUntil')} value={toIso(doc.validUntil)} onChange={e => set('validUntil', fromIso(e.target.value))} />}
              {isInvoice && <Field label="Brand complaint number" {...bind('brandComplaintNo')} />}
              <Field label="Place of supply" as="select" {...bind('supply')} value={doc.supply || 'auto'} hint={totals.inter ? 'IGST applies' : 'CGST + SGST applies'}>
                <option value="auto">Decide from GSTIN</option>
                <option value="intra">Same state</option>
                <option value="inter">Another state</option>
              </Field>
            </div>
            {isQuote && <div className="fields"><Field label="Notes for the customer" as="textarea" rows={3} className="wide notes" hint="Optional. Up to 12 lines, printed at the bottom. For example advance or warranty terms." {...bind('terms')} /></div>}
            {isOrder && (
              <label className="check">
                <input type="checkbox" checked={doc.addToLedger !== false} onChange={e => set('addToLedger', e.target.checked)} />
                <span>Add to the CA sales ledger<small>{doc.addToLedger === false && ledgerEntry
                  ? `${doc.invoiceNo} is already in the ledger. Delete it there if it should not count.`
                  : 'Turn this off if the sale is billed on a separate invoice.'}</small></span>
              </label>
            )}
          </section>

          <section className="card">
            <h2>Items and services</h2>
            {problems.items && <p className="note note-error items-error" tabIndex={-1} role="alert">{problems.items}</p>}
            <ol className="items">
              {doc.items.map((item, i) => {
                const bindItem = field => ({ value: item[field] ?? '', onChange: e => setItem(i, field, e.target.value) });
                const line = splitTax(Number(item.qty) * Number(item.unitCost), item.gstRate, totals.inter);
                return (
                  <li key={i}>
                    <div className="item-head">
                      <h3>Item {i + 1}</h3>
                      <button type="button" className="icon-btn danger" aria-label={`Remove item ${i + 1}`} onClick={() => set('items', doc.items.filter((_, n) => n !== i))}><Trash2 size={18} /></button>
                    </div>
                    <Field label="Description" as="textarea" rows={2} className="item-desc" {...bindItem('description')} />
                    <Field label="Quantity" type="number" min="0" step="any" inputMode="decimal" {...bindItem('qty')} />
                    {isOrder && <Field label="Line no." inputMode="numeric" placeholder={String(i + 1)} {...bindItem('lineNo')} />}
                    {isOrder && <Field label="Unit" {...bindItem('uom')} />}
                    <Field label="Rate (₹)" type="number" min="0" step="any" inputMode="decimal" {...bindItem('unitCost')} />
                    <Field label="GST %" type="number" min="0" step="any" inputMode="decimal" {...bindItem('gstRate')} />
                    <Field label="HSN/SAC" {...bindItem('hsn')} />
                    {isOrder && <Field label="Tax code" {...bindItem('taxCode')} />}
                    <div className="item-total">
                      <span className="muted small">Total with GST</span>
                      <strong>{money(line.total)}</strong>
                    </div>
                  </li>
                );
              })}
            </ol>
            <Button icon={Plus} onClick={addItem}>Add item</Button>
            <dl className="totals">
              <div><dt>Taxable value</dt><dd>{money(totals.taxable)}</dd></div>
              {totals.inter
                ? <div><dt>IGST</dt><dd>{money(totals.igst)}</dd></div>
                : <><div><dt>CGST</dt><dd>{money(totals.cgst)}</dd></div><div><dt>SGST</dt><dd>{money(totals.sgst)}</dd></div></>}
              <div className="grand"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
            </dl>
          </section>
        </div>

        <aside className="card pane" aria-label="Total and preview">
          <div className="pane-head">
            <div><span className="muted small">Total with GST</span><strong>{money(totals.total)}</strong></div>
            <div className="actions">
              <Button icon={Download} onClick={() => whenComplete(handleDownload)} disabled={downloading}>{downloading ? 'Preparing…' : 'Download PDF'}</Button>
              <Button variant="primary" icon={Save} onClick={handleSave} disabled={saving} className="save-main">{saveLabel}</Button>
            </div>
          </div>
          {live
            ? <LivePreview type={type} doc={doc} />
            : <Button icon={Eye} onClick={onPreview}>Preview PDF</Button>}
          {!live && <p className="muted small">Previewing does not save anything. Bank details come from <a href="#business">Settings</a>.</p>}
        </aside>
      </div>

      <div className="save-bar">
        <div><span className="muted small">Total</span><strong>{money(totals.total)}</strong></div>
        <Button variant="primary" icon={Save} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  );
}
