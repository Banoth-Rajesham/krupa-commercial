// A description too long for one page is split into parts that continue on the next page.
export function toRows(doc, items, width, maxLines) {
  return items.flatMap((item, i) => {
    const lines = doc.splitTextToSize(String(item.description || ''), width);
    const parts = [];
    for (let n = 0; n === 0 || n < lines.length; n += maxLines) parts.push(lines.slice(n, n + maxLines));
    return parts.map((part, n) => ({ item, lines: part, serial: n === 0 ? i + 1 : null }));
  });
}

// Printed only when a document has more than one page.
export function numberPages(doc) {
  const count = doc.getNumberOfPages();
  if (count < 2) return;
  for (let n = 1; n <= count; n++) {
    doc.setPage(n);
    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(0, 0, 0);
    if (n < count) doc.text('Continued on next page', 12, 291.5);
    doc.text(`Page ${n} of ${count}`, 198, 291.5, { align: 'right' });
  }
}

export const PAGE_BOTTOM = 287;
