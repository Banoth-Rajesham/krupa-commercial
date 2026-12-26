import { jsPDF } from "jspdf";
import { BUSINESS } from "../../business";
import { addFonts } from "../fonts";
import { PAGE_BOTTOM, numberPages, toRows } from "../pages";
import { splitTax, isInterState } from "../../lib/gst";

const inr = n => Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dotted = date => String(date || '').replace(/-/g, '.');

function amountToWordsINR(num) {
  const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const convert = (n) => {
    if (n === 0) return 'Zero ';
    let str = '';
    const n2w = (n) => {
      if (n < 20) return a[n];
      if (n < 100) return b[Math.floor(n / 10)] + ' ' + a[n % 10];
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
  const words = n => convert(n).trim().toUpperCase();
  return `${words(whole)} RUPEES${fraction > 0 ? ` AND ${words(fraction)} PAISA` : ''} ONLY.`;
}

// Measured from the signed original (KE-BSL-076), in millimetres. Heights are counted from the top border.
const X = { left: 10, no: 18.7, mid: 83.6, unit: 107.4, tax: 129.9, value: 150.9, right: 199.8 };
const DETAIL_ROWS = [3.9, 4.8, 3.9, 3.9, 4, 3.9, 4, 3.9];
const ORIGINAL_TOP = 43.4;
const COMPACT_TOP = 10; // used when the items need more room than one page has
const LINE = 4;
const FOOTER_HEIGHT = 63.7; // totals and the signature space stay together
const SINGLE_ROW = 52.3;

export async function generateWorkOrder(data) {
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  await addFonts(doc);
  const inter = isInterState(data.supply, data.fromGstn, data.customerGstn);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.2);

  const write = (text, x, y, { font = "Caladea", style = "normal", size = font === "Caladea" ? 9.2 : 8.8, align = "left" } = {}) => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    doc.text(text, x, y, { align });
  };
  const hLine = (x1, x2, y) => doc.line(x1, y, x2, y);
  const vLine = (x, y1, y2) => doc.line(x, y1, x, y2);
  const centre = (a, b) => (a + b) / 2;
  const calibri = { font: "Carlito", align: "center" };
  const calibriBold = { ...calibri, style: "bold" };
  const cambria = { align: "center" };
  const cambriaBold = { ...cambria, style: "bold" };

  // Left side of the details: name and address, one line in each row
  doc.setFont("Caladea", "normal");
  doc.setFontSize(9.2);
  const wrap = text => doc.splitTextToSize(String(text || ""), X.mid - X.no - 1.6).filter(line => line.trim());
  const leftRows = ["To,", ...wrap(data.customerName), ...wrap(data.customerAddress)];
  const gstinRow = data.customerGstn ? Math.max(leftRows.length, 6) : -1;
  const rightRows = [
    ["Work Order No", data.workOrderNo], ["WO Date", dotted(data.woDate)],
    ["Supplier Name", BUSINESS.displayName], ["Supplier code", BUSINESS.supplierCode],
    ["Invoice No", data.invoiceNo], ["Invoice Date", dotted(data.date)],
    ["Vendor GSTIN:", data.fromGstn, "bold"], ["PAN No.", String(data.fromGstn || "").slice(2, 12), "bold"],
  ];
  const detailHeights = Array.from({ length: Math.max(8, leftRows.length, gstinRow + 2) }, (_, i) => DETAIL_ROWS[i] ?? 3.9);
  const headHeight = 49.2 + detailHeights.reduce((a, b) => a + b, 0) + 3.9 + 8.4;

  const single = data.items.length === 1;
  doc.setFont("Carlito", "normal");
  doc.setFontSize(8.8);
  const rows = toRows(doc, data.items, X.mid - X.no - 2, Math.floor((PAGE_BOTTOM - COMPACT_TOP - headHeight - 6) / LINE));
  const rowHeight = ({ lines }) => Math.max(single && rows.length === 1 ? SINGLE_ROW : 14, lines.length * LINE + 6);
  const onOnePage = ORIGINAL_TOP + headHeight + rows.reduce((sum, row) => sum + rowHeight(row), 0) + FOOTER_HEIGHT <= PAGE_BOTTOM;
  const top = onOnePage ? ORIGINAL_TOP : COMPACT_TOP;

  let y = top;
  let tableTop = top;

  // Every page starts with the same letterhead, details and table headings.
  const startPage = () => {
    doc.setTextColor(68, 84, 106);
    write(BUSINESS.name, 109.4, top + 17.4, { font: "times", size: 26.6, align: "center" });
    doc.setTextColor(0, 0, 0);
    const letter = { font: "times", align: "center" };
    write(`Address: ${BUSINESS.addressLines[0]}`, 109.2, top + 23.2, letter);
    write(BUSINESS.addressLines[1], 109.2, top + 27.2, letter);
    write(`PH NO: ${String(data.fromPhone || "").split(",")[0].trim()}`, 109.2, top + 31.2, letter);

    doc.setFillColor(244, 176, 132);
    doc.rect(X.left, top + 40.15, X.right - X.left, 5.3, "FD");
    write("TAX INVOICE", 105, top + 44.3, { size: 11.9, align: "center" });

    // Details
    y = top + 49.2;
    const gridTop = y;
    hLine(X.left, X.right, y);
    detailHeights.forEach((height, i) => {
      y += height;
      const base = y - 0.85;
      if (i < leftRows.length) write(leftRows[i], X.no + 0.7, base);
      if (i === gstinRow) {
        write("GSTIN No: ", X.no + 0.7, base);
        write(data.customerGstn, X.no + 0.7 + doc.getTextWidth("GSTIN No: "), base, { style: "bold" });
      }
      if (rightRows[i]) {
        const [label, value, style] = rightRows[i];
        write(label, X.unit + 0.6, base);
        write(String(value || ""), X.value + 0.6, base, { style });
      }
      const fromEnd = detailHeights.length - 1 - i;
      if (fromEnd === 0) hLine(X.left, X.right, y);
      else if (fromEnd <= 2) hLine(X.no, X.right, y);
      else { hLine(X.no, X.mid, y); hLine(X.unit, X.right, y); }
    });
    [X.no, X.mid, X.unit, X.value].forEach(x => vLine(x, gridTop, y));

    // Table headings
    y += 3.9;
    tableTop = y;
    hLine(X.left, X.right, y);
    write("Sl NO", centre(X.left, X.no), y + 5.3, calibriBold);
    write("Description/HSN/SAC Code", centre(X.no, X.mid), y + 7.3, cambriaBold);
    write("Quantity / UOM", centre(X.mid, X.unit), y + 5.3, calibriBold);
    write("Unit Rate", centre(X.unit, X.tax), y + 3.4, cambriaBold);
    write("(INR)", centre(X.unit, X.tax), y + 7.3, cambriaBold);
    write("Tax Amt", centre(X.tax, X.value), y + 3.4, cambriaBold);
    write("(INR)", centre(X.tax, X.value), y + 7.3, cambriaBold);
    write("Tax Rate%", centre(X.value, X.right), y + 3.3, calibriBold);
    write("Tax Code", centre(X.value, X.right), y + 7.3, calibriBold);
    y += 8.4;
    hLine(X.left, X.right, y);
  };

  const closeTable = () => [X.no, X.mid, X.unit, X.tax, X.value].forEach(x => vLine(x, tableTop, y));
  const drawBorder = () => doc.rect(X.left, top, X.right - X.left, y - top);
  const nextPage = () => {
    closeTable();
    drawBorder();
    doc.addPage();
    startPage();
  };

  startPage();
  const firstRowY = y;
  let sumBase = 0;
  let sumTax = 0;

  rows.forEach((row, i) => {
    const { item, lines, serial } = row;
    const height = rowHeight(row);
    // The last row moves together with the totals, so totals are not left alone on a page.
    if (y > firstRowY && y + height + (i === rows.length - 1 ? FOOTER_HEIGHT : 0) > PAGE_BOTTOM) nextPage();
    const base = y + height / 2 + 1.05;
    const spread = (count, n) => base + (n - (count - 1) / 2) * LINE;

    // The number is written first: "Fill from a PDF" reads the text in this order.
    if (serial) write(String(item.lineNo || serial), centre(X.left, X.no), base, calibriBold);
    lines.forEach((line, n) => write(line, X.no + 0.7, spread(lines.length, n), { font: "Carlito" }));
    if (serial) {
      const line = splitTax(Number(item.qty) * Number(item.unitCost), item.gstRate, inter);
      sumBase += line.taxable;
      sumTax += line.gst;
      write(`${Number(item.qty).toFixed(3)} ${item.uom || "AU"}`, centre(X.mid, X.unit), base, calibri);
      write(inr(item.unitCost), centre(X.unit, X.tax), base, calibri);
      write(inr(line.gst), centre(X.tax, X.value), base, cambria);
      const rate = Number(item.gstRate) || 0;
      const details = inter
        ? [`IGST : ${rate.toFixed(2)}    Tax Amt : ${inr(line.igst)}`]
        : [`SGST : ${(rate / 2).toFixed(2)}    Tax Amt : ${inr(line.sgst)}`, `CGST : ${(rate / 2).toFixed(2)}    Tax Amt : ${inr(line.cgst)}`];
      if (item.taxCode) details.push(item.taxCode);
      details.forEach((text, n) => write(text, centre(X.value, X.right), spread(details.length, n), calibri));
    }
    y += height;
    hLine(X.left, X.right, y);
  });
  if (y + FOOTER_HEIGHT > PAGE_BOTTOM) nextPage();
  closeTable();

  // Total in words: bold label, then the words, centred over as many lines as needed
  const totalsTop = y;
  const label = "Total Amount in Words:";
  const width = text => { doc.setFontSize(8.8); return doc.getTextWidth(text); };
  doc.setFont("Carlito", "bold");
  const labelWidth = width(label) + 1.4;
  doc.setFont("Carlito", "normal");
  const lines = [""];
  for (const word of amountToWordsINR(Math.round((sumBase + sumTax) * 100) / 100).split(" ")) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (width(next) + (lines.length === 1 ? labelWidth : 0) > X.tax - X.left - 1.6) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.forEach((text, n) => {
    doc.setFont("Carlito", "normal");
    const lead = n === 0 ? labelWidth : 0;
    const start = centre(X.left, X.tax) - (width(text) + lead) / 2;
    if (n === 0) write(label, start, totalsTop + 7.4, { font: "Carlito", style: "bold" });
    write(text, start + lead, totalsTop + 7.4 + n * LINE, { font: "Carlito" });
  });

  const totalRow = (labels, amount, height, labelBase, amountBase) => {
    labels.forEach((text, n) => write(text, centre(X.tax, X.value), y + labelBase + n * 3.9, cambria));
    write("₹", X.value + 1.8, y + amountBase, { font: "Carlito", style: "bold", size: 11.3 });
    write(inr(amount), X.right - 0.9, y + amountBase, { style: "bold", size: 11.3, align: "right" });
    y += height;
  };
  totalRow(["Net Amt(INR)"], sumBase, 8.7, 3.5, 5.6);
  hLine(X.tax, X.right, y);
  totalRow(["Taxes (INR)"], sumTax, 6.8, 4.5, 4.7);
  hLine(X.tax, X.right, y);
  totalRow(["Total", "Value(INR)"], sumBase + sumTax, 9.4, 3.8, 6);
  hLine(X.left, X.right, y);
  vLine(X.tax, totalsTop, y);
  vLine(X.value, totalsTop, y);

  // Empty space for the digital signature
  y += 38.8;
  write("Authorized Stamp & Signature", X.no + 0.9, y - 1, { size: 11.9 });

  drawBorder();
  numberPages(doc);
  return doc;
}
