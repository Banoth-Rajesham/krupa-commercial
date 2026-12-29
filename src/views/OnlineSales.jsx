import { useState } from 'react';
import { Eye, FileSpreadsheet, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Confirm, Empty, Field, LongList, Modal, PageHeader, Stats, Tabs } from '../components/ui';
import { STATES, billGst, fromIso, homeState, money, showDate, splitTax, toIso, todayStr } from '../lib/gst';
import { excelFile, onlineSalesSheet, saveFile } from '../lib/files';
import SheetPreview from '../components/SheetPreview';

const PLATFORMS = [['Flipkart', 'Flipkart'], ['Amazon', 'Amazon']];
const STATE_NAMES = Object.values(STATES).sort();

function SalePanel({ sale, platform, home, onSave, onClose }) {
  const [form, setForm] = useState(() => (sale
    ? { ...sale, monthOfSupply: showDate(sale.monthOfSupply), state: STATE_NAMES.find(s => s.toLowerCase() === String(sale.state).trim().toLowerCase()) || '' }
    : { beneficiaryName: '', monthOfSupply: todayStr(), buyerInvoiceId: '', orderId: '', hsnCode: '', quantity: 1, usualPrice: '', rate: 18, state: '' }));
  const [busy, setBusy] = useState(false);
  const bind = field => ({ value: form[field] ?? '', onChange: e => setForm(f => ({ ...f, [field]: e.target.value })) });
  const inter = Boolean(form.state) && form.state !== home;
  const tax = splitTax(form.usualPrice, form.rate, inter);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    const { needsState: _NEEDS, ...rest } = form;
    const saved = await onSave({ ...rest, id: sale?.id || crypto.randomUUID(), platform, cgst: tax.cgst, sgst: tax.sgst, igst: tax.igst, total: tax.total });
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <Modal kind="panel" title={`${sale ? 'Edit' : 'Add'} ${platform} sale`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="sale-form" disabled={busy}>{busy ? 'Saving…' : sale ? 'Save changes' : 'Add sale'}</Button></>}>
      <form id="sale-form" className="fields" onSubmit={submit}>
        <Field label="Buyer name" className="wide" required {...bind('beneficiaryName')} />
        <Field label="Buyer invoice ID" {...bind('buyerInvoiceId')} />
        <Field label="Order ID" {...bind('orderId')} />
        <Field label="Date of supply" type="date" required value={toIso(form.monthOfSupply)} onChange={e => setForm(f => ({ ...f, monthOfSupply: fromIso(e.target.value) }))} />
        <Field label="Delivery state" as="select" required {...bind('state')}>
          <option value="">Choose a state</option>{STATE_NAMES.map(s => <option key={s}>{s}</option>)}
        </Field>
        <Field label="Total price before GST (₹)" type="number" min="0.01" step="0.01" required {...bind('usualPrice')} />
        <Field label="GST rate (%)" type="number" min="0" step="any" required {...bind('rate')} />
        <Field label="Quantity" type="number" min="0" step="any" required {...bind('quantity')} />
        <Field label="HSN code" {...bind('hsnCode')} />
        <p className="wide total-line"><span>{inter ? `IGST ${money(tax.igst)}` : `CGST ${money(tax.cgst)} + SGST ${money(tax.sgst)}`}</span><strong>{money(tax.total)}</strong></p>
      </form>
    </Modal>
  );
}

export default function OnlineSales({ sales, sellerGstin, onSave, onDelete, notify }) {
  const [platform, setPlatform] = useState('Flipkart');
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const shown = sales.filter(b => b.platform === platform);
  const sum = get => shown.reduce((total, b) => total + (Number(get(b)) || 0), 0);

  const exportExcel = async () => {
    try {
      await saveFile(excelFile(onlineSalesSheet(shown, showDate)), `${platform}-sales-${toIso(todayStr())}.xls`);
    } catch (error) {
      notify(error.message || 'The export did not finish.', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Online sales" description="Marketplace orders for tax filing">
        <Button icon={Eye} onClick={() => setPreviewing(true)}>Preview Excel</Button>
        <Button variant="primary" icon={FileSpreadsheet} onClick={exportExcel} disabled={!shown.length}>{`Export ${platform}`}</Button>
      </PageHeader>

      <Stats items={[
        ['Sales before GST', money(sum(b => b.usualPrice))], ['GST', money(sum(billGst))],
        ['Total with GST', money(sum(b => b.total))], ['Orders', shown.length],
      ]} />

      <section className="card">
        <div className="toolbar">
          <Tabs label="Marketplace" options={PLATFORMS} value={platform} onChange={setPlatform} />
          <Button icon={Plus} onClick={() => setPanel({})}>Add sale</Button>
        </div>
        {shown.length ? (
          <LongList key={platform} items={shown}>{part => <div className="table-wrap">
            <table className="stack">
              <thead><tr><th>Buyer</th><th>Order</th><th>Date</th><th>State</th><th className="num">Before GST</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {part.map(b => (
                  <tr key={b.id}>
                    <td data-label="Buyer"><strong>{b.beneficiaryName}</strong><span className="sub">{b.buyerInvoiceId}</span></td>
                    <td data-label="Order">{b.orderId || '-'}</td>
                    <td data-label="Date" className="nowrap">{showDate(b.monthOfSupply)}</td>
                    <td data-label="State">{b.needsState ? <span className="tag tag-draft">Add state</span> : b.state}</td>
                    <td data-label="Before GST" className="num">{money(b.usualPrice)}</td>
                    <td data-label="CGST" className="num">{money(b.cgst)}</td>
                    <td data-label="SGST" className="num">{money(b.sgst)}</td>
                    <td data-label="IGST" className="num">{money(b.igst)}</td>
                    <td data-label="Total" className="num"><strong>{money(b.total)}</strong></td>
                    <td className="row-actions">
                      <button type="button" className="icon-btn" aria-label={`Edit order ${b.orderId || b.beneficiaryName}`} onClick={() => setPanel({ sale: b })}><Pencil size={18} /></button>
                      <button type="button" className="icon-btn danger" aria-label={`Delete order ${b.orderId || b.beneficiaryName}`} onClick={() => setDeleting(b)}><Trash2 size={18} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}</LongList>
        ) : <Empty title={`No ${platform} sales yet`}><p>Add an order to include it in the {platform} export.</p></Empty>}
      </section>

      {panel && <SalePanel sale={panel.sale} platform={platform} home={homeState(sellerGstin)} onSave={onSave} onClose={() => setPanel(null)} />}
      {previewing && <SheetPreview title={`${platform} sales`} html={onlineSalesSheet(shown, showDate)} canExport={shown.length > 0} onExport={exportExcel} onClose={() => setPreviewing(false)} />}
      {deleting && <Confirm danger title="Delete this sale?" action="Delete sale" message={`The order for ${deleting.beneficiaryName} will be removed from the ${platform} export. This cannot be undone.`} onConfirm={() => onDelete(deleting.id)} onClose={() => setDeleting(null)} />}
    </>
  );
}
