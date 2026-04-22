import { jsPDF } from "jspdf";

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
  let res = convert(whole) + 'Rupees ';
  if (fraction > 0) res += 'And ' + convert(fraction).replace('Rupees ','') + 'Paise ';
  return res + 'Only';
}

export async function generateWorkOrder(data) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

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
  doc.text("KRUPA ENTERPRISES", outerX + outerW / 2, curY + 6, { align: "center" });

  setFont("normal", 9.5);
  doc.setTextColor(...BLACK);
  doc.text("Adress:3-3-5/56/5/4/1/A, SRI NAGAR COLONY, RAMANTHAPUR", outerX + outerW / 2, curY + 14, { align: "center" });
  doc.text("HYDERABAD , 500013", outerX + outerW / 2, curY + 18, { align: "center" });
  doc.text(`PH NO:${data.fromPhone || "7674902277, 9182874261"}`, outerX + outerW / 2, curY + 22, { align: "center" });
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
    desc:  { x: outerX + 12,       w: 70 },
    qty:   { x: outerX + 82,       w: 24 },
    unit:  { x: outerX + 106,      w: 28 }, 
    tax:   { x: outerX + 134,      w: 28 },
    gst:   { x: outerX + 162,      w: 28 },
  };

  // Details Grid
  const detailsStartY = curY;
  const splitX = woCols.qty.x;
  const rightColX = splitX;
  const rightColW = outerW - (splitX - outerX);

  setFont("normal", 11);
  doc.text("To,", outerX + 3, curY + 5);
  setFont("bold", 11.5);
  doc.text(data.customerName || "BLUE STAR LIMITED", outerX + 3, curY + 11);
  setFont("normal", 10.5);
  const addrLines = doc.splitTextToSize(data.customerAddress || "", splitX - outerX - 5);
  doc.text(addrLines, outerX + 3, curY + 17);

  const rdRows = [
    ["Work Order No", data.workOrderNo || "3001218419"],
    ["WO Date", data.woDate || "21.04.2026"],
    ["Supplier Name", "Krupa Enterprises"],
    ["Supplier code", "LK01180-00"],
    ["Invoice No", data.invoiceNo || "KE-BSL-041"],
    ["Invoice Date", data.date || "21.04.2026"],
    ["Vendor GSTIN:", "36MUHPS6665J1ZK"],
    ["PAN No.", "MUHPS6665J"],
  ];

  const headerDivX = woCols.unit.x - rightColX;
  const valRatio = headerDivX / rightColW;
  const internalDivX = rightColX + (rightColW * valRatio);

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

  vLine(outerX, detailsStartY, tempY, GRID_BORDER, 0.4);
  vLine(rightColX, detailsStartY, tempY, GRID_LINE, 0.4);
  vLine(internalDivX, detailsStartY, tempY, GRID_LINE, 0.2);
  vLine(outerX + outerW, detailsStartY, tempY, GRID_BORDER, 0.4);
  hLine(outerX, outerX + outerW, tempY, GRID_BORDER, 0.4);
  curY = tempY;

  // Table
  const tblH = 14;
  doc.setFillColor(245, 245, 245);
  doc.rect(outerX, curY, outerW, tblH, 'F');
  setFont("bold", 10.5);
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

    const base = Number(item.qty) * Number(item.unitCost);
    const tax = base * (Number(item.gstRate) / 100);
    sumBase += base;
    sumTax += tax;

    setFont("bold", 11.5);
    doc.text(String(item.siNo || (i+1)), colsToX(woCols.sl), midY, { align: "center" });
    setFont("normal", 11);
    doc.text(descLines, woCols.desc.x + 2, curY + 12);
    doc.text(Number(item.qty).toFixed(3), colsToX(woCols.qty), midY - 2, { align: "center" });
    doc.text(item.uom || "AU", colsToX(woCols.qty), midY + 4, { align: "center" });
    doc.text(Number(item.unitCost).toLocaleString('en-IN'), woCols.unit.x + woCols.unit.w - 2, midY, { align: "right" });
    doc.text(tax.toLocaleString('en-IN'), colsToX(woCols.tax), midY, { align: "center" });
    setFont("normal", 10.5);
    doc.text(`SGST : ${(tax/2).toLocaleString('en-IN')}`, woCols.gst.x + 2, midY - 2);
    doc.text(`CGST : ${(tax/2).toLocaleString('en-IN')}`, woCols.gst.x + 2, midY + 3);

    hLine(outerX, outerX + outerW, curY + rowH, GRID_LINE, 0.2);
    curY += rowH;
  });

  Object.values(woCols).forEach((c, idx) => { if (idx > 0) vLine(c.x, detailsStartY + (curY - detailsStartY), curY, GRID_LINE, 0.2); });
  vLine(outerX, detailsStartY, curY, GRID_BORDER, 0.4);
  vLine(outerX + outerW, detailsStartY, curY, GRID_BORDER, 0.4);

  // Totals
  const sumTotal = sumBase + sumTax;
  const footerX = woCols.unit.x + 10;
  const footerW = outerW - (footerX - outerX);
  const footerDivX = footerX + (footerW * 0.45);

  const footerRows = [
    ["Net Amt(INR)", sumBase.toLocaleString('en-IN')],
    ["Taxes (INR)", sumTax.toLocaleString('en-IN')],
    ["Total Value(INR)", sumTotal.toLocaleString('en-IN')]
  ];

  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  setFont("bold", 10.5);
  const wordWrap = doc.splitTextToSize(`Total Amount in Words: ${amountToWordsINR(sumTotal).toUpperCase()}`, footerX - outerX - 5);
  doc.text(wordWrap, outerX + 2, curY + 8);

  footerRows.forEach((r, i) => {
    const h = 10;
    setFont("bold", 11);
    doc.text(r[0], footerX + 2, curY + 6.5);
    vLine(footerDivX, curY, curY + h, GRID_LINE, 0.2);
    doc.text("Rs.", footerDivX + 2, curY + 6.5);
    doc.text(r[1], outerX + outerW - 2, curY + 6.5, { align: "right" });
    if (i < 2) hLine(footerX, outerX + outerW, curY + h, GRID_LINE, 0.2);
    curY += h;
  });

  vLine(footerX, curY - 30, curY, GRID_BORDER, 0.4);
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

  if (data.isPreview) {
    const pdfBlob = doc.output('blob');
    window.open(URL.createObjectURL(pdfBlob), '_blank');
  } else {
    doc.save(`WorkOrder_${data.invoiceNo}.pdf`);
  }
}
