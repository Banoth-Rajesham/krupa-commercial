import { cleanPicture } from './picture';
import { inkOf, marksOf } from './ink';
import { SHEET, readCheckList } from './checkList';
import { loadDigits, readDigit } from './digits';

const middle = (sorted, share = 0.5) => sorted[Math.floor((sorted.length - 1) * share)];

// The edge of the paper can look like a 1. It has paper on one side and the table, much darker or lighter, on the other.
async function edgeFinder(source, { width, height }) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.ceil(width / 4), Math.ceil(height / 4)];
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source instanceof HTMLCanvasElement ? source : await createImageBitmap(source), 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const light = (x, y) => {
    const [i, j] = [Math.floor(x / 4), Math.floor(y / 4)];
    return i < 0 || j < 0 || i >= canvas.width || j >= canvas.height ? 0 : data[(j * canvas.width + i) * 4 + 1];
  };
  const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const differs = (a, b) => Math.min(a, b) < Math.max(a, b) * 0.62;
  return (m, away) => {
    const side = place => Math.max(...steps.map(t => light(...place(t))));
    return differs(side(t => [m.x0 - away, m.y0 + t * m.h]), side(t => [m.x1 + away, m.y0 + t * m.h]))
      || differs(side(t => [m.x0 + t * m.w, m.y0 - away]), side(t => [m.x0 + t * m.w, m.y1 + away]));
  };
}

// Reads the numbers written by pen on a page. known holds the numbers of the Excel.
function readNumbers(layers, ink, { marks, owner }, known, onEdge) {
  const shaped = m => m.h > 13 && m.h < ink.height * 0.45 && m.w < ink.width * 0.5 && m.w > m.h * 0.08 && m.w < m.h * 6;
  const large = marks.filter(m => shaped(m) && m.area > 24 && !onEdge(m, 9));
  if (large.length > 350) throw new Error('This photo has too much printed text. Print the check list from here and tick it, or write only the numbers on a plain paper.');
  if (!large.length) return [];
  const tall = middle(large.map(m => m.h).sort((a, b) => a - b), 0.65);

  // A pen can skip, so pieces standing right above each other are joined into one digit.
  const pieces = marks.filter(m => m.area > 6 && m.h < tall * 2.6 && m.w < tall * 2.6).map(m => ({ ...m, ids: new Set([m.id]) })).sort((a, b) => b.area - a.area);
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const [a, b] = [pieces[i], pieces[j]];
    const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 1;
    const apart = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
    const both = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) };
    if (over < Math.min(a.w, b.w) * 0.4 || apart > tall * 0.2 || both.y1 - both.y0 > tall * 1.35 || both.x1 - both.x0 > tall * 1.2) continue;
    b.ids.forEach(id => a.ids.add(id));
    Object.assign(a, both, { w: both.x1 - both.x0 + 1, h: both.y1 - both.y0 + 1, area: a.area + b.area });
    pieces.splice(j, 1);
    j = i; // the joined digit is larger now, so all the others are compared with it again
  }
  let digits = pieces.filter(m => shaped(m) && m.h > tall * 0.45 && !onEdge(m, 9));
  // A circle drawn around a number is not a digit.
  digits = digits.filter(m => !digits.some(d => d !== m && d.x0 > m.x0 && d.x1 < m.x1 && d.y0 > m.y0 && d.y1 < m.y1 && d.h > m.h * 0.3 && m.area < m.w * m.h * 0.35));
  const small = pieces.filter(m => m.area > tall * 0.3 && !digits.includes(m));
  const loose = [];
  for (const m of small) {
    const host = digits.find(d => {
      const overlap = Math.min(d.x1, m.x1) - Math.max(d.x0, m.x0);
      return overlap > m.w * 0.3 && m.y1 > d.y0 - tall * 0.22 && m.y0 < d.y1 + tall * 0.05 && m.h < tall * 0.6 && m.w < tall && m.y0 < (d.y0 + d.y1) / 2;
    }) || digits.find(d => m.w > tall * 0.2 && m.x0 - d.x1 < tall * 0.12 && m.x0 > d.x0 && m.y1 < d.y0 + d.h * 0.35 && m.y1 > d.y0 - tall * 0.15);
    if (!host) { if (m.h < tall * 0.8 && m.w < tall * 2) loose.push(m); continue; }
    m.ids.forEach(id => host.ids.add(id));
    host.x0 = Math.min(host.x0, m.x0); host.x1 = Math.max(host.x1, m.x1);
    host.y0 = Math.min(host.y0, m.y0); host.y1 = Math.max(host.y1, m.y1);
  }

  // Handwriting goes up and down, so a digit joins the line whose last digit is nearest in height.
  const lines = [];
  digits.sort((a, b) => a.x0 - b.x0);
  for (const d of digits) {
    d.cy = (d.y0 + d.y1) / 2;
    const line = lines.filter(l => Math.abs(l.at(-1).cy - d.cy) < tall * 0.6).sort((a, b) => Math.abs(a.at(-1).cy - d.cy) - Math.abs(b.at(-1).cy - d.cy))[0];
    if (line) line.push(d); else lines.push([d]);
  }
  lines.sort((a, b) => a[0].cy - b[0].cy);

  const read = d => {
    const mark = (x, y) => (d.ids.has(owner[y * ink.width + x]) ? 1 : 0);
    const whole = readDigit(layers, mark, d);
    const [w, h] = [d.x1 - d.x0 + 1, d.y1 - d.y0 + 1];
    if (w < h * 0.95 || (whole.sure > 0.85 && w < h * 1.25)) return [whole];
    // Two digits that touch are cut where the ink is thinnest.
    let cut = { ink: Infinity };
    for (let x = Math.round(d.x0 + w * 0.3); x <= d.x0 + w * 0.7; x++) {
      let ink2 = 0;
      for (let y = d.y0; y <= d.y1; y++) ink2 += mark(x, y);
      if (ink2 < cut.ink) cut = { ink: ink2, x };
    }
    const half = (from, to) => {
      const box = { x0: to, x1: from, y0: d.y1, y1: d.y0 };
      for (let y = d.y0; y <= d.y1; y++) for (let x = from; x <= to; x++) if (mark(x, y)) {
        box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
      }
      return readDigit(layers, mark, box);
    };
    const pair = [half(d.x0, cut.x), half(cut.x + 1, d.x1)];
    return cut.ink < h * 0.35 && Math.min(pair[0].sure, pair[1].sure) > whole.sure + 0.1 ? pair.map(p => ({ ...p, sure: Math.min(p.sure, 0.8) })) : [whole];
  };

  const numbers = [];
  for (const line of lines) {
    let group = null;
    const groups = [];
    line.forEach((d, i) => {
      const before = line[i - 1];
      const between = before ? loose.filter(m => {
        const [cx, cy] = [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2];
        return cx > before.x1 - tall * 0.2 && cx < d.x0 + tall * 0.2 && cy > (before.cy + d.cy) / 2 - tall * 0.25 && cy < (before.cy + d.cy) / 2 + tall * 1.1 && (cy > (before.cy + d.cy) / 2 + tall * 0.2 || m.w > tall * 0.25);
      }) : [];
      const dash = between.some(m => m.w > tall * 0.25 && m.h < m.w * 0.6 && Math.abs((m.y0 + m.y1) / 2 - (before.cy + d.cy) / 2) < tall * 0.3);
      const gap = before ? d.x0 - before.x1 : Infinity;
      if (group && !between.length && gap < tall * 0.55) group.parts.push({ gap, read: read(d) });
      else groups.push(group = { dash, parts: [{ gap: Infinity, read: read(d) }] });
    });
    for (const { dash, parts } of groups) {
      const value = list => Number(list.flatMap(p => p.read.map(r => r.digit)).join(''));
      const sure = list => list.every(p => p.read.every(r => r.sure > 0.82));
      // "5 8" written close together reads as 58. If the Excel has no 58, it is cut at the widest space.
      let pieces = [parts];
      if (!known.has(value(parts)) && parts.length > 1) {
        const at = parts.slice(1).reduce((best, p, i) => (p.gap > parts[best].gap ? i + 1 : best), 1);
        const cut = [parts.slice(0, at), parts.slice(at)];
        if (cut.every(p => known.has(value(p)))) pieces = cut;
      }
      pieces.forEach((piece, i) => {
        const number = { value: value(piece), sure: sure(piece) && pieces.length === 1 };
        const last = numbers.at(-1);
        if (dash && i === 0 && last && number.value > last.value && number.value - last.value < 500) {
          for (let n = last.value + 1; n < number.value; n++) if (known.has(n)) numbers.push({ value: n, sure: number.sure && last.sure });
        }
        numbers.push(number);
      });
    }
  }
  return numbers;
}

