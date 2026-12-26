import { removeCustomerAddressGstin, showDate } from './gst';
import workerUrl from 'tesseract.js/dist/worker.min.js?url';
import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import { cleanPicture } from './picture';
import { readBill, readOrder } from './bill';

// Paper in a photo is never perfectly straight, and the slope differs between the top and the bottom of the page.
// The slope is measured on the longer lines and taken out, so that words of one row get the same height again.
function straighten(words, lines) {
  const long = lines.filter(l => l.w > 6 * l.h && Math.abs(l.slope) < 0.12);
  if (long.length < 5) return words;
  const slopeAt = y => {
    let [sum, weight] = [0, 0];
    const spread = Math.max(...long.map(l => l.y)) / 12;
    for (const l of long) { const k = l.w * Math.exp(-(((l.y - y) / spread) ** 2)); sum += k * l.slope; weight += k; }
    return weight > 1 ? sum / weight : 0;
  };
  return words.map(w => ({ ...w, y: w.y - slopeAt(w.y) * (w.x + w.w / 2) }));
}

async function readOnce(pictures, mode) {
  const { createWorker } = await import('tesseract.js');
  // Everything is loaded from our own site, so reading a photo does not depend on another website.
  const here = path => new URL(path, window.location.origin).href;
  const worker = await createWorker('eng', 1, { workerPath: here(workerUrl), corePath: here(coreUrl), langPath: here('/ocr') });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: mode });
    let text = '';
    const words = [];
    for (const [page, picture] of pictures.entries()) {
      const { data } = await worker.recognize(picture, {}, { text: true, blocks: true });
      text += data.text.replace(/\s+/g, ' ') + '\n';
      const found = [];
      const lines = [];
      for (const block of data.blocks || []) for (const part of block.paragraphs) for (const line of part.lines) {
        const { x0: from, y0: start, x1: to, y1: end } = line.baseline;
        const slope = to > from ? (end - start) / (to - from) : 0;
        const lineHeight = Math.max(1, line.bbox.y1 - line.bbox.y0 - Math.abs(end - start));
        lines.push({ y: (start + end) / 2, w: to - from, h: lineHeight, slope });
        for (const word of line.words) {
          const { x0, y0, x1, y1 } = word.bbox;
          const h = Math.max(lineHeight, y1 - y0);
          if (word.text.trim() && !/^[|_\-—[\]]+$/.test(word.text)) found.push({ text: word.text, x: x0, y: (y0 + y1) / 2, w: x1 - x0, h });
        }
      }
      words.push(...straighten(found, lines).map(w => ({ ...w, y: w.y + page * 100000 })));
    }
    return { text, words, picture: true };
  } finally {
    await worker.terminate();
  }
}

function smaller(source) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * 0.7);
  canvas.height = Math.round(source.height * 0.7);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// The picture is read twice at the same time, because each way misses different things: '3' finds the columns by
// itself, '11' looks for loose pieces of text. What the first one misses is taken from the second.
async function readPictures(pictures) {
  const clean = [];
  for (const picture of pictures) clean.push(await cleanPicture(picture));
  const [first, second] = await Promise.all([readOnce(clean, '3'), readOnce(clean.map(smaller), '11')]);
  return { ...first, second };
}

// Gives { text, words }. Photos and scanned PDFs are read as pictures.
export async function readFile(file) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf && !file.type.startsWith('image/')) throw new Error('Choose a PDF or a photo.');
  let pictures = [file];
  if (isPdf) {
    const pdf = await import('./pdf');
    let read;
    try {
      read = await pdf.readPdf(file);
      if (read.text.trim().length >= 20) return read;
      pictures = await pdf.pdfPictures(file);
    } catch (error) {
      throw new Error(error?.name === 'PasswordException' ? 'This PDF has a password. Remove it and try again.' : 'This PDF could not be opened.', { cause: error });
    }
  }
  try {
    return await readPictures(pictures);
  } catch (error) {
    throw new Error('This picture could not be read. Check your internet connection and use a clear JPG or PNG.', { cause: error });
  }
}

