import { removeCustomerAddressGstin, showDate } from './gst';

export async function readFileText(file) {
  if (file.type.startsWith('image/')) {
    const { default: Tesseract } = await import('tesseract.js');
    return (await Tesseract.recognize(file, 'eng')).data.text;
  }
  if (file.type !== 'application/pdf') throw new Error('Choose a PDF or an image file.');
  const { pdfText } = await import('./pdf');
  const text = await pdfText(file);
  if (text.trim().length < 20) throw new Error('This PDF is a scan with no readable text. Upload a photo or screenshot of it instead.');
  return text;
}

export function extractFields(text, ownGstin) {
  const updates = {};
  const take = (field, regex, clean = v => v.trim()) => {
    const match = text.match(regex);
    if (match && clean(match[1])) updates[field] = clean(match[1]);
  };
  take('invoiceNo', /Invoice\s*No\.?\s*:?\s*([A-Z0-9-]+)/i);
  take('customerName', /To\.?Customer\s*:\s*(.*?)(?=Address:|Mobile\s*No|Date:|GSTI?N|Email)/i);
  take('customerAddress', /Address:\s*(.*?)(?=Mobile\s*No|Date:|GSTI?N|Email)/i, removeCustomerAddressGstin);
  take('mobileNo', /Mobile\s*No\s*:\s*(\d+)/i);
  take('date', /Date:\s*(\d[\d-]+)/i, showDate);
  take('brandComplaintNo', /Brand\s*complaint\s*number\s*:?\s*([A-Z0-9-]*\d[A-Z0-9-]*)/i);

  // The PDF also prints our own GSTIN and email, so take the first one that is not ours.
  const gstin = (text.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/g) || []).find(g => g !== ownGstin);
  if (gstin) updates.customerGstn = gstin;
  take('customerEmail', /Email\s*:\s*([^\s]+@[^\s]+)/i);

  // Rejects trailing amounts from previous rows (like '1,414.82') and tax labels
  const itemRegex = /\b([1-9][0-9]?)\s+((?:(?!CGST|SGST|IGST|Total|Invoice|\.\d{2}\s)[A-Za-z0-9\s&/.,\-+()]){2,120}?)\s+(\d{1,5})\s+([\d,.]+)\s+(?:SGST|CGST|IGST)/gi;
  const items = [...text.matchAll(itemRegex)].map(m => ({
    siNo: m[1], description: m[2].trim(), qty: parseInt(m[3], 10), unitCost: parseFloat(m[4].replace(/,/g, '')),
    uom: 'Nos', hsn: '', gstRate: 18,
  }));
  if (items.length) updates.items = items;
  return updates;
}
