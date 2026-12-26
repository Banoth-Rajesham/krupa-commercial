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

export async function buildPdf(type, doc) {
  const { generateGSTInvoice } = await import('../generators/GSTInvoice');
  const { generateWorkOrder } = await import('../generators/WorkOrder');
  const pdf = await (type === 'GST' ? generateGSTInvoice(doc) : generateWorkOrder(doc));
  return pdf.output('blob');
}

export const pdfName = (type, doc) =>
  `${type === 'GST' ? 'Invoice' : 'Work-order'}-${doc.invoiceNo || 'draft'}.pdf`.replace(/[\\/:*?"<>|]/g, '-');

const escapeHtml = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const row = (cells, cls = '') => `<tr class="${cls}">${cells.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`;

function excel(body) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>td{text-align:center;vertical-align:middle;padding:5px;border:.5pt solid #000;mso-number-format:"\\@"}.title{background:#ff0;font-weight:bold;font-size:14pt}.head{background:#92d050;font-weight:bold}.n{mso-number-format:"0\\.00"}</style></head><body><table border="1" style="border-collapse:collapse">${body}</table></body></html>`;
  return new Blob([html], { type: 'application/vnd.ms-excel' });
}

const f2 = v => (Number(v) || 0).toFixed(2);
const mixedRow = (text, amounts) =>
  `<tr>${text.map(c => `<td>${escapeHtml(c)}</td>`).join('')}${amounts.map(a => `<td class="n">${f2(a)}</td>`).join('')}</tr>`;

export function ledgerExcel(bills, showDate) {
  const heads = ['S.No', 'Month', 'GSTIN', 'Name', 'Invoice No', 'Date', 'HSN', 'Rate (%)', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Value'];
  const section = (title, type) => {
    const rows = bills.filter(b => b.type === type);
    return `<tr><td colspan="13" class="title">${title}</td></tr>${row(heads, 'head')}${rows.map((b, i) => mixedRow(
      [i + 1, b.month, b.gstin, b.name, b.invoiceNo, showDate(b.date), b.hsn, b.rate],
      [b.taxableValue, b.igst, b.cgst, b.sgst, b.totalValue])).join('')}`;
  };
  return excel(`${section('PURCHASE BILLS', 'Purchase')}<tr><td colspan="13"></td></tr>${section('SALES BILLS', 'Sales')}`);
}

export function onlineSalesExcel(bills, showDate) {
  const heads = ['Beneficiary Name', 'Date of supply', 'Buyer Invoice ID', 'Order ID', 'HSN Code', 'Item Quantity', "Customer's Delivery State", 'Rate (%)', 'Usual Price', 'CGST Amount', 'SGST Amount (Or UTGST as applicable)', 'IGST Amount'];
  return excel(row(heads, 'head') + bills.map(b => mixedRow(
    [b.beneficiaryName, showDate(b.monthOfSupply), b.buyerInvoiceId, b.orderId, b.hsnCode, b.quantity, b.state, b.rate],
    [b.usualPrice, b.cgst, b.sgst, b.igst])).join(''));
}
