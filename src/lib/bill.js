import { gstinProblem, toIso, fromIso } from './gst';
import { BUSINESS } from '../business';

// Reads bills in any layout. Words with positions are put back into rows and cells, then values are
// looked for beside or below their labels.

export function toCells(words) {
  const rows = [];
  for (const word of [...words].sort((a, b) => a.y - b.y)) {
    const row = rows.findLast(r => Math.abs(r.y - word.y) < 0.5 * Math.min(r.h, word.h));
    if (row) row.words.push(word);
    else rows.push({ y: word.y, h: word.h, words: [word] });
  }
  return rows.map(({ words: list, y }) => {
    const cells = [];
    for (const w of list.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1);
      const gap = last ? w.x - last.end : 0;
      if (last && gap < w.h) {
        last.text += (gap > 0.12 * w.h ? ' ' : '') + w.text;
        last.end = Math.max(last.end, w.x + w.w);
      } else cells.push({ x: w.x, end: w.x + w.w, h: w.h, y, text: w.text });
    }
    return cells.map(c => ({ ...c, text: c.text.replace(/\s+/g, ' ').trim() }));
  });
}

// Tries the text after the label, then the cell to its right, then the cells just below it.
function valueFor(rows, label, pick) {
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const cell = rows[r][c];
      const match = cell.text.match(label);
      if (!match) continue;
      const below = rows.slice(r + 1, r + 3).flatMap(row => row.filter(o => o.x < cell.end && o.end > cell.x));
      const places = [cell.text.slice(match.index + match[0].length), rows[r][c + 1]?.text, ...below.map(o => o.text)];
      for (const place of places) {
        const value = place && pick(place.replace(/^[^A-Za-z0-9]+/, ''));
        if (value) return value;
      }
    }
  }
  return '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function pickDate(text) {
  let d, m, y;
  let hit = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (hit) [, y, m, d] = hit;
  else if ((hit = text.match(/\b(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{4}|\d{2})\b/))) [, d, m, y] = hit;
  else if ((hit = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]*([a-z]{3})[a-z]*[\s\-/.,']*(\d{4}|\d{2})\b/i))) [, d, m, y] = hit;
  else if ((hit = text.match(/\b([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i))) [, m, d, y] = hit;
  else return '';
  const month = /\d/.test(m) ? Number(m) : MONTHS.indexOf(m.toLowerCase()) + 1;
  const year = Number(y) < 100 ? 2000 + Number(y) : Number(y);
  const date = new Date(Date.UTC(year, month - 1, Number(d)));
  if (year < 2015 || year > 2099 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(d)) return '';
  return fromIso(date.toISOString().slice(0, 10));
}

const pickNumber = text => {
  const value = text.match(/^[A-Z0-9][A-Z0-9/\-_]*/i)?.[0].replace(/(\d)(?:Dt|Dated?)$/i, '$1').replace(/[-/_]+$/, '') || '';
  return /\d/.test(value) && value.length <= 24 && !toIso(value) ? value : '';
};

const LABEL = /\b(GSTI?N?|invoice|inv|bill|date|dated|phone|mobile|ph|mob|email|e-mail|state|address|page|pan|cin|fssai|description|particulars|qty|quantity|amount|total|HSN|original|duplicate|recipient|receipt|challan|estimate|quotation|cash|credit|memo|copy|no|ack|irn|place of supply|terms|delivery|order|reference|buyer|consignee|ship|sold|supplier|vendor|customer|details)\b\.?/i;
const OWN = BUSINESS.name.toLowerCase();
const isOwn = text => text.toLowerCase().includes(OWN);
const pickName = text => {
  const name = text.replace(/^[^a-z0-9]+/i, '').replace(/^(?:M\/s\.?|Messrs\.?)\s*/i, '').replace(/\s*(?:GSTI?N|Address|Mobile|Phone|Date|Email)\b.*$/i, '').replace(/[\s,:;|]+$/, '');
  return name.length >= 3 && name.length <= 80 && (name.match(/[a-z]/gi) || []).length >= 3 && !isOwn(name)
    && !/^(?:tax invoice|tax|name|and|the|address|ship|shipping|bill|billing|sold|details|invoice|inv|date|dated|gst|gstin|order|work order|supplier|vendor|terms|place|state|phone|mobile|pan|delivery|code|work)\b/i.test(name) && !/@|www\.|https?:|voice\b|\binv[o0a][il1]ce\b|\border no\b/i.test(name) ? name : '';
};

// A digit read as a letter, or the other way round, can be put right: the format says which places hold digits and
// the last character is a check on the rest. Only used when exactly one correction passes that check.
const AS_DIGIT = { O: '0', D: '0', Q: '0', I: '1', L: '1', T: '7', Z: '2', S: '598', B: '8', G: '69', A: '4' };
const AS_LETTER = { 0: 'OD', 1: 'I', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 8: 'B', 9: 'S' };
function repairGstin(token) {
  if (!gstinProblem(token)) return token;
  let options = [''];
  for (const [i, c] of [...token].entries()) {
    const digit = i < 2 || (i > 6 && i < 11);
    const letter = (i > 1 && i < 7) || i === 11;
    const choices = i === 13 ? (/[Z2]/.test(c) ? 'Z' : '') : digit && /\D/.test(c) ? AS_DIGIT[c] || '' : letter && /\d/.test(c) ? AS_LETTER[c] || '' : c;
    options = options.flatMap(o => [...choices].map(x => o + x));
  }
  const valid = options.filter(o => !gstinProblem(o));
  return valid.length === 1 ? valid[0] : '';
}

function lettersApart(a, b) {
  let row = [...b, ''].map((_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce((next, _, j) => [...next, j ? Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length];
}

// All GSTINs in the text. In a photo our own number is recognised even with a few wrong characters.
function gstinsIn(text, own, picture) {
  if (!picture) return (text.toUpperCase().match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/g) || []).filter(g => !gstinProblem(g));
  return (text.toUpperCase().match(/\b[A-Z\d]{14,16}\b/g) || []).map(g => (own && lettersApart(g, own) <= 3 ? own : g.length === 15 ? repairGstin(g) : '')).filter(Boolean);
}

// The first line of the address block that ends in the supplier's GSTIN.
function nameAbove(rows, gstin, own, picture) {
  let has = c => gstinsIn(c.text, '', picture).includes(gstin);
  let at = gstin ? rows.findIndex(r => r.some(has)) : -1;
  if (at < 0 && picture) {
    // The number itself could not be read, so the first GSTIN label that is not ours marks the block.
    has = c => /^\W*GSTI/i.test(c.text);
    at = rows.findIndex(r => r.some(has) && !gstinsIn(r.map(c => c.text).join(' '), own, true).includes(own));
  }
  if (at < 0) return '';
  let last = rows[at].find(has);
  let name = '';
  for (const row of rows.slice(0, at).reverse()) {
    const cell = row.find(c => Math.abs(c.x - last.x) < 1.2 * last.h);
    if (!cell) continue;
    if (last.y - cell.y > 2.5 * Math.max(last.h, cell.h) || /\b(?:ack|irn|inv[o0a][il1]ce|bill|buyer|consignee|dated?)\b/i.test(cell.text)) break;
    if (!LABEL.test(cell.text) && !/\d{3}/.test(cell.text) && pickName(cell.text)) {
      // The widths of words in photos are not exact, so the second word can end up in a cell of its own.
      const next = row[row.indexOf(cell) + 1];
      const joined = picture && next && next.x - cell.end < 2.5 * cell.h && !LABEL.test(next.text) && /^[a-z&. ]+$/i.test(next.text) ? `${cell.text} ${next.text}` : cell.text;
      name = pickName(joined);
    }
    last = cell;
  }
  return name;
}

function supplierName(rows, gstin, own, picture) {
  const sold = valueFor(rows, /\b(?:sold by|seller(?: name)?|supplier(?: name)?|vendor(?: name)?)\s*:?/i, pickName);
  if (sold) return sold;
  // In a photo the stamp often covers the "for ..." line, so the address block is the better place.
  const above = nameAbove(rows, gstin, own, picture);
  if (above && picture) return above;
  for (const row of rows) for (const cell of row) {
    const name = cell.text.match(/^for\s*,?\s+(.+)$/i)?.[1];
    if (name && !/^(?:the|recipient|supplier|any|your|our|all)\b/i.test(name) && pickName(name)) return pickName(name);
  }
  return above;
}

// Otherwise the name printed first at the top of the page
function nameOnTop(rows) {
  for (const row of rows.slice(0, 8)) for (const cell of row) {
    if (!LABEL.test(cell.text) && !/\d{3}|^\S*\d\S*$/.test(cell.text) && pickName(cell.text)) return pickName(cell.text);
  }
  return '';
}

const customerName = rows =>
  valueFor(rows, /\b(?:(?:to\.?\s*)?customer(?: name)?|bill(?:ed)? to|billing address|buyer(?!'?s)(?: name)?(?:\s*\(bill to\))?|sold to|party(?: name)?|trade name|legal name|client(?: name)?)\s*:?/i, pickName)
  || valueFor(rows, /^to\s*[,:]?$/i, pickName);

// The lines printed straight under the customer's name, up to the next label.
function addressUnder(rows, name) {
  const at = name ? rows.findIndex(r => r.some(c => c.text.endsWith(name))) : -1;
  if (at < 0) return '';
  const start = rows[at].find(c => c.text.endsWith(name));
  const lines = [];
  for (const row of rows.slice(at + 1, at + 7)) {
    const cell = row.find(c => Math.abs(c.x - start.x) < 1.5 * start.h);
    if (!cell) { if (lines.length) break; continue; }
    if (!/[a-z]{3}/i.test(cell.text) || /GST|phone|mobile|\bph\b|email|@|\btel\b|\bfax\b|www\.|invoice|\bdate|state (?:name|code)|\bpan\b|\bSAC\b|\bHSN\b|taxable|total|order|\bsl\b|\bs\.?\s?no/i.test(cell.text)) break;
    lines.push(cell.text);
  }
  return lines.join('\n');
}

const RATES = [3, 5, 6, 12, 18, 28, 40];
const amountsIn = (text, whole) => (text.match(whole ? /(?<![\w.,/-])\d[\d,]*(?:\.\d{1,2})?(?![\w%/-]|[.,]\d)/g : /(?<![\w.,])\d[\d,]*\.\d{2}(?!\d|\s*%|\.\d)/g) || [])
  .map(v => Number(v.replace(/,/g, ''))).filter(v => v > 0 && v < 1e9);

// Taxable + GST must equal the total, and the GST itself must be printed. If not, nothing is returned.
function readAmounts(rows, itemsTotal, picture) {
  const text = rows.map(r => r.map(c => c.text).join('  '));
  const totalRow = line => /\b(?:total|payable|net amount|balance due)\b/i.test(line) && !/sub\s*-?\s*total/i.test(line);
  for (const whole of [false, true]) {
    const all = [...new Set(text.flatMap(line => amountsIn(line, whole)))].sort((a, b) => b - a);
    const labelled = Math.max(0, ...text.filter(totalRow).flatMap(line => amountsIn(line, whole)));
    const grand = labelled || all[0];
    if (!grand) continue;
    const near = (a, b, by) => Math.abs(a - b) <= by;
    // In photos the rupee sign is often read as a digit, so 35,500.00 becomes 235,500.00. The largest amount is then
    // also tried without its first digit. It still has to equal the taxable value plus the printed GST.
    const shorter = picture ? Number(String(Math.round(all[0] * 100)).slice(1)) / 100 : 0;
    const misread = shorter > (all[1] || 0) || near(shorter, all[1] || 0, 1) ? [shorter] : [];
    // The word Total itself can also be unreadable, so the largest amount gets the same strict check.
    if (picture && all[0] > grand + 1) misread.push(all[0]);
    for (const total of [...all.filter(v => near(v, grand, 1)), ...misread]) {
      // Some bills print only the GST and the total, so the taxable value is what is left.
      const taxes = text.filter(line => /\b[CSI]\s?GST/i.test(line)).flatMap(line => amountsIn(line, whole));
      const left = taxes.flatMap(v => [total - 2 * v, total - v]).filter(v => v > 0).map(v => Math.round(v * 100) / 100);
      // Our own invoices print the GST for each item, so those are added up.
      const summed = taxes.length > 2 ? Math.round((total - taxes.reduce((a, b) => a + b, 0)) * 100) / 100 : 0;
      for (const taxable of [...(itemsTotal ? [itemsTotal] : []), ...all, ...left, ...(summed > 0 ? [summed] : [])]) {
        if (taxable >= total) continue;
        for (const rate of RATES) {
          const gst = taxable * rate / 100;
          if (!near(taxable + gst, total, Number.isInteger(total) ? 0.52 : 0.03)) continue;
          const exact = taxable === itemsTotal || (taxable === summed && near(taxable + gst, total, 0.03));
          const half = all.some(v => near(v, gst / 2, 0.02));
          if (!half && !all.some(v => near(v, gst, 0.02)) && !exact) continue;
          const joined = text.join('\n');
          const supply = /\b[CS]\s?GST/i.test(joined) && (half || exact || !/\bIGST/i.test(joined)) ? 'intra' : /\bIGST/i.test(joined) ? 'inter' : 'auto';
          return { taxableValue: taxable.toFixed(2), rate, supply, billTotal: total };
        }
      }
    }
    if (labelled) return { billTotal: labelled };
  }
  return {};
}

const ORDER_NO = /\b(?:work|purchase)\s*order\s*(?:no|number)\b\.?\s*:?|\bWO\s*(?:no|number)\b\.?\s*:?/i;
const ORDER_ROW = /^(\d{1,4})\s+(.+?)\s+([\d,]+\.\d{3})\s*(?:([a-z]{1,6})\s+)?([\d,]+\.\d{2}\b.*)$/i;
const toNumber = v => Number(v.replace(/,/g, ''));

// Rows such as "10  FR_SER_CHARG  1.000 EA  25,740.00  25,740.00  CGST:9.00%  4,633.20  30,373.20",
// with the rest of the description on the lines below. Some orders print CGST and SGST as two amounts under each other,
// so the row itself then shows only half of the tax.
function orderItems(rows) {
  const lineOf = row => row.map(c => c.text).join(' ').replace(/[|[\]{}~‘’]/g, ' ').replace(/\s+/g, ' ').trim();
  const items = [];
  rows.forEach((row, r) => {
    // A screenshot can have other text to the left of the order, so the row may start at a later cell.
    const from = row.findIndex((_, k) => ORDER_ROW.test(lineOf(row.slice(k))));
    if (from < 0) return;
    const match = lineOf(row.slice(from)).match(ORDER_ROW);
    const startX = row[from].x - row[from].h;
    const amounts = (match[5].replace(/[\d.]+\s*%/g, ' ').match(/\d[\d,]*\.\d{2}(?!\d)/g) || []).map(toNumber);
    const [unitCost] = amounts;
    const [tax, gross] = amounts.slice(-2);
    const qty = toNumber(match[3]);
    const amount = qty * unitCost;
    // Only accept the row when its own sums agree. The amount before tax is calculated, because photos often misread it.
    const gst = [tax, 2 * tax].find(v => Math.abs(amount + v - gross) <= 0.03);
    if (amounts.length < 3 || gst === undefined || gst > amount * 0.4 + 0.02) return;
    const qtyX = row.find(c => c.text.includes(match[3])).x;
    const lines = [match[2]];
    let unit = match[4];
    let taxCode = '';
    let last = row[0].y;
    for (const next of rows.slice(r + 1, r + 16)) {
      const text = lineOf(next.filter(c => c.x >= startX));
      if (next[0].y - last > 3 * row[0].h || ORDER_ROW.test(text) || next.some(c => c.x < qtyX && /^\W*(?:summary|total|page \d|tax code|WO amount)/i.test(c.text))) break;
      last = next[0].y;
      // A narrow column prints the unit under the quantity.
      const under = next.find(c => /^[A-Z]{2,6}$/i.test(c.text) && c.x >= qtyX - c.h && c.x < qtyX + 6 * c.h);
      unit ||= under?.text;
      taxCode ||= next.find(c => c.x > qtyX && /^[A-Z]\d$/.test(c.text))?.text || '';
      const part = next.filter(c => c !== under && c.x >= startX && c.x < qtyX && c.end <= qtyX + c.h).map(c => c.text).join(' ').trim();
      if (/[a-z\d]/i.test(part)) lines.push(part);
    }
    items.push({
      siNo: match[1], lineNo: match[1], description: lines.join(' '), taxCode, qty, uom: (unit || 'Nos').toUpperCase() === 'NOS' ? 'Nos' : unit.toUpperCase(), unitCost,
      hsn: lines.join(' ').match(/(?:SAC|HSN)[^\d]{0,12}(\d{4,8})\b/i)?.[1] || '', gstRate: Math.round(gst / amount * 1000) / 10,
    });
  });
  return items;
}

const ownLetterhead = rows => rows.slice(0, 2).some(row => row.length === 1 && isOwn(row[0].text));

// The order number and date. "received" is true when the customer sent it, false for a copy of our own work order.
export function readOrder({ words, second }) {
  const rows = toCells(words);
  const workOrderNo = valueFor(rows, ORDER_NO, pickNumber);
  if (!workOrderNo) return null;
  const line = rows.map(r => r.map(c => c.text).join(' ')).find(t => ORDER_NO.test(t) && t.includes(workOrderNo)) || '';
  const total = rows.map(r => r.map(c => c.text).join(' ')).find(t => /total\s*(?:WO|PO|order)?\s*(?:amount|value)(?!\s*in)/i.test(t));
  // A photo is read twice. The reading that found more items is used.
  const [items, others] = [orderItems(rows), second ? orderItems(toCells(second.words)) : []];
  return {
    workOrderNo, received: !ownLetterhead(rows), items: others.length > items.length ? others : items,
    woDate: pickDate(line.slice(line.indexOf(workOrderNo) + workOrderNo.length))
      || valueFor(rows, /\b(?:WO|work order|order)\s*(?:date|dt)\b\.?\s*:?/i, pickDate) || valueFor(rows, /\bR\.?\s*Dt\b\.?\s*:?/i, pickDate),
    total: Math.max(0, ...amountsIn(total || '', false)),
  };
}

const pickHsn = text => text.match(/(?<![\d.,])(?:\d{8}|\d{6}|\d{4})(?![\d.,])/)?.[0] || '';

// Photos often turn the zero in our own numbers (KE0101) into the letter O.
const fixZero = no => no.replace(/^KE0O(?=\d{3})/i, 'KE0').replace(/^KE(0?)O(?=\d)/i, 'KE$10').replace(/^KE0(0\d{3})$/i, 'KE$1');

// Our own name printed under a "Buyer" or "Bill to" label means that we bought it.
function weBuy(rows) {
  const lines = rows.map(r => r.map(c => c.text).join(' ').replace(/[^a-z0-9()]+/gi, ' '));
  return lines.some((line, i) => /\b(?:buyer(?! ?s\b)|bill(?:ed)? to|sold to)\b/i.test(line) && lines.slice(i, i + 4).some(isOwn));
}

function readPass({ words, text }, own, ownFields, picture, knownGstin) {
  const rows = toCells(words);
  const flat = rows.map(r => r.map(c => c.text).join(' ')).join('\n');
  const gstins = gstinsIn(`${flat}\n${text}`, own, picture);
  const gstin = knownGstin || gstins.find(g => g !== own) || '';
  // The seller's GSTIN is normally printed before the buyer's.
  const weSell = ownLetterhead(rows) || (own && new RegExp(`(?:vendor|supplier|seller)\\s*GSTI?N\\s*(?:no\\.?)?\\s*:?\\s*${own}`, 'i').test(flat));
  // When another GSTIN is printed but could not be read, it is not known who sold.
  const unread = picture && !gstins.some(g => g !== own) && (flat.match(/GSTI/gi) || []).length > 1;
  const looksLike = weSell ? 'Sales' : weBuy(rows) ? 'Purchase' : !own || !gstins.includes(own) || unread ? '' : gstins[0] === own ? 'Sales' : 'Purchase';
  const itemsTotal = ownFields.items?.reduce((sum, i) => sum + i.qty * i.unitCost, 0);
  const customer = ownFields.customerName || customerName(rows);
  return {
    customer, supplier: supplierName(rows, gstin, own, picture), top: nameOnTop(rows),
    address: addressUnder(rows, customer),
    looksLike,
    gstin,
    invoiceNo: fixZero(valueFor(rows, /\b(?:invoice|inv|bill)\s*(?:no|number|num|id)\b\.?\s*:?/i, pickNumber)
      || valueFor(rows, /\b(?:invoice|bill)\s*#\s*:?/i, pickNumber)),
    date: valueFor(rows, /\b(?:invoice|inv|bill)\s*(?:date|dt)\b\.?\s*:?/i, pickDate)
      || valueFor(rows, /\bdated?\b\.?\s*:?/i, pickDate) || pickDate(flat),
    hsn: valueFor(rows, /\b(?:HSN|SAC)(?:\s*\/\s*(?:HSN|SAC))?(?:\s*code)?\s*:?/i, pickHsn),
    amounts: readAmounts(rows, itemsTotal, picture),
  };
}

// Photos come with a second reading, which fills in what the first one missed.
export function readBill(read, ownGstin, ownFields = {}) {
  const own = String(ownGstin || '').toUpperCase();
  const picture = Boolean(read.picture);
  let a = readPass(read, own, ownFields, picture);
  const b = read.second ? readPass(read.second, own, ownFields, picture, a.gstin) : a;
  if (!a.gstin && b.gstin) a = readPass(read, own, ownFields, picture, b.gstin);
  const { amounts } = b.amounts.taxableValue && !a.amounts.taxableValue ? b : a;
  return {
    names: { Sales: a.customer || b.customer, Purchase: (b.supplier.startsWith(a.supplier) ? b.supplier : a.supplier) || a.top || b.top },
    address: a.customer ? a.address : b.address,
    looksLike: a.looksLike || b.looksLike, gstin: a.gstin, invoiceNo: a.invoiceNo || b.invoiceNo, date: a.date || b.date, hsn: a.hsn || b.hsn,
    ...amounts,
  };
}