// For the invoice form: our own invoice layout first, then whatever other bills and documents show.
// customers are earlier documents. They supply the name and address when the file shows only the GSTIN.
export function readDocument(read, own, customers = []) {
  const ownGstin = own.fromGstn;
  const order = readOrder(read);
  if (order?.received) {
    const bill = readBill(read, ownGstin);
    const known = customers.find(c => bill.gstin && c.customerGstn === bill.gstin);
    const updates = {
      workOrderNo: order.workOrderNo, woDate: order.woDate, customerGstn: bill.gstin,
      customerName: known?.customerName || bill.names.Sales, customerAddress: known?.customerAddress || bill.address,
      items: order.items.length ? order.items : null,
    };
    // Our invoice number and date are not on the customer's order, so those stay as they are.
    return { order, updates: Object.fromEntries(Object.entries(updates).filter(([, v]) => v)) };
  }
  const updates = extractFields(read.text, ownGstin);
  if (read.picture) {
    // In a photo the two columns run into each other, so the name and address are taken by position instead.
    delete updates.customerName;
    delete updates.customerAddress;
  }
  if (read.picture) delete updates.invoiceNo;
  const bill = readBill(read, ownGstin, updates);
  const ownPhones = String(own.fromPhone || '').replace(/[^\d,]/g, '');
  const phones = [...read.text.matchAll(/(?:Mobile|Mob|Phone|Ph|Contact|Cell)\b[^\d+]{0,15}(?:\+?91[\s-]?)?([6-9]\d{4}\s?\d{5})\b/gi)].map(m => m[1].replace(/\s/g, ''));
  const phone = phones.find(p => !ownPhones.includes(p));
  const others = { invoiceNo: bill.invoiceNo, customerName: bill.names.Sales, customerAddress: bill.address, date: bill.date, customerGstn: bill.gstin, mobileNo: phone };
  for (const [field, value] of Object.entries(others)) if (value && !updates[field]) updates[field] = value;
  if (order) {
    updates.workOrderNo = order.workOrderNo;
    if (order.woDate) updates.woDate = order.woDate;
    updates.items = updates.items?.map((item, i) => (Number(item.siNo) === i + 1 ? item : { ...item, lineNo: item.siNo }));
    if (!updates.items) delete updates.items;
  }
  return { order, updates };
}

export function readLedgerBill(read, ownGstin) {
  return readBill(read, ownGstin, read.picture ? {} : extractFields(read.text, ownGstin));
}

function extractFields(text, ownGstin) {
  const updates = {};
  const take = (field, regex, clean = v => v.trim(), source = text) => {
    const match = source.match(regex);
    if (match && clean(match[1])) updates[field] = clean(match[1]);
  };
  take('invoiceNo', /Invoice\s*No\.?\s*:?\s*([A-Z0-9-]*\d[A-Z0-9-]*)/i);
  take('customerName', /(?:To\.?\s*Customer|Customer\s*Name)\s*:\s*(.*?)(?=Address:|Mobile\s*No|Date:|GSTI?N|Email)/i);
  // Our own address is printed at the top, so only look after the customer label.
  const customerAt = text.search(/To\.?\s*Customer|Customer\s*Name/i);
  const customerPart = customerAt < 0 ? '' : text.slice(customerAt);
  take('customerAddress', /Address:\s*(.*?)(?=Mobile\s*No|Date:|GSTI?N|Email)/i, removeCustomerAddressGstin, customerPart);
  take('mobileNo', /Mobile\s*No\s*:\s*(\d+)/i);
  take('date', /Date:\s*(\d{1,2}-\d{1,2}-\d{4}|\d{4}-\d{1,2}-\d{1,2})/i, showDate);
  take('brandComplaintNo', /Brand\s*complaint\s*number\s*:?\s*([A-Z0-9-]*\d[A-Z0-9-]*)/i);

  // The PDF also prints our own GSTIN and email, so take the first one that is not ours.
  const gstin = (text.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/g) || []).find(g => g !== ownGstin);
  if (gstin) updates.customerGstn = gstin;
  take('customerEmail', /Email\s*:\s*([^\s]+@[^\s]+)/i);

  // Rejects trailing amounts from previous rows (like '1,414.82') and tax labels
  const itemRegex = /(?<![\d.,])([1-9][0-9]?)\s+((?:(?!CGST|SGST|IGST|Total|Invoice|\.\d{2}\s)[A-Za-z0-9\s&/.,\-+()]){2,120}?)\s+(\d{1,5})\s+([\d,.]+)\s+(?:SGST|CGST|IGST)/gi;
  const items = [...text.matchAll(itemRegex)].map(m => ({
    siNo: m[1], description: m[2].trim(), qty: parseInt(m[3], 10), unitCost: parseFloat(m[4].replace(/,/g, '')),
    uom: 'Nos', hsn: '', gstRate: 18,
  }));
  // Work orders print the quantity as 2.000, then the unit, rate, tax and GST details.
  const orderRegex = /(?<![\d.,])([1-9][0-9]?)\s+((?:(?!SGST|CGST|IGST|GST Details|GSTIN|Invoice|Description\/HSN|Tax Code|PAN No)[^\n]){2,300}?)\s+(\d+\.\d{3})\s+(\S{1,12})\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s+(?:SGST|CGST|IGST)/g;
  if (!items.length) for (const m of text.matchAll(orderRegex)) {
    const [qty, unitCost, gst] = [m[3], m[5], m[6]].map(v => Number(v.replace(/,/g, '')));
    items.push({ siNo: m[1], description: m[2].replace(/\s+/g, ' ').trim(), qty, unitCost, uom: m[4], hsn: m[2].match(/(?:SAC|HSN)[^\d]{0,12}(\d{4,8})\b/i)?.[1] || '', gstRate: Math.round(gst / (qty * unitCost) * 1000) / 10 || 0,
      taxCode: text.slice(m.index + m[0].length).split(/Total|\d+\.\d{3}\s/)[0].match(/\b[A-Z]\d\b/)?.[0] || '',
    });
  }
  if (items.length) updates.items = items;
  return updates;
}
