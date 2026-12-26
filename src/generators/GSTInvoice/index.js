import { jsPDF } from "jspdf";
import { BUSINESS } from "../../business";
import { addFonts } from "../fonts";
import { dotted, drawSheet } from "../sheet";

// Loaded once and shrunk to print size, so the live preview can redraw quickly.
let stampImage;
const loadStamp = (url) => {
  stampImage ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 700 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ink = canvas.getContext('2d');
      ink.imageSmoothingQuality = 'high';
      // Slightly tilted and not fully solid, like a stamp pressed by hand.
      ink.globalAlpha = 0.88;
      ink.translate(canvas.width / 2, canvas.height / 2);
      ink.rotate(-7 * Math.PI / 180);
      ink.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { stampImage = undefined; resolve(null); };
    img.src = url;
  });
  return stampImage;
};

const NOTE_LINE = 4.2;
const STAMP = 38; // millimetres, the size of a real round stamp

async function wrapNotes(text) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  await addFonts(doc);
  doc.setFont("Caladea", "normal");
  doc.setFontSize(9.2);
  return doc.splitTextToSize(text, 184).slice(0, 12);
}

// Same layout as the work order, with the notes, bank details and stamp below the totals.
// A quotation has its own title, number, validity date and notes.
export async function generateGSTInvoice(data, quotation = false) {
  const stamp = BUSINESS.stampUrl ? await loadStamp(BUSINESS.stampUrl) : null;
  const notes = quotation
    ? [`This is a quotation, not a tax invoice.${data.validUntil ? ` These prices are valid until ${dotted(data.validUntil)}.` : ""}`, ...(data.terms?.trim() ? await wrapNotes(data.terms.trim()) : [])]
    : ["Goods Sold and Service done the amount not refundable."];
  const extraNotes = (notes.length - 1) * NOTE_LINE;

  return drawSheet(data, {
    title: quotation ? "QUOTATION" : "TAX INVOICE",
    phone: data.fromPhone || "",
    customerRows: [["GSTIN No: ", data.customerGstn, "bold"], ["Mobile No : ", data.mobileNo], ["Email : ", data.customerEmail]].filter(([, value]) => value),
    rightRows: [
      [quotation ? "Quotation No" : "Invoice No", data.invoiceNo], [quotation ? "Quotation Date" : "Invoice Date", dotted(data.date)],
      quotation ? ["Valid until", dotted(data.validUntil)] : ["Brand complaint number", data.brandComplaintNo],
      ["Supplier Name", BUSINESS.displayName], ["Phone", data.fromPhone], ["Email", data.fromEmail],
      ["Vendor GSTIN:", data.fromGstn, "bold"], ["PAN No.", String(data.fromGstn || "").slice(2, 12), "bold"],
    ],
    footerHeight: 63 + extraNotes,
    drawFooter: ({ doc, write, y, X }) => {
      const left = X.left + 2;
      const right = X.right - 5;
      write("Notes:", left, y + 5, { style: "bold" });
      notes.forEach((line, i) => write(line, left, y + 9.6 + i * NOTE_LINE));

      const bankY = y + 19 + extraNotes;
      write("Bank Details:", left, bankY, { style: "bold", size: 10.5 });
      write(`A/c Name: ${data.bankHolder || BUSINESS.displayName}`, left, bankY + 5.5, { size: 10 });
      write(`A/c No: ${data.acNo || ""}`, left, bankY + 10.5, { size: 10 });
      write(`IFSC: ${data.ifsc || ""}`, left, bankY + 15.5, { size: 10 });

      // One centred column: company name, stamp, signature line
      const middle = right - 27;
      write(`For ${BUSINESS.name}`, middle, bankY - 5, { style: "bold", size: 11, align: "center" });
      if (stamp) doc.addImage(stamp, "PNG", middle - STAMP / 2, bankY - 2.5, STAMP, STAMP, "stamp", "FAST");
      write("Authorized Signature", middle, bankY + 41, { size: 10.5, align: "center" });
    },
  });
}
