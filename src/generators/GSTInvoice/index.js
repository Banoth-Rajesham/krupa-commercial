import { jsPDF } from "jspdf";
import { BUSINESS } from "../../business";
import { PAGE_BOTTOM, numberPages, toRows } from "../pages";
import { splitTax, isInterState } from "../../lib/gst";

const inr = n => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { stampImage = undefined; resolve(null); };
    img.src = url;
  });
  return stampImage;
};

// A quotation uses the same layout with its own title, number, validity date and notes.
export async function generateGSTInvoice(data, quotation = false) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const marginX = 10;
  const marginY = 10;
  const outerW = 190;
  const outerX = marginX;

  const BLUE = [26, 91, 156];
  const BLACK = [0, 0, 0];
  const GRID_LINE = [180, 180, 180];
  const GRID_BORDER = [0, 0, 0];

  const setFont = (style = "normal", size = 10) => {
    doc.setFont("times", style);
    doc.setFontSize(size);
  };

  const hLine = (x1, x2, y, color = BLACK, lw = 0.2) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(lw);
    doc.line(x1, y, x2, y);
  };

  const vLine = (x, y1, y2, color = BLACK, lw = 0.2) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(lw);
    doc.line(x, y1, x, y2);
  };

  const stampSigUrl = BUSINESS.stampUrl ? await loadStamp(BUSINESS.stampUrl) : null;
  const inter = isInterState(data.supply, data.fromGstn, data.customerGstn);

  let curY = marginY;

  // Table
  const cols = {
    sl:    { x: outerX,       w: 12 },
    desc:  { x: outerX + 12,  w: 75 },
    qty:   { x: outerX + 87,  w: 15 },
    unit:  { x: outerX + 102, w: 25 },
    tax:   { x: outerX + 127, w: 28 },
    total: { x: outerX + 155, w: 35 },
  };

  // Every page starts with the same letterhead, details and table headings.
  let tableStartY = curY;
  const startPage = () => {
    curY = marginY;
    // Header Title
    curY += 8;
    setFont("bold", 26);
    doc.setTextColor(...BLUE);
    doc.text(BUSINESS.name, outerX + outerW/2, curY, { align: "center" });

    setFont("normal", 9.5);
    doc.setTextColor(...BLACK);
    doc.text(`Address: ${BUSINESS.addressLines[0]}`, outerX + outerW/2, curY + 6, { align: "center" });
    doc.text(BUSINESS.addressLines[1], outerX + outerW/2, curY + 10, { align: "center" });
    doc.text(`PH NO: ${data.fromPhone || ""}`, outerX + outerW/2, curY + 14, { align: "center" });
    curY += 20;

    // TAX INVOICE Bar
    doc.setFillColor(248, 184, 139);
    doc.rect(outerX, curY, outerW, 8, 'F');
    hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
    hLine(outerX, outerX + outerW, curY + 8, GRID_BORDER, 0.4);
    setFont("bold", 12);
    doc.text(quotation ? "QUOTATION" : "TAX INVOICE", outerX + outerW/2, curY + 5.5, { align: "center" });
    curY += 8;

    // Information Grid
    const gridStartY = curY;
    const splitX = outerX + 95;
    const colW = 95;

    setFont("normal", 10.5);
    doc.text("From,", outerX + 3, curY + 5);
    setFont("bold", 11);
    doc.text(BUSINESS.displayName, outerX + 3, curY + 10.5);
    setFont("normal", 10.5);
    doc.text(`Phone: ${data.fromPhone || ""}`, outerX + 3, curY + 17);
    doc.setTextColor(128, 0, 128);
    doc.text(data.fromEmail || "", outerX + 3, curY + 23);
    doc.setTextColor(...BLACK);
    doc.text("GSTN NO: ", outerX + 3, curY + 29);
    doc.setTextColor(204, 0, 0);
    doc.text(data.fromGstn || "", outerX + 22, curY + 29);
    doc.setTextColor(...BLACK);

    // Right Side List
    const details = [
      [quotation ? "Quotation No." : "Invoice No.", data.invoiceNo],
      ["Customer Name :", data.customerName],
      ["Address:", data.customerAddress],
      ["Mobile No :", data.mobileNo],
      ["Date:", data.date],
      ["GSTN No.", data.customerGstn],
      quotation ? ["Valid until", data.validUntil] : ["Brand complaint number", data.brandComplaintNo],
      ["Email :", data.customerEmail],
    ];

    let rightY = gridStartY;
    details.forEach((row, idx) => {
      setFont("bold", 10);
      const labelLines = doc.splitTextToSize(String(row[0] || ""), 41);
      const valLines = doc.splitTextToSize(String(row[1] || ""), colW - 49);
      const rowH = Math.max(7, Math.max(labelLines.length, valLines.length) * 5 + 1);
    
      doc.text(labelLines, splitX + 2, rightY + 5);
      setFont("normal", 10);
      doc.text(valLines, splitX + 47, rightY + 5);
    
      if (idx < details.length - 1) hLine(splitX, splitX + colW, rightY + rowH, GRID_LINE, 0.2);
      rightY += rowH;
    });

    vLine(outerX, gridStartY, rightY, GRID_BORDER, 0.4);
    vLine(splitX, gridStartY, rightY, GRID_BORDER, 0.3); // Darker divider
    vLine(splitX + 45, gridStartY, rightY, GRID_BORDER, 0.3);
    vLine(outerX + outerW, gridStartY, rightY, GRID_BORDER, 0.4);
    hLine(outerX, outerX + outerW, rightY, GRID_BORDER, 0.4);
    curY = rightY;

    tableStartY = curY;
    doc.setFillColor(245, 245, 245);
    doc.rect(outerX, curY, outerW, 10, 'F');
    setFont("bold", 10);
    doc.text("Sl no.",     cols.sl.x + cols.sl.w/2,   curY + 6.5, { align: "center" });
    doc.text("Description",cols.desc.x + cols.desc.w/2, curY + 6.5, { align: "center" });
    doc.text("QTY",        cols.qty.x + cols.qty.w/2,   curY + 6.5, { align: "center" });
    doc.text("Unit cost",  cols.unit.x + cols.unit.w/2, curY + 6.5, { align: "center" });
    doc.text(inter ? "IGST" : "CGST/SGST",  cols.tax.x + cols.tax.w/2,   curY + 6.5, { align: "center" });
    doc.text("Total Amt",  cols.total.x + cols.total.w/2, curY + 6.5, { align: "center" });
    hLine(outerX, outerX + outerW, curY + 10, GRID_BORDER, 0.4);
    curY += 10;
  };

  // Column lines for the rows drawn on this page
  const closeTable = () => {
    Object.values(cols).forEach((c, idx) => {
      if (idx > 0) vLine(c.x, tableStartY, curY, GRID_BORDER, 0.3);
    });
    vLine(outerX, tableStartY, curY, GRID_BORDER, 0.4);
    vLine(outerX + outerW, tableStartY, curY, GRID_BORDER, 0.4);
    hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  };

  const drawBorder = (bottom) => {
    doc.setDrawColor(...BLUE);
    doc.setLineWidth(0.6);
    doc.rect(outerX, marginY, outerW, bottom - marginY);
  };

  const nextPage = () => {
    closeTable();
    drawBorder(curY);
    doc.addPage();
    startPage();
  };

  setFont("normal", 9.5);
  const notes = quotation
    ? [`This is a quotation, not a tax invoice.${data.validUntil ? ` These prices are valid until ${data.validUntil}.` : ""}`, ...(data.terms?.trim() ? doc.splitTextToSize(data.terms.trim(), outerW - 6).slice(0, 12) : [])]
    : ["Goods Sold and Service done the amount not refundable."];
  const extraNotes = (notes.length - 1) * 4.5;
  const FOOTER_HEIGHT = 77 + extraNotes; // total, notes, bank details and signature stay together
  startPage();

  setFont("normal", 10);
  const firstRowY = curY;
  const rows = toRows(doc, data.items, cols.desc.w - 4, Math.floor((PAGE_BOTTOM - firstRowY - 4) / 6));
  let totalBase = 0;
  let totalTax = 0;

  rows.forEach(({ item, lines, serial }, i) => {
    const h = Math.max(12, lines.length * 6 + 4);
    // The last row moves together with the total, so a total is not left alone on a page.
    const needed = i === rows.length - 1 ? h + FOOTER_HEIGHT : h;
    if (curY > firstRowY && curY + needed > PAGE_BOTTOM) nextPage();

    // The number is written first: "Fill from a PDF" reads the text in this order.
    if (serial) {
      setFont("bold", 10.5);
      doc.text(String(serial), cols.sl.x + cols.sl.w/2, curY + 7, { align: "center" });
    }
    setFont("normal", 10);
    doc.text(lines, cols.desc.x + 2, curY + 7);
    if (serial) {
      const line = splitTax(Number(item.qty) * Number(item.unitCost), item.gstRate, inter);
      totalBase += line.taxable;
      totalTax += line.gst;
      doc.text(String(item.qty), cols.qty.x + cols.qty.w/2, curY + 7, { align: "center" });
      doc.text(inr(item.unitCost), cols.unit.x + cols.unit.w - 2, curY + 7, { align: "right" });
      setFont("normal", 8.5); // Smaller to fit amount text
      if (inter) {
        doc.text(`IGST: ${inr(line.igst)}`, cols.tax.x + cols.tax.w/2, curY + 7, { align: "center" });
      } else {
        doc.text(`SGST: ${inr(line.sgst)}`, cols.tax.x + cols.tax.w/2, curY + 5, { align: "center" });
        doc.text(`CGST: ${inr(line.cgst)}`, cols.tax.x + cols.tax.w/2, curY + 10, { align: "center" });
      }
      setFont("normal", 10.5);
      doc.text(inr(line.total), cols.total.x + cols.total.w - 2, curY + 7, { align: "right" });
    }

    hLine(outerX, outerX + outerW, curY + h, GRID_LINE, 0.2);
    curY += h;
  });
  if (curY + FOOTER_HEIGHT > PAGE_BOTTOM) nextPage();
  closeTable();

  // Totals
  const totalVal = totalBase + totalTax;
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  setFont("bold", 12);
  doc.text("Total Amount (INR)", outerX + (cols.total.x - outerX) / 2, curY + 8, { align: "center" });
  vLine(cols.total.x, curY, curY + 12, GRID_BORDER, 0.4);
  doc.text(`Rs. ${inr(totalVal)}`, outerX + outerW - 2, curY + 8, { align: "right" });
  curY += 12;
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);

  // Footer / Stamp Area
  curY += 5;
  setFont("bold", 10);
  doc.text("Notes:", outerX + 2, curY);
  setFont("normal", 9.5);
  notes.forEach((line, i) => doc.text(line, outerX + 2, curY + 5 + i * 4.5));

  const bankY = curY + 15 + extraNotes;
  setFont("bold", 11);
  doc.text("Bank Details:", outerX + 2, bankY);
  setFont("normal", 10.5);
  doc.text(`A/c Name: ${data.bankHolder || BUSINESS.displayName}`, outerX + 2, bankY + 6);
  doc.text(`A/c No: ${data.acNo || ""}`, outerX + 2, bankY + 11);
  doc.text(`IFSC: ${data.ifsc || ""}`, outerX + 2, bankY + 16);

  if (stampSigUrl) {
    const size = 50;
    // Moved up from bankY + 2 to bankY - 8
    doc.addImage(stampSigUrl, 'PNG', outerX + outerW - size - 5, bankY - 8, size, size, 'stamp', 'FAST');
  }

  setFont("bold", 11.5);
  // Moved up from bankY + 35 to bankY + 25
  doc.text(`For ${BUSINESS.name}`, outerX + outerW - 5, bankY + 25, { align: "right" });
  // Moved up from bankY + 50 to bankY + 40
  doc.text("Authorized Signature", outerX + outerW - 5, bankY + 40, { align: "right" });

  drawBorder(bankY + 45);
  numberPages(doc);

  return doc;
}
