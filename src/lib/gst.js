export const STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim',
  12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya',
  18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh',
  24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa',
  31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands',
  36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh',
};

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const num = v => Number(v) || 0;

// Made once, because making it again for every amount is slow in long lists.
const AMOUNT = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = v => `₹${AMOUNT.format(num(v))}`;

// Returns '' when the GSTIN is valid or empty, otherwise what is wrong with it.
export function gstinProblem(value) {
  const gstin = String(value || '').trim().toUpperCase();
  if (!gstin) return '';
  if (gstin.length !== 15) return `A GSTIN has 15 characters. This has ${gstin.length}.`;
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) return 'This is not a valid GSTIN format.';
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = chars.indexOf(gstin[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return chars[(36 - (sum % 36)) % 36] === gstin[14] ? '' : 'The last character does not match. Check for a typing mistake.';
}

const stateCode = gstin => {
  const code = String(gstin || '').trim().slice(0, 2);
  return STATES[code] ? code : '';
};

export const homeState = sellerGstin => STATES[stateCode(sellerGstin)] || 'Telangana';

// supply is 'auto' | 'intra' | 'inter'. Auto compares the state codes of the two GSTINs.
export function isInterState(supply, sellerGstin, buyerGstin) {
  if (supply === 'intra') return false;
  if (supply === 'inter') return true;
  const buyer = stateCode(buyerGstin);
  return Boolean(buyer) && buyer !== (stateCode(sellerGstin) || '36');
}

export function splitTax(taxable, rate, inter) {
  const base = round2(num(taxable));
  const gst = round2(base * num(rate) / 100);
  const cgst = inter ? 0 : round2(gst / 2);
  return { taxable: base, igst: inter ? gst : 0, cgst, sgst: inter ? 0 : round2(gst - cgst), gst, total: round2(base + gst) };
}

export function documentTotals(doc) {
  const inter = isInterState(doc.supply, doc.fromGstn, doc.customerGstn);
  const sum = { taxable: 0, igst: 0, cgst: 0, sgst: 0, gst: 0, total: 0 };
  for (const item of doc.items) {
    const line = splitTax(num(item.qty) * num(item.unitCost), item.gstRate, inter);
    for (const key of Object.keys(sum)) sum[key] = round2(sum[key] + line[key]);
  }
  return { ...sum, inter };
}

export const billGst = b => num(b.cgst) + num(b.sgst) + num(b.igst);

// Older online sales stored CGST + SGST and the full IGST together. Keep only the pair that applies.
export function normaliseOnlineSale(bill, sellerGstin) {
  const home = homeState(sellerGstin).toLowerCase();
  const state = String(bill.state || '').trim().toLowerCase();
  const isHome = state === home || (home === 'telangana' && ['ts', 'tg', '36'].includes(state));
  const doubled = num(bill.igst) > 0 && num(bill.cgst) > 0;
  const inter = doubled ? Boolean(state) && !isHome : num(bill.igst) > 0;
  const gst = doubled ? num(bill.igst) : billGst(bill);
  return {
    ...bill,
    cgst: inter ? 0 : gst / 2,
    sgst: inter ? 0 : gst / 2,
    igst: inter ? gst : 0,
    total: num(bill.usualPrice) + gst,
    needsState: !state,
  };
}

// ---- Dates: stored as DD-MM-YYYY; older ledger entries used YYYY-MM-DD ----
const pad = n => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;

export const daysFromToday = days => { const d = new Date(); d.setDate(d.getDate() + days); return todayStr(d); };

function dateParts(value) {
  const text = String(value || '').trim();
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return [m[1], pad(m[2]), pad(m[3])];
  m = text.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/);
  return m ? [m[3], pad(m[2]), pad(m[1])] : null;
}
export const toIso = value => dateParts(value)?.join('-') || '';
export const fromIso = iso => (iso ? iso.split('-').reverse().join('-') : '');
export const showDate = value => fromIso(toIso(value)) || value || '-';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function monthOf(value) {
  const parts = dateParts(value);
  const name = parts && MONTHS[Number(parts[1]) - 1];
  return name ? `${name}-${parts[0].slice(-2)}` : '';
}
export const monthOrder = month => {
  const [name, year] = String(month).split('-');
  return Number(year) * 12 + MONTHS.indexOf(name);
};

// ---- Documents ----
export function nextInvoiceNo(numbers, current) {
  const base = String(current || '').match(/^(.*?)(\d+)$/);
  if (!base) return current || '';
  let highest = 0;
  for (const value of numbers) {
    const m = String(value || '').match(/^(.*?)(\d+)$/);
    if (m && m[1] === base[1]) highest = Math.max(highest, Number(m[2]));
  }
  return base[1] + String(highest ? highest + 1 : Number(base[2])).padStart(base[2].length, '0');
}

export const blankItem = n => ({ siNo: String(n), description: '', hsn: '', qty: 1, uom: 'Nos', unitCost: '', gstRate: 18 });

export function blankDocument(details, invoiceNo) {
  const date = todayStr();
  return {
    ...details,
    invoiceNo, date, workOrderNo: '', woDate: date,
    customerName: '', customerAddress: '', customerGstn: '', mobileNo: '', customerEmail: '', brandComplaintNo: '',
    supply: 'auto', addToLedger: true,
    items: [blankItem(1)],
  };
}

export const removeCustomerAddressGstin = address =>
  String(address || '').replace(/(?:^|\n)\s*GSTI?N\s*(?:No\.?)?\s*:.*$/i, '').trim();

export function documentProblems(doc) {
  const problems = {};
  if (!doc.invoiceNo?.trim()) problems.invoiceNo = 'Enter the number.';
  if (!doc.customerName?.trim()) problems.customerName = 'Enter the customer name.';
  if (!toIso(doc.date)) problems.date = 'Choose the date.';
  if (!doc.items.length) problems.items = 'Add at least one item.';
  else if (doc.items.some(i => !i.description?.trim() || num(i.qty) <= 0 || num(i.unitCost) <= 0)) {
    problems.items = 'Every item needs a description, a quantity and a rate.';
  }
  return problems;
}

const COMPARED = ['invoiceNo', 'validUntil', 'terms', 'date', 'workOrderNo', 'woDate', 'customerName', 'customerAddress', 'customerGstn', 'mobileNo',
  'customerEmail', 'brandComplaintNo', 'supply', 'addToLedger', 'fromPhone', 'fromEmail', 'fromGstn', 'acNo', 'ifsc', 'bankHolder'];
const ITEM_KEYS = ['siNo', 'lineNo', 'taxCode', 'description', 'hsn', 'qty', 'uom', 'unitCost', 'gstRate'];
const fingerprint = doc => JSON.stringify([
  COMPARED.map(k => String(doc[k] ?? '')),
  doc.items.map(i => ITEM_KEYS.map(k => String(i[k] ?? ''))),
]);
export const sameDocument = (a, b) => Boolean(a?.items && b?.items) && fingerprint(a) === fingerprint(b);
