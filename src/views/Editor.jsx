import { useState } from 'react';
import { Eye, FilePlus2, Plus, Save, Trash2, Upload } from 'lucide-react';
import { Button, Field, PageHeader } from '../components/ui';
import { blankItem, documentProblems, fromIso, gstinProblem, money, splitTax, toIso } from '../lib/gst';
import { extractFields, readFileText } from '../lib/extract';

export default function Editor({ type, doc, totals, status, saving, ledgerEntry, onChange, onNew, onSave, onPreview }) {
  const [problems, setProblems] = useState({});
  const [upload, setUpload] = useState({ busy: false, message: '', failed: false });
  const isInvoice = type === 'GST';
  const word = isInvoice ? 'invoice' : 'work order';

  const set = (field, value) => {
    onChange({ [field]: value });
    setProblems(p => ({ ...p, [field]: undefined }));
  };
  const bind = field => ({ value: doc[field] ?? '', onChange: e => set(field, e.target.value), error: problems[field] });
  const setItem = (index, field, value) => set('items', doc.items.map((item, i) => (i === index ? { ...item, [field]: value } : item)));

  const handleSave = () => {
    const found = documentProblems(doc);
    setProblems(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], .items-error')?.focus());
      return;
    }
    onSave();
  };

  const handleFile = async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUpload({ busy: true, message: `Reading ${file.name}…`, failed: false });
    try {
      const updates = extractFields(await readFileText(file), doc.fromGstn);
      const found = Object.keys(updates).length;
      if (found) onChange(updates);
      setUpload({
        busy: false, failed: !found,
        message: found ? `Filled in ${found} ${found === 1 ? 'field' : 'fields'}. Check them against the original.` : 'No invoice details were found in this file. Fill in the form by hand.',
      });
    } catch (error) {
      console.error('Reading the file failed:', error);
      setUpload({ busy: false, failed: true, message: error.message || 'The file could not be read.' });
    }
  };

  const saveLabel = saving ? 'Saving…' : `Save ${word}`;

  return (
    <div className="editor">
      <PageHeader
        title={<>{isInvoice ? 'Invoice' : 'Work order'} {doc.invoiceNo} <span className={`tag tag-${status.tone}`}>{status.text}</span></>}
        description="Add the customer and items. GST is calculated for you."
      >
        <Button icon={FilePlus2} onClick={onNew}>{`New ${word}`}</Button>
      </PageHeader>

      <div className="editor-grid">
        <div className="editor-form">
          <section className="card autofill">
            <div>
              <h2>Fill from a PDF or photo</h2>
              <p className="muted" role="status">{upload.message ? <span className={upload.failed ? 'note-error' : ''}>{upload.message}</span> : 'Reads the customer, date and items from an existing invoice.'}</p>
            </div>
            <label className={`btn btn-secondary ${upload.busy ? 'is-disabled' : ''}`}>
              <Upload size={18} aria-hidden="true" /> {upload.busy ? 'Reading…' : 'Choose a file'}
              <input type="file" className="sr-only" accept="application/pdf,image/*" disabled={upload.busy} onChange={handleFile} />
            </label>
          </section>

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
            <h2>{isInvoice ? 'Invoice details' : 'Work order details'}</h2>
            <div className="fields">
              {!isInvoice && <>
                <Field label="Work order number" {...bind('workOrderNo')} />
                <Field label="Work order date" type="date" {...bind('woDate')} value={toIso(doc.woDate)} onChange={e => set('woDate', fromIso(e.target.value))} />
              </>}
              <Field label="Invoice number" {...bind('invoiceNo')} />
              <Field label="Invoice date" type="date" {...bind('date')} value={toIso(doc.date)} onChange={e => set('date', fromIso(e.target.value))} />
              {isInvoice && <Field label="Brand complaint number" {...bind('brandComplaintNo')} />}
              <Field label="Place of supply" as="select" {...bind('supply')} value={doc.supply || 'auto'} hint={totals.inter ? 'IGST applies' : 'CGST + SGST applies'}>
                <option value="auto">Decide from GSTIN</option>
                <option value="intra">Same state</option>
                <option value="inter">Another state</option>
              </Field>
            </div>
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
                    <Field label="Description" as="textarea" rows={2} className="item-desc" {...bindItem('description')} />
                    <Field label="Quantity" type="number" min="0" step="any" inputMode="decimal" {...bindItem('qty')} />
                    {!isInvoice && <Field label="Unit" {...bindItem('uom')} />}
                    <Field label="Rate (₹)" type="number" min="0" step="any" inputMode="decimal" {...bindItem('unitCost')} />
                    <Field label="GST %" type="number" min="0" step="any" inputMode="decimal" {...bindItem('gstRate')} />
                    <Field label="HSN/SAC" {...bindItem('hsn')} />
                    <div className="item-total">
                      <span className="muted small">Total with GST</span>
                      <strong>{money(line.total)}</strong>
                      <button type="button" className="icon-btn danger" aria-label={`Remove item ${i + 1}`} onClick={() => set('items', doc.items.filter((_, n) => n !== i))}><Trash2 size={18} /></button>
                    </div>
                  </li>
                );
              })}
            </ol>
            <Button icon={Plus} onClick={() => set('items', [...doc.items, blankItem(doc.items.length + 1)])}>Add item</Button>
          </section>
        </div>

        <aside className="card summary" aria-label="Summary">
          <h2>Summary</h2>
          <dl>
            <div><dt>Taxable value</dt><dd>{money(totals.taxable)}</dd></div>
            {totals.inter
              ? <div><dt>IGST</dt><dd>{money(totals.igst)}</dd></div>
              : <><div><dt>CGST</dt><dd>{money(totals.cgst)}</dd></div><div><dt>SGST</dt><dd>{money(totals.sgst)}</dd></div></>}
            <div className="grand"><dt>Total</dt><dd>{money(totals.total)}</dd></div>
          </dl>
          {!isInvoice && (
            <label className="check">
              <input type="checkbox" checked={doc.addToLedger !== false} onChange={e => set('addToLedger', e.target.checked)} />
              <span>Add to the CA sales ledger<small>{doc.addToLedger === false && ledgerEntry
                ? `${doc.invoiceNo} is already in the ledger. Delete it there if it should not count.`
                : 'Turn this off if the sale is billed on a separate invoice.'}</small></span>
            </label>
          )}
          <Button variant="primary" icon={Save} onClick={handleSave} disabled={saving} className="save-main">{saveLabel}</Button>
          <Button icon={Eye} onClick={onPreview}>Preview PDF</Button>
          <p className="muted small">Previewing does not save anything. Bank details come from <a href="#business">Settings</a>.</p>
        </aside>
      </div>

      <div className="save-bar">
        <div><span className="muted small">Total</span><strong>{money(totals.total)}</strong></div>
        <Button variant="primary" icon={Save} onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  );
}
