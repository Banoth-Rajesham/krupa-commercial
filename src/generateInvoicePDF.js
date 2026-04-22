import { jsPDF } from "jspdf";

function amountToWordsINR(num) {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n2w = (n) => {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
    if (n < 1000) return a[Math.floor(n / 100)] + 'Hundred ' + (n % 100 !== 0 ? n2w(n % 100) : '');
    return '';
  };

  const convert = (n) => {
    if (n === 0) return 'Zero ';
    let str = '';
    if (n >= 10000000) {
      str += n2w(Math.floor(n / 10000000)) + 'Crore ';
      n %= 10000000;
    }
    if (n >= 100000) {
      str += n2w(Math.floor(n / 100000)) + 'Lakh ';
      n %= 100000;
    }
    if (n >= 1000) {
      str += n2w(Math.floor(n / 1000)) + 'Thousand ';
      n %= 1000;
    }
    str += n2w(n);
    return str;
  };

  const whole = Math.floor(num);
  const fraction = Math.round((num - whole) * 100);
  let res = convert(whole) + 'Rupees ';
  if (fraction > 0) res += 'And ' + n2w(fraction) + 'Paise ';
  return res + 'Only';
}

export async function generateInvoicePDF(data, type = 'GST') {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const pageW = 210;
  const marginX = 10;
  const marginY = 10;
  const contentW = pageW - marginX * 2;

  const BLUE = [26, 91, 156];
  const BLACK = [0, 0, 0];
  const GRID_LINE = [120, 120, 120];
  const GRID_BORDER = [0, 0, 0];

  const setFont = (style = "normal", size = 10, family = "times") => {
    doc.setFont(family, style);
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

  const text = (str, x, y, opts = {}) => {
    doc.text(String(str ?? ""), x, y, opts);
  };

  const loadImage = (url) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = Math.max(img.width, img.height);
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.beginPath();
        ctx.arc(size/2, size/2, size/2, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, 0, 0, size, size);
        const imageData = ctx.getImageData(0, 0, size, size);
        const pdata = imageData.data;
        for (let i = 0; i < pdata.length; i += 4) {
          const r = pdata[i], g = pdata[i+1], b = pdata[i+2];
          if ((r > 180 && g > 180 && b > 180) || (Math.abs(r-g) < 20 && Math.abs(g-b) < 20 && r > 160)) {
            pdata[i+3] = 0; 
          }
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  const stampDataUrl = (type === 'GST' && !data.noStamp) ? await loadImage('/stamp.png') : null;

  const outerX = marginX;
  let curY = marginY;
  const outerW = contentW;

  // 1. HEADER
  curY += 8;
  setFont("bold", 28);
  doc.setTextColor(...BLUE);
  text("KRUPA ENTERPRISES", outerX + outerW / 2, curY + 6, { align: "center" });

  setFont("normal", 9.5);
  doc.setTextColor(...BLACK);
  text("Adress:3-3-5/56/5/4/1/A, SRI NAGAR COLONY, RAMANTHAPUR", outerX + outerW / 2, curY + 14, { align: "center" });
  text("HYDERABAD , 500013", outerX + outerW / 2, curY + 18, { align: "center" });
  text(`PH NO:${data.fromPhone || "7674902277, 9182874261"}`, outerX + outerW / 2, curY + 22, { align: "center" });
  curY += 28;

  // 2. TAX INVOICE BAR
  doc.setFillColor(248, 184, 139); 
  doc.rect(outerX, curY, outerW, 8, 'F');
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  hLine(outerX, outerX + outerW, curY + 8, GRID_BORDER, 0.4);
  setFont("bold", 12);
  text("TAX INVOICE", outerX + outerW / 2, curY + 5.5, { align: "center" });
  curY += 8;

  // 3. DETAILS GRID
  const woCols = {
    sl:    { x: outerX,            w: 12 },
    desc:  { x: outerX + 12,       w: 70 },
    qty:   { x: outerX + 82,       w: 24 },
    unit:  { x: outerX + 106,      w: 28 }, 
    tax:   { x: outerX + 134,      w: 28 },
    gst:   { x: outerX + 162,      w: 28 },
  };

  const detailsStartY = curY;
  const splitX = (type === 'WorkOrder') ? woCols.qty.x : outerX + 92;
  const rightColX = splitX;
  const rightColW = outerW - (splitX - outerX);
  const leftPadX = outerX + 3;

  if (type === 'GST') {
    setFont("normal", 10.5);
    text("From,", leftPadX, detailsStartY + 5);
    setFont("bold", 11);
    text("Krupa Enterprices (Bluestar limt )", leftPadX, detailsStartY + 10.5);
    setFont("normal", 10.5);
    text(`Phone: ${data.fromPhone || "7674902277, 9182874261."}`, leftPadX, detailsStartY + 17);
    doc.setTextColor(128, 0, 128);
    text(data.fromEmail || "Krupaenterprisess777@gmail.com", leftPadX, detailsStartY + 23);
    doc.setTextColor(...BLACK);
    text("GSTN NO: ", leftPadX, detailsStartY + 29);
    doc.setTextColor(204, 0, 0);
    text(data.fromGstn || "36MUHPS6665J1ZK", leftPadX + 22, detailsStartY + 29);
    doc.setTextColor(...BLACK);

    renderDetailsGrid([
      ["Invoice No.", data.invoiceNo],
      ["To.Customer :", data.customerName],
      ["Address:", data.customerAddress],
      ["Mobile No :", data.mobileNo],
      ["Date:", data.date],
      ["GSTN No.", data.customerGstn],
      ["Email :", data.customerEmail],
    ], rightColX, rightColW, detailsStartY, 0.45);
  } else {
    setFont("normal", 10.5);
    text("To,", leftPadX, detailsStartY + 5);
    setFont("bold", 11.5);
    text(data.customerName || "BLUE STAR LIMITED", leftPadX, detailsStartY + 10.5);
    setFont("normal", 10);
    const splitAddr = (data.customerAddress || "").split('\n');
    splitAddr.forEach((l, i) => {
      text(l, leftPadX, detailsStartY + 16.5 + i * 5);
    });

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
    renderDetailsGrid(rdRows, rightColX, rightColW, detailsStartY, headerDivX / rightColW);
  }

  function renderDetailsGrid(rows, x, w, startY, valRatio) {
    const divX = x + w * valRatio;
    let tempY = startY;
    rows.forEach((row, i) => {
      const h = 7.5;
      setFont("bold", 10);
      text(row[0], x + 2, tempY + 5.5);
      setFont("normal", 10.1);
      const valLines = doc.splitTextToSize(String(row[1] ?? ""), w * (1 - valRatio) - 4);
      valLines.forEach((l, li) => text(l, divX + 2, tempY + 5.5 + li * 4.5));
      if (i < rows.length - 1) hLine(x, x + w, tempY + h, GRID_LINE, 0.2);
      tempY += h;
    });
    vLine(x, startY, tempY, GRID_BORDER, 0.4);
    vLine(divX, startY, tempY, GRID_BORDER, 0.3); // Made divider darker
    hLine(outerX, outerX + outerW, tempY, GRID_BORDER, 0.4);
    curY = tempY;
  }

  // 4. ITEMS TABLE
  const cols = (type === 'GST') ? {
    sl:    { x: outerX,            w: 12 },
    desc:  { x: outerX + 12,       w: 68 },
    qty:   { x: outerX + 80,       w: 12 },
    unit:  { x: outerX + 92,       w: 32 },
    cgst:  { x: outerX + 124,      w: 24 },
    total: { x: outerX + 148,      w: 42 },
  } : woCols;

  const tblHeaderY = curY;
  const headerH2 = 14; // Taller header as requested
  doc.setFillColor(245, 245, 245);
  doc.rect(outerX, tblHeaderY, outerW, headerH2, 'F');

  setFont("bold", 10.5);
  const hOffy = tblHeaderY + 6.5;
  if (type === 'GST') {
    text("Sl no.",     cols.sl.x + cols.sl.w / 2,       hOffy + 1, { align: "center" });
    text("Description",cols.desc.x + cols.desc.w / 2,   hOffy + 1, { align: "center" });
    text("QTY",        cols.qty.x + cols.qty.w / 2,     hOffy + 1, { align: "center" });
    text("Unit cost",  cols.unit.x + cols.unit.w / 2,   hOffy + 1, { align: "center" });
    text("CGST/SGST",  cols.cgst.x + cols.cgst.w / 2,   hOffy + 1, { align: "center" });
    text("Total Amount",cols.total.x + cols.total.w / 2, hOffy + 1, { align: "center" });
  } else {
    text("SI NO",      cols.sl.x + cols.sl.w / 2,       hOffy + 1.5, { align: "center" });
    text("Description/HSN/SAC Code", cols.desc.x + cols.desc.w / 2, hOffy + 1.5, { align: "center" });
    text("Quantity / UOM", cols.qty.x + cols.qty.w / 2, hOffy + 1.5, { align: "center" });
    text("Unit Rate",  cols.unit.x + cols.unit.w / 2,   hOffy, { align: "center" });
    text("(INR)", cols.unit.x + cols.unit.w / 2, hOffy + 5, { align: "center" });
    text("Tax Amt",    cols.tax.x + cols.tax.w / 2,     hOffy, { align: "center" });
    text("(INR)", cols.tax.x + cols.tax.w / 2, hOffy + 5, { align: "center" });
    text("GST Details", cols.gst.x + cols.gst.w / 2,    hOffy + 1.5, { align: "center" });
  }
  hLine(outerX, outerX + outerW, tblHeaderY + headerH2, GRID_BORDER, 0.4);
  curY = tblHeaderY + headerH2;

  const sums = data.items.reduce((acc, item) => {
    if (!item || !item.description) return acc;
    const b = Number(item.qty) * Number(item.unitCost);
    const t = b * (Number(item.gstRate) / 100);
    return { base: acc.base + b, tax: acc.tax + t, total: acc.total + b + t };
  }, { base: 0, tax: 0, total: 0 });

  data.items.forEach((item, i) => {
    if (!item || !item.description) return;
    const ry = curY;
    const descLines = doc.splitTextToSize(String(item.description), cols.desc.w - 4);
    // Increased row height distance as requested
    const rowH = Math.max(type === 'WorkOrder' ? 50 : 20, descLines.length * 6.5 + 10);
    const tOffy = ry + (rowH / 2); // Vertically centered

    const base = Number(item.qty) * Number(item.unitCost);
    const tax = base * (Number(item.gstRate) / 100);
    const total = base + tax;

    setFont("bold", 11.5);
    text(String(item.siNo || (i + 1)), cols.sl.x + cols.sl.w / 2, tOffy, { align: "center" });
    setFont("normal", 11);
    descLines.forEach((l, li) => text(l, cols.desc.x + 2, ry + 12 + li * 6.5));

    if (type === 'GST') {
      text(String(item.qty), cols.qty.x + cols.qty.w / 2, tOffy, { align: "center" });
      text(Number(item.unitCost).toLocaleString('en-IN', {minimumFractionDigits: 2}), cols.unit.x + cols.unit.w - 2, tOffy, { align: "right" });
      text(`${Number(item.gstRate).toFixed(2)}%`, cols.cgst.x + cols.cgst.w / 2, tOffy, { align: "center" });
      text(total.toLocaleString('en-IN', {minimumFractionDigits: 2}), cols.total.x + cols.total.w - 2, tOffy, { align: "right" });
    } else {
      text(Number(item.qty).toFixed(3), cols.qty.x + cols.qty.w / 2, tOffy - 1.5, { align: "center" });
      text(item.uom || "AU", cols.qty.x + cols.qty.w / 2, tOffy + 5, { align: "center" });
      text(Number(item.unitCost).toLocaleString('en-IN', {minimumFractionDigits: 2}), cols.unit.x + cols.unit.w - 2, tOffy, { align: "right" });
      text(tax.toLocaleString('en-IN', {minimumFractionDigits: 2}), cols.tax.x + cols.tax.w / 2, tOffy, { align: "center" });
      setFont("normal", 9.5); // Slightly smaller to ensure fit
      // Increased vertical separation from 4mm to 8mm to prevent merging
      text(`SGST : ${(tax/2).toLocaleString('en-IN', {minimumFractionDigits: 2})}`, cols.gst.x + 2, tOffy - 3.5);
      text(`CGST : ${(tax/2).toLocaleString('en-IN', {minimumFractionDigits: 2})}`, cols.gst.x + 2, tOffy + 3.5);
    }
    hLine(outerX, outerX + outerW, ry + rowH, GRID_LINE, 0.2);
    curY += rowH;
  });

  // Use GRID_BORDER and slightly thicker lines for vertical column separation as requested
  Object.values(cols).forEach((col, idx) => { 
    if (idx > 0) vLine(col.x, tblHeaderY, curY, GRID_BORDER, 0.3); 
  });
  // Also ensure start and end vertical lines are border-thick
  vLine(outerX, tblHeaderY, curY, GRID_BORDER, 0.4);
  vLine(outerX + outerW, tblHeaderY, curY, GRID_BORDER, 0.4);

  // 5. TOTALS (With increased vertical distance)
  if (type === 'GST') {
    doc.setFillColor(245,245,245);
    doc.rect(outerX, curY, outerW, 12, 'F');
    hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
    setFont("bold", 12.5);
    text("Total Amount (INR)", outerX + (cols.total.x - outerX) / 2, curY + 8, { align: "center" });
    vLine(cols.total.x, curY, curY + 12, GRID_BORDER, 0.4);
    text(`Rs. ${sums.total.toLocaleString('en-IN', {minimumFractionDigits: 2})}`, outerX + outerW - 2, curY + 8, { align: "right" });
    curY += 12;
  } else {
    const sumSplitX = woCols.unit.x + 10;
    const fw = outerW - (sumSplitX - outerX);
    const rows = [
      ["Net Amt(INR)", sums.base.toLocaleString('en-IN', {minimumFractionDigits: 2})],
      ["Taxes (INR)", sums.tax.toLocaleString('en-IN', {minimumFractionDigits: 2})],
      ["Total Value(INR)", sums.total.toLocaleString('en-IN', {minimumFractionDigits: 2})]
    ];
    hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
    
    setFont("bold", 10.5);
    const wordsText = `Total Amount in Words: ${amountToWordsINR(sums.total).toUpperCase()}`;
    const wrapWords = doc.splitTextToSize(wordsText, sumSplitX - outerX - 5);
    wrapWords.forEach((l, li) => text(l, outerX + 2, curY + 8 + li * 6));
    
    rows.forEach((r, i) => {
      const h = 10; // Taller footer rows
      setFont("bold", 11);
      text(r[0], sumSplitX + 2, curY + 6.5);
      const resBoxX = sumSplitX + (fw * 0.45);
      vLine(resBoxX, curY, curY + h, GRID_BORDER, 0.3); // Made divider darker
      text("Rs.", resBoxX + 2, curY + 6.5);
      text(r[1], outerX + outerW - 2, curY + 6.5, { align: "right" });
      if (i < 2) hLine(sumSplitX, outerX + outerW, curY + h, GRID_LINE, 0.2);
      curY += h;
    });
    vLine(sumSplitX, curY - 30, curY, GRID_BORDER, 0.4);
    hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  }

  // 6. BOTTOM
  const emptyH = 55;
  vLine(outerX, curY, curY + emptyH, GRID_BORDER, 0.4);
  vLine(outerX + outerW, curY, curY + emptyH, GRID_BORDER, 0.4);
  curY += emptyH;
  setFont("bold", 12.5);
  text("Authorized Stamp & Signature", outerX + 8, curY - 10);
  
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.6);
  doc.rect(outerX, marginY, outerW, curY - marginY);

  const fileName = `${type}_${data.invoiceNo || "Invoice"}.pdf`;
  if (data.isPreview) {
    const pdfBlob = doc.output('blob');
    window.open(URL.createObjectURL(pdfBlob), '_blank');
  } else {
    doc.save(fileName);
  }
}
