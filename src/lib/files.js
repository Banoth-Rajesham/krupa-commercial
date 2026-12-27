import { DOC_TYPES } from './docTypes';

export async function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// jsPDF always adds an "open at full width" action, and Adobe shows a warning about it before signing.
// It is replaced by spaces of the same length, so every position inside the file stays correct.
function withoutOpenAction(buffer) {
  const bytes = new Uint8Array(buffer);
  const tail = Math.max(0, bytes.length - 100000);
  const text = new TextDecoder('latin1').decode(bytes.subarray(tail));
  const catalog = text.lastIndexOf('/Type /Catalog');
  const action = text.slice(catalog).match(/\/OpenAction \[[^\]]*\]/);
  if (catalog >= 0 && action) bytes.fill(32, tail + catalog + action.index, tail + catalog + action.index + action[0].length);
  return bytes;
}

export const pdfBlob = pdf => new Blob([withoutOpenAction(pdf.output('arraybuffer'))], { type: 'application/pdf' });

export async function buildPdf(type, doc) {
  const { generateGSTInvoice } = await import('../generators/GSTInvoice');
  const { generateWorkOrder } = await import('../generators/WorkOrder');
  const pdf = await (type === 'WorkOrder' ? generateWorkOrder(doc) : generateGSTInvoice(doc, type === 'Quotation'));
  return pdfBlob(pdf);
}

export const pdfName = (type, doc) =>
  `${DOC_TYPES[type].file}-${doc.invoiceNo || 'draft'}.pdf`.replace(/[\\/:*?"<>|]/g, '-');

const escapeHtml = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const row = (cells, cls = '') => `<tr class="${cls}">${cells.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`;

export const excelFile = html => new Blob([html], { type: 'application/vnd.ms-excel' });

function sheet(body) {
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>td{text-align:center;vertical-align:middle;padding:5px;border:.5pt solid #000;mso-number-format:"\\@"}.title{background:#ff0;font-weight:bold;font-size:14pt}.head{background:#92d050;font-weight:bold}.n{mso-number-format:"0\\.00"}</style></head><body><table border="1" style="border-collapse:collapse">${body}</table></body></html>`;
}

const f2 = v => (Number(v) || 0).toFixed(2);
const mixedRow = (text, amounts) =>
  `<tr>${text.map(c => `<td>${escapeHtml(c)}</td>`).join('')}${amounts.map(a => `<td class="n">${f2(a)}</td>`).join('')}</tr>`;

export function ledgerSheet(bills, showDate) {
  const heads = ['S.No', 'Month', 'GSTIN', 'Name', 'Invoice No', 'Date', 'HSN', 'Rate (%)', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Value'];
  const section = (title, type) => {
    const rows = bills.filter(b => b.type === type);
    return `<tr><td colspan="13" class="title">${title}</td></tr>${row(heads, 'head')}${rows.map((b, i) => mixedRow(
      [i + 1, b.month, b.gstin, b.name, b.invoiceNo, showDate(b.date), b.hsn, b.rate],
      [b.taxableValue, b.igst, b.cgst, b.sgst, b.totalValue])).join('')}`;
  };
  return sheet(`${section('PURCHASE BILLS', 'Purchase')}<tr><td colspan="13"></td></tr>${section('SALES BILLS', 'Sales')}`);
}

export function onlineSalesSheet(bills, showDate) {
  const heads = ['Beneficiary Name', 'Date of supply', 'Buyer Invoice ID', 'Order ID', 'HSN Code', 'Item Quantity', "Customer's Delivery State", 'Rate (%)', 'Usual Price', 'CGST Amount', 'SGST Amount (Or UTGST as applicable)', 'IGST Amount'];
  return sheet(row(heads, 'head') + bills.map(b => mixedRow(
    [b.beneficiaryName, showDate(b.monthOfSupply), b.buyerInvoiceId, b.orderId, b.hsnCode, b.quantity, b.state, b.rate],
    [b.usualPrice, b.cgst, b.sgst, b.igst])).join(''));
}

// One row for each technician and one column for each day, with the check-in time in the cell.
export function attendanceSheet(people, records, month, showTime) {
  const [year, number] = month.split('-').map(Number);
  const days = Array.from({ length: new Date(year, number, 0).getDate() }, (_, i) => String(i + 1).padStart(2, '0'));
  const rows = people.map(p => {
    const own = records.filter(r => r.technicianId === p.id);
    const cells = days.map(d => { const r = own.find(x => x.day === `${month}-${d}`); return r ? `${showTime(r.at)}${r.outside ? ' (outside)' : ''}` : ''; });
    return row([p.name, own.length, ...cells]);
  });
  return sheet(row(['Technician', 'Days present', ...days.map(d => `${d}-${month.split('-').reverse().join('-')}`)], 'head') + rows.join(''));
}