// Reads a photo of a ticked check list, or of numbers written by pen.
// Returns the numbers found, the ones to look at again, and the page when it is a check list.
export async function readPenPhoto(source, parts) {
  const known = new Set(parts.map(p => p.no));
  let picture;
  try {
    picture = await cleanPicture(source, { longest: 2200, enlarge: 2, keepLines: true });
  } catch (error) {
    console.error('Opening the photo failed:', error);
    throw new Error('This photo could not be opened. Use a JPG or PNG photo.');
  }
  const whole = inkOf(picture);
  const list = readCheckList(whole, marksOf(whole).marks);
  if (list) {
    if (list.total !== parts.length % 64) throw new Error('This check list was printed from another Excel. Upload the same Excel, or print a new check list.');
    const page = parts.slice(list.page * SHEET.rows, (list.page + 1) * SHEET.rows);
    const rows = page.map((part, i) => ({ value: part.no, ...list.rows[i] }));
    return {
      page: list.page + 1, pages: Math.ceil(parts.length / SHEET.rows),
      numbers: rows.filter(r => r.ticked).map(r => r.value),
      unsure: rows.filter(r => !r.sure || !r.box).map(r => r.value),
    };
  }
  const layers = await loadDigits();
  // The printed lines of a notebook are fainter than pen, so a stricter limit leaves them out.
  const ink = inkOf(picture, 130);
  const numbers = readNumbers(layers, ink, marksOf(ink), known, await edgeFinder(source, picture));
  return {
    numbers: [...new Set(numbers.filter(n => known.has(n.value)).map(n => n.value))],
    unsure: [...new Set(numbers.filter(n => !n.sure && known.has(n.value)).map(n => n.value))],
    unknown: [...new Set(numbers.filter(n => !known.has(n.value)).map(n => n.value))],
  };
}
