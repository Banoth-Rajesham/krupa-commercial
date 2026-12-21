import { jsPDF } from "jspdf";

export async function generateGSTInvoice(data) {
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

  const loadImage = (url) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  const stampSigUrl = data.noStamp ? null : await loadImage('/stamp_sig.png');

  let curY = marginY;

  // Header Title
  curY += 8;
  setFont("bold", 26);
  doc.setTextColor(...BLUE);
  doc.text("KRUPA ENTERPRISES", outerX + outerW/2, curY, { align: "center" });

  setFont("normal", 9.5);
  doc.setTextColor(...BLACK);
  doc.text("Adress:3-3-5/56/5/4/1/A, SRI NAGAR COLONY, RAMANTHAPUR", outerX + outerW/2, curY + 6, { align: "center" });
  doc.text("HYDERABAD , 500013", outerX + outerW/2, curY + 10, { align: "center" });
  doc.text(`PH NO:${data.fromPhone || "7674902277, 9182874261"}`, outerX + outerW/2, curY + 14, { align: "center" });
  curY += 20;

  // TAX INVOICE Bar
  doc.setFillColor(248, 184, 139);
  doc.rect(outerX, curY, outerW, 8, 'F');
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  hLine(outerX, outerX + outerW, curY + 8, GRID_BORDER, 0.4);
  setFont("bold", 12);
  doc.text("TAX INVOICE", outerX + outerW/2, curY + 5.5, { align: "center" });
  curY += 8;

  // Information Grid
  const gridStartY = curY;
  const splitX = outerX + 95;
  const colW = 95;

  setFont("normal", 10.5);
  doc.text("From,", outerX + 3, curY + 5);
  setFont("bold", 11);
  doc.text("Krupa Enterprices (Bluestar limt )", outerX + 3, curY + 10.5);
  setFont("normal", 10.5);
  doc.text(`Phone: ${data.fromPhone || "7674902277, 9182874261."}`, outerX + 3, curY + 17);
  doc.setTextColor(128, 0, 128);
  doc.text(data.fromEmail || "Krupaenterprisess777@gmail.com", outerX + 3, curY + 23);
  doc.setTextColor(...BLACK);
  doc.text("GSTN NO: ", outerX + 3, curY + 29);
  doc.setTextColor(204, 0, 0);
  doc.text(data.fromGstn || "36MUHPS6665J1ZK", outerX + 22, curY + 29);
  doc.setTextColor(...BLACK);

  // Right Side List
  const details = [
    ["Invoice No.", data.invoiceNo],
    ["To.Customer :", data.customerName],
    ["Address:", data.customerAddress],
    ["Mobile No :", data.mobileNo],
    ["Date:", data.date],
    ["GSTN No.", data.customerGstn],
    ["Brand complaint number", data.brandComplaintNo],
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

  // Table
  const cols = {
    sl:    { x: outerX,       w: 12 },
    desc:  { x: outerX + 12,  w: 75 },
    qty:   { x: outerX + 87,  w: 15 },
    unit:  { x: outerX + 102, w: 25 },
    tax:   { x: outerX + 127, w: 28 },
    total: { x: outerX + 155, w: 35 },
  };

  const tableStartY = curY; // Start of the items table
  doc.setFillColor(245, 245, 245);
  doc.rect(outerX, curY, outerW, 10, 'F');
  setFont("bold", 10);
  doc.text("Sl no.",     cols.sl.x + cols.sl.w/2,   curY + 6.5, { align: "center" });
  doc.text("Description",cols.desc.x + cols.desc.w/2, curY + 6.5, { align: "center" });
  doc.text("QTY",        cols.qty.x + cols.qty.w/2,   curY + 6.5, { align: "center" });
  doc.text("Unit cost",  cols.unit.x + cols.unit.w/2, curY + 6.5, { align: "center" });
  doc.text("CGST/SGST",  cols.tax.x + cols.tax.w/2,   curY + 6.5, { align: "center" });
  doc.text("Total Amt",  cols.total.x + cols.total.w/2, curY + 6.5, { align: "center" });
  hLine(outerX, outerX + outerW, curY + 10, GRID_BORDER, 0.4);
  curY += 10;

  let totalBase = 0;
  let totalTax = 0;

  data.items.forEach((item, i) => {
    const lines = doc.splitTextToSize(String(item.description), cols.desc.w - 4);
    const h = Math.max(12, lines.length * 6 + 4);
    const base = Number(item.qty) * Number(item.unitCost);
    const tax = base * (Number(item.gstRate) / 100);
    totalBase += base;
    totalTax += tax;

    setFont("bold", 10.5);
    doc.text(String(item.siNo || (i+1)), cols.sl.x + cols.sl.w/2, curY + 7, { align: "center" });
    setFont("normal", 10);
    doc.text(lines, cols.desc.x + 2, curY + 7);
    doc.text(String(item.qty), cols.qty.x + cols.qty.w/2, curY + 7, { align: "center" });
    doc.text(Number(item.unitCost).toLocaleString('en-IN'), cols.unit.x + cols.unit.w - 2, curY + 7, { align: "right" });
    setFont("normal", 8.5); // Smaller to fit amount text
    const halfTax = (tax / 2).toLocaleString('en-IN', {minimumFractionDigits: 2});
    doc.text(`SGST: ${halfTax}`, cols.tax.x + cols.tax.w/2, curY + 5, { align: "center" });
    doc.text(`CGST: ${halfTax}`, cols.tax.x + cols.tax.w/2, curY + 10, { align: "center" });
    setFont("normal", 10.5);
    doc.text((base + tax).toLocaleString('en-IN', {minimumFractionDigits: 2}), cols.total.x + cols.total.w - 2, curY + 7, { align: "right" });

    hLine(outerX, outerX + outerW, curY + h, GRID_LINE, 0.2);
    curY += h;
  });

  // Vertical lines for table - Separating columns clearly
  Object.values(cols).forEach((c, idx) => { 
    if (idx > 0) vLine(c.x, tableStartY, curY, GRID_BORDER, 0.3); 
  });
  vLine(outerX, tableStartY, curY, GRID_BORDER, 0.4);
  vLine(outerX + outerW, tableStartY, curY, GRID_BORDER, 0.4);

  // Totals
  const totalVal = totalBase + totalTax;
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);
  setFont("bold", 12);
  doc.text("Total Amount (INR)", outerX + (cols.total.x - outerX) / 2, curY + 8, { align: "center" });
  vLine(cols.total.x, curY, curY + 12, GRID_BORDER, 0.4);
  doc.text(`Rs. ${totalVal.toLocaleString('en-IN', {minimumFractionDigits: 2})}`, outerX + outerW - 2, curY + 8, { align: "right" });
  curY += 12;
  hLine(outerX, outerX + outerW, curY, GRID_BORDER, 0.4);

  // Footer / Stamp Area
  curY += 5;
  setFont("bold", 10);
  doc.text("Notes:", outerX + 2, curY);
  setFont("normal", 9.5);
  doc.text("Goods Sold and Service done the amount not refundable.", outerX + 2, curY + 5);

  const bankY = curY + 15;
  setFont("bold", 11);
  doc.text("Bank Details:", outerX + 2, bankY);
  setFont("normal", 10.5);
  doc.text(`A/c Name: ${data.bankHolder || "Krupa Enterprises"}`, outerX + 2, bankY + 6);
  doc.text(`A/c No: ${data.acNo || "770305500037"}`, outerX + 2, bankY + 11);
  doc.text(`IFSC: ${data.ifsc || "ICIC0007703"}`, outerX + 2, bankY + 16);

  if (stampSigUrl) {
    const size = 50;
    // Moved up from bankY + 2 to bankY - 8
    doc.addImage(stampSigUrl, 'PNG', outerX + outerW - size - 5, bankY - 8, size, size);
  }

  setFont("bold", 11.5);
  // Moved up from bankY + 35 to bankY + 25
  doc.text("For KRUPA ENTERPRISES", outerX + outerW - 5, bankY + 25, { align: "right" });
  // Moved up from bankY + 50 to bankY + 40
  doc.text("Authorized Signature", outerX + outerW - 5, bankY + 40, { align: "right" });

  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.6);
  doc.rect(outerX, marginY, outerW, bankY + 45 - marginY);

  if (data.isPreview) {
    const pdfBlob = doc.output('blob');
    window.open(URL.createObjectURL(pdfBlob), '_blank');
  } else {
    doc.save(`${data.invoiceNo}.pdf`);
  }
}
