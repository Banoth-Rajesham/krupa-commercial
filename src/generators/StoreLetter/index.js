import { GState, jsPDF } from 'jspdf';
import { BUSINESS } from '../../business';
import { SHEET, pageCode, rowMiddle } from '../../lib/checkList';
import { pdfPictures } from '../../lib/pdf';
import { addFonts } from '../fonts';
import { loadStamp } from '../stamp';

// The free space on the letter pad, between its two lines, in millimetres
const PAD = { left: 18.2, right: 191.8, top: 56, bottom: 261 };
const SIGN_HEIGHT = 53; // leaves room for a real 38 mm stamp and a signature by hand

// The letter pad itself is the background, so the letter always looks like the letter pad file.
let padPicture;
const loadPad = () => {
  padPicture ??= (async () => {
    const response = await fetch('/letter-pad/Letter-pad.pdf');
    if (!response.ok) throw new Error('The letter pad could not be loaded. Check your connection and try again.');
    const [page] = await pdfPictures(await response.blob(), 1, 3);
    return page.toDataURL('image/jpeg', 0.92);
  })().catch(error => { padPicture = undefined; throw error; });
  return padPicture;
};

// Shares the width between the columns: every column gets room for its longest word, the rest goes to the longer texts.
function columnWidths(doc, heads, rows, width, size) {
  const measure = (text, style) => { doc.setFont('Carlito', style); doc.setFontSize(size); return doc.getTextWidth(text); };
  const sizes = heads.map((head, c) => {
    const texts = rows.map(row => row[c]);
    const word = (text, style) => Math.max(0, ...text.split(' ').map(w => measure(w, style)));
    const least = Math.max(word(head, 'bold'), ...texts.map(t => word(t, 'normal'))) + 2.6;
    const full = Math.max(measure(head, 'bold'), ...texts.map(t => measure(t, 'normal'))) + 2.6;
    return { least, full: Math.max(least, Math.min(full, 70)) };
  });
  const least = sizes.reduce((sum, s) => sum + s.least, 0);
  const full = sizes.reduce((sum, s) => sum + s.full, 0);
  if (full <= width) return { fits: true, widths: sizes.map(s => s.full * width / full) };
  if (least <= width) return { fits: true, widths: sizes.map(s => s.least + (s.full - s.least) * (width - least) / (full - least)) };
  return { fits: false, widths: sizes.map(s => s.least * width / least) };
}

export async function generateStoreLetter({ date, to, subject, message, columns, rows, stamp }) {
  const [pad, stampImage] = await Promise.all([loadPad(), stamp && BUSINESS.stampUrl ? loadStamp(BUSINESS.stampUrl) : null]);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  await addFonts(doc);
  const width = PAD.right - PAD.left;
  let y = PAD.top;
  const newPage = first => {
    if (!first) doc.addPage();
    doc.addImage(pad, 'JPEG', 0, 0, 210, 297, 'pad', 'FAST');
    doc.setDrawColor(70, 70, 70);
    doc.setLineWidth(0.2);
    doc.setTextColor(0, 0, 0);
    y = PAD.top;
  };
  const write = (text, x, at, { style = 'normal', size = 11, align = 'left' } = {}) => {
    doc.setFont('Carlito', style);
    doc.setFontSize(size);
    doc.text(text, x, at, { align });
  };
  const paragraph = (text, style = 'normal') => {
    doc.setFont('Carlito', style);
    doc.setFontSize(11);
    for (const line of doc.splitTextToSize(text, width)) {
      if (y + 5 > PAD.bottom) newPage();
      y += 5;
      if (line.trim()) write(line, PAD.left, y, { style });
    }
  };

  newPage(true);
  write(`Date: ${date}`, PAD.right, y + 5, { align: 'right' });
  if (to.trim()) { paragraph(`To,\n${to.trim()}`); y += 4; } else y += 9;
  if (subject.trim()) { paragraph(`Subject: ${subject.trim()}`, 'bold'); y += 4; }
  if (message.trim()) { paragraph(message.trim()); y += 4; }

  // The table. The letters become smaller only when there are many columns.
  const heads = ['Sl No', ...columns];
  const cells = rows.map(row => [String(row.no), ...row.cells]);
  let size = 9.5;
  let layout = columnWidths(doc, heads, cells, width, size);
  while (!layout.fits && size > 6) { size -= 0.5; layout = columnWidths(doc, heads, cells, width, size); }
  let { widths } = layout;
  let lineHeight = size * 0.42;
  const maxLines = Math.floor((PAD.bottom - PAD.top - 30) / lineHeight);
  const fold = (row, style) => {
    doc.setFont('Carlito', style);
    doc.setFontSize(size);
    return row.map((text, c) => doc.splitTextToSize(text, widths[c] - 2).slice(0, maxLines));
  };
  const heightOf = lines => Math.max(...lines.map(l => l.length)) * lineHeight + 2.8;
  const drawRow = (lines, style) => {
    const height = heightOf(lines);
    let x = PAD.left;
    // The letter pad's picture is made lighter behind the table, so the text stays easy to read.
    doc.setGState(new GState({ opacity: 0.65 }));
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, width, height, 'F');
    doc.setGState(new GState({ opacity: 1 }));
    lines.forEach((text, c) => {
      if (style === 'bold') { doc.setFillColor(222, 234, 246); doc.rect(x, y, widths[c], height, 'FD'); } else doc.rect(x, y, widths[c], height);
      const middle = c === 0 || style === 'bold';
      const start = y + (height - text.length * lineHeight) / 2 + lineHeight * 0.78;
      text.forEach((line, n) => write(line, middle ? x + widths[c] / 2 : x + 1, start + n * lineHeight, { style, size, align: middle ? 'center' : 'left' }));
      x += widths[c];
    });
    y += height;
  };
  let headLines = fold(heads, 'bold');
  let rowLines = cells.map(row => fold(row, 'normal'));
  // When the letter is only a little too long, slightly smaller letters keep it on one page.
  const normal = { size, widths, headLines, rowLines };
  const onePage = () => y + [headLines, ...rowLines].reduce((sum, lines) => sum + heightOf(lines), 0) + SIGN_HEIGHT <= PAD.bottom;
  const apply = next => { ({ size, widths, headLines, rowLines } = next); lineHeight = size * 0.42; };
  while (!onePage() && size > 8 && rowLines.length < 30) {
    size -= 0.5;
    ({ widths } = columnWidths(doc, heads, cells, width, size));
    lineHeight = size * 0.42;
    headLines = fold(heads, 'bold');
    rowLines = cells.map(row => fold(row, 'normal'));
  }
  if (!onePage()) apply(normal);
  if (y + heightOf(headLines) + heightOf(rowLines[0]) > PAD.bottom) newPage();
  drawRow(headLines, 'bold');
  rowLines.forEach((lines, i) => {
    // The last record stays together with the signature.
    const needed = heightOf(lines) + (i === rowLines.length - 1 ? SIGN_HEIGHT : 0);
    if (y + needed > PAD.bottom) { newPage(); drawRow(headLines, 'bold'); }
    drawRow(lines, 'normal');
  });

  write(`Total parts: ${rows.length}`, PAD.left, y + 7, { style: 'bold' });
  const middle = PAD.right - 27;
  write(`For ${BUSINESS.name}`, middle, y + 7, { style: 'bold', align: 'center' });
  if (stampImage) doc.addImage(stampImage, 'PNG', middle - 16, y + 11.5, 32, 32, 'stamp', 'FAST');
  write('Authorized Signature', middle, y + 50, { size: 10.5, align: 'center' });

  const pages = doc.getNumberOfPages();
  if (pages > 1) for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    write(`Page ${n} of ${pages}`, PAD.right, 53.8, { size: 9, align: 'right' });
  }
  return doc;
}

