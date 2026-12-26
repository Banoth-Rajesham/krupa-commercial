import { jsPDF } from "jspdf";
import { BUSINESS } from "../../business";
import { splitTax, isInterState } from "../../lib/gst";

const inr = n => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function amountToWordsINR(num) {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const convert = (n) => {
    if (n === 0) return 'Zero ';
    let str = '';
    const n2w = (n) => {
      if (n < 20) return a[n];
      if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
      if (n < 1000) return a[Math.floor(n / 100)] + 'Hundred ' + (n % 100 !== 0 ? n2w(n % 100) : '');
      return '';
    };
    if (n >= 10000000) { str += n2w(Math.floor(n / 10000000)) + 'Crore '; n %= 10000000; }
    if (n >= 100000) { str += n2w(Math.floor(n / 100000)) + 'Lakh '; n %= 100000; }
    if (n >= 1000) { str += n2w(Math.floor(n / 1000)) + 'Thousand '; n %= 1000; }
    str += n2w(n);
    return str;
  };
  const whole = Math.floor(num);
  const fraction = Math.round((num - whole) * 100);
  let res = convert(whole);
  if (fraction > 0) res += 'And ' + convert(fraction).replace('Rupees ','') + 'Paise ';
  return res.trim();
}

export async function generateWorkOrder(data) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const inter = isInterState(data.supply, data.fromGstn, data.customerGstn);
  const pageW = 210;
  const marginX = 10;
  const marginY = 10;
  const contentW = pageW - marginX * 2;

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

  const outerX = marginX;
  let curY = marginY;
  const outerW = contentW;

  // Header
  curY += 8;
  setFont("bold", 28);
  doc.setTextColor(...BLUE);
  doc.text(BUSINESS.name, outerX + outerW / 2, curY + 6, { align: "center" });

  setFont("normal", 9.5);
  doc.setTextColor(...BLACK);
  doc.text(`Address: ${BUSINESS.addressLines[0]}`, outerX + outerW / 2, curY + 14, { align: "center" });
  doc.text(BUSINESS.addressLines[1], outerX + outerW / 2, curY + 18, { align: "center" });
  doc.text(`PH NO: ${data.fromPhone || ""}`, outerX + outerW / 2, curY + 22, { align: "center" });
  curY += 28;

  // Tax Invoice Bar
  doc.setFillColor(248, 184, 139); 
  doc.rect(outerX, curY, outerW, 8, 'F');
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  hLine(outerX, outerX + outerW, curY + 8, GRID_BORDER, 0.4);
  setFont("bold", 12);
  doc.text("TAX INVOICE", outerX + outerW / 2, curY + 5.5, { align: "center" });
  curY += 8;

  const woCols = {
    sl:    { x: outerX,            w: 12 },
    desc:  { x: outerX + 12,       w: 85 }, // Adjusted from 88
    qty:   { x: outerX + 97,       w: 25 }, // Increased to fit "Quantity / UOM"
    unit:  { x: outerX + 122,      w: 22 }, 
    tax:   { x: outerX + 144,      w: 22 }, 
    gst:   { x: outerX + 166,      w: 24 }, // Increased
  };

  // Details Grid
  const detailsStartY = curY;
  const splitX = outerX + 97; // Aligned with woCols.qty.x
  const rightColX = splitX;
  setFont("normal", 11);
  doc.text("To,", outerX + 3, curY + 5);
  setFont("bold", 11.5);
  doc.text(data.customerName || "", outerX + 3, curY + 11);
  setFont("normal", 10.5);
  const addrLines = doc.splitTextToSize(data.customerAddress || "", splitX - outerX - 5);
  doc.text(addrLines, outerX + 3, curY + 17);

  const rdRows = [
    ["Work Order No", data.workOrderNo],
    ["WO Date", data.woDate],
    ["Supplier Name", BUSINESS.displayName],
    ["Supplier code", BUSINESS.supplierCode],
    ["Invoice No", data.invoiceNo],
    ["Invoice Date", data.date],
    ["Vendor GSTIN:", data.fromGstn],
    ["PAN No.", String(data.fromGstn || "").slice(2, 12)],
  ];

  const internalDivX = rightColX + 35; // Fixed width for labels (35mm)

  let tempY = detailsStartY;
  rdRows.forEach((row, i) => {
    const h = 7.5;
    setFont("bold", 10.5);
    doc.text(row[0], rightColX + 2, tempY + 5.5);
    setFont("normal", 10.5);
    doc.text(String(row[1] || ""), internalDivX + 2, tempY + 5.5);
    if (i < rdRows.length - 1) hLine(rightColX, outerX + outerW, tempY + h, GRID_LINE, 0.2);
    tempY += h;
  });

  // Ensure the section is tall enough for both the address and the details grid
  const leftSectionHeight = 17 + addrLines.length * 5;
  const finalGridY = Math.max(tempY, detailsStartY + leftSectionHeight);

  vLine(outerX, detailsStartY, finalGridY, GRID_BORDER, 0.4);
  vLine(rightColX, detailsStartY, finalGridY, GRID_BORDER, 0.3); // Darker divider
  vLine(internalDivX, detailsStartY, finalGridY, GRID_BORDER, 0.3); // Darker divider
  vLine(outerX + outerW, detailsStartY, finalGridY, GRID_BORDER, 0.4);
  hLine(outerX, outerX + outerW, finalGridY, GRID_BORDER, 0.4);
  curY = finalGridY;

  // Table
  const tableStartY = curY; // Start of items table
  const tblH = 14;
  doc.setFillColor(245, 245, 245);
  doc.rect(outerX, curY, outerW, tblH, 'F');
  setFont("bold", 9.5); // Slightly smaller to ensure fit
  doc.text("SI NO", colsToX(woCols.sl), curY + 8, { align: "center" });
  doc.text("Description/HSN/SAC Code", colsToX(woCols.desc), curY + 8, { align: "center" });
  doc.text("Quantity / UOM", colsToX(woCols.qty), curY + 8, { align: "center" });
  doc.text("Unit Rate", colsToX(woCols.unit), curY + 5.5, { align: "center" });
  doc.text("(INR)", colsToX(woCols.unit), curY + 10.5, { align: "center" });
  doc.text("Tax Amt", colsToX(woCols.tax), curY + 5.5, { align: "center" });
  doc.text("(INR)", colsToX(woCols.tax), curY + 10.5, { align: "center" });
  doc.text("GST Details", colsToX(woCols.gst), curY + 8, { align: "center" });
  hLine(outerX, outerX + outerW, curY + tblH, GRID_BORDER, 0.4);
  curY += tblH;

  function colsToX(c) { return c.x + c.w / 2; }

  let sumBase = 0;
  let sumTax = 0;

  data.items.forEach((item, i) => {
    const descLines = doc.splitTextToSize(item.description, woCols.desc.w - 4);
    const rowH = Math.max(50, descLines.length * 7 + 10);
    const midY = curY + (rowH / 2);

    const line = splitTax(Number(item.qty) * Number(item.unitCost), item.gstRate, inter);
    const base = line.taxable;
    const tax = line.gst;
    sumBase += base;
    sumTax += tax;

    setFont("bold", 11.5);
    doc.text(String(item.siNo || (i+1)), colsToX(woCols.sl), midY, { align: "center" });
    setFont("normal", 11);
    doc.text(descLines, woCols.desc.x + 2, curY + 12);
    doc.text(Number(item.qty).toFixed(3), colsToX(woCols.qty), midY - 2, { align: "center" });
    doc.text(item.uom || "AU", colsToX(woCols.qty), midY + 4, { align: "center" });
    doc.text(inr(item.unitCost), colsToX(woCols.unit), midY, { align: "center" });
    doc.text(inr(tax), colsToX(woCols.tax), midY, { align: "center" });
    setFont("normal", 7.5); // Very small to ensure it stays inside the box
    if (inter) {
      doc.text(`IGST : ${inr(line.igst)}`, colsToX(woCols.gst), midY, { align: "center" });
    } else {
      doc.text(`SGST : ${inr(line.sgst)}`, colsToX(woCols.gst), midY - 3.5, { align: "center" });
      doc.text(`CGST : ${inr(line.cgst)}`, colsToX(woCols.gst), midY + 3.5, { align: "center" });
    }

    hLine(outerX, outerX + outerW, curY + rowH, GRID_LINE, 0.2);
    curY += rowH;
  });

  Object.values(woCols).forEach((c, idx) => { 
    if (idx > 0) vLine(c.x, tableStartY, curY, GRID_BORDER, 0.3); 
  });
  vLine(outerX, tableStartY, curY, GRID_BORDER, 0.4);
  vLine(outerX + outerW, tableStartY, curY, GRID_BORDER, 0.4);

  // Totals
  const sumTotal = Math.round((sumBase + sumTax) * 100) / 100;
  const footerX = woCols.qty.x; // Moved left to give more space
  const footerW = outerW - (footerX - outerX);
  const footerDivX = footerX + (footerW * 0.5); // Center the divider in the wider box

  const footerRows = [
    ["Net Amt(INR)", inr(sumBase)],
    ["Taxes (INR)", inr(sumTax)],
    ["Total Value(INR)", inr(sumTotal)]
  ];

  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  setFont("normal", 10.5); // Changed from bold to normal
  const words = `${amountToWordsINR(sumTotal).toUpperCase()} Rupees`;
  const wordWrap = doc.splitTextToSize(`Total WO Amount in words: ${words}`, footerX - outerX - 5);
  doc.text(wordWrap, outerX + 2, curY + 8);

  footerRows.forEach((r, i) => {
    const h = 10;
    setFont("bold", 10.5);
    doc.text(r[0], footerX + 3, curY + 6.5);
    vLine(footerDivX, curY, curY + h, GRID_BORDER, 0.3);
    doc.text("Rs. ", footerDivX + 3, curY + 6.5); 
    doc.text(r[1], outerX + outerW - 3, curY + 6.5, { align: "right" });
    if (i < 2) hLine(footerX, outerX + outerW, curY + h, GRID_LINE, 0.2);
    curY += h;
  });

  vLine(footerX, curY - 30, curY, GRID_BORDER, 0.4);
  vLine(footerDivX, curY - 30, curY, GRID_BORDER, 0.3);
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);

  // Bottom Space
  const bottomH = 55;
  vLine(outerX, curY, curY + bottomH, GRID_BORDER, 0.4);
  vLine(outerX + outerW, curY, curY + bottomH, GRID_BORDER, 0.4);
  curY += bottomH;
  setFont("bold", 12.5);
  doc.text("Authorized Stamp & Signature", outerX + 8, curY - 10);
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);

  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.6);
  doc.rect(outerX, marginY, outerW, curY - marginY);

  return doc;
}