// A list to take to the parts shelf: tick the parts you have, take a photo and the website reads the ticks.
export async function generateCheckList({ columns, parts, fileName }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  await addFonts(doc);
  const pages = Math.ceil(parts.length / SHEET.rows);
  const [left, right] = [16, 194];
  const start = 42;
  const texts = parts.map(p => p.cells);
  // Long texts are cut here, because every record must stay on one line. Wider columns get more room.
  doc.setFont('Carlito', 'normal');
  doc.setFontSize(8.5);
  const wish = columns.map((name, c) => Math.min(48, Math.max(doc.getTextWidth(name), ...texts.map(t => doc.getTextWidth(t[c]))) + 3));
  const shown = [];
  let used = 0;
  for (let c = 0; c < columns.length && shown.length < 6; c++) {
    if (used + Math.min(wish[c], 22) > right - start) break;
    shown.push(c);
    used += wish[c];
  }
  const room = Math.min(1, (right - start) / used);
  const cut = (text, width) => {
    if (doc.getTextWidth(text) <= width) return text;
    let short = text;
    while (short && doc.getTextWidth(`${short}...`) > width) short = short.slice(0, -1);
    return `${short.trimEnd()}...`;
  };

  for (let page = 0; page < pages; page++) {
    if (page) doc.addPage();
    doc.setFillColor(0, 0, 0);
    doc.setTextColor(0, 0, 0);
    const square = (x, y, size) => doc.rect(x - size / 2, y - size / 2, size, size, 'F');
    SHEET.corners.forEach(([x, y]) => square(x, y, SHEET.corner));
    pageCode(page, parts.length).forEach((bit, i) => bit && square(SHEET.code.x + i * SHEET.code.step, SHEET.code.y, SHEET.code.size));
    doc.setFont('Carlito', 'bold');
    doc.setFontSize(13);
    doc.text('Parts check list', left, 22.5);
    doc.setFont('Carlito', 'normal');
    doc.setFontSize(10);
    doc.text('Tick the box of every part you have. Then take a photo of the full page, with all four black corners in it.', left, 28);
    doc.setFontSize(8.5);
    doc.text(`${cut(fileName, 110)}   Page ${page + 1} of ${pages}`, right, 22.5, { align: 'right' });

    doc.setFont('Carlito', 'bold');
    doc.text('Have', SHEET.box.x, SHEET.top - 2.2, { align: 'center' });
    doc.text('No', 34, SHEET.top - 2.2, { align: 'center' });
    let x = start;
    shown.forEach(c => { doc.text(cut(columns[c], wish[c] * room - 2), x, SHEET.top - 2.2); x += wish[c] * room; });
    parts.slice(page * SHEET.rows, (page + 1) * SHEET.rows).forEach((part, i) => {
      const y = rowMiddle(i);
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.1);
      doc.line(30, y + SHEET.row / 2, right, y + SHEET.row / 2);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.4);
      doc.rect(SHEET.box.x - SHEET.box.size / 2, y - SHEET.box.size / 2, SHEET.box.size, SHEET.box.size);
      doc.setFont('Carlito', 'bold');
      doc.setFontSize(10);
      doc.text(String(part.no), 34, y + 1.3, { align: 'center' });
      doc.setFont('Carlito', 'normal');
      doc.setFontSize(8.5);
      let at = start;
      shown.forEach(c => { doc.text(cut(part.cells[c], wish[c] * room - 2), at, y + 1.1); at += wish[c] * room; });
    });
  }
  return doc;
}
