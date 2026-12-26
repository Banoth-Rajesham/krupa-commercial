// The printed check list, in millimetres on an A4 page. The PDF is drawn from these numbers and the photo is read with them.
export const SHEET = {
  corners: [[12, 12], [198, 12], [198, 285], [12, 285]], corner: 5,
  code: { x: 57, y: 12, step: 6.4, size: 3.2, count: 16 },
  box: { x: 23, size: 5.5 }, top: 42, row: 7.6, rows: 30,
};
export const rowMiddle = i => SHEET.top + (i + 0.5) * SHEET.row;

// The small squares at the top tell which page it is and how many records the Excel has.
export function pageCode(page, total) {
  const bits = [...((page % 128).toString(2).padStart(7, '0') + (total % 64).toString(2).padStart(6, '0'))].map(Number);
  return [1, ...bits, bits.reduce((a, b) => a + b, 0) % 2, 1];
}
const readCode = code => {
  const bits = code.slice(1, 14);
  if (!code[0] || !code[15] || bits.reduce((a, b) => a + b, 0) % 2 !== code[14]) return null;
  return { page: parseInt(bits.slice(0, 7).join(''), 2), total: parseInt(bits.slice(7).join(''), 2) };
};

// Finds how the page lies in the photo: the four corner squares give the place of every millimetre of the page.
function pageToPhoto(points) {
  const rows = [];
  SHEET.corners.forEach(([x, y], i) => {
    const [u, v] = points[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c++) {
    let best = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[best][c])) best = r;
    [rows[c], rows[best]] = [rows[best], rows[c]];
    if (Math.abs(rows[c][c]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) {
      const k = rows[r][c] / rows[c][c];
      for (let i = c; i < 9; i++) rows[r][i] -= k * rows[c][i];
    }
  }
  const m = rows.map((row, i) => row[8] / row[i]);
  return (x, y) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
}

// Returns null when the picture is not a check list.
export function readCheckList(ink, marks) {
  const at = ([x, y]) => { const [i, j] = [Math.round(x), Math.round(y)]; return i >= 0 && j >= 0 && i < ink.width && j < ink.height ? ink.dark[j * ink.width + i] : 0; };
  const squares = marks.filter(m => m.w > 8 && m.h > 8 && m.w / m.h > 0.55 && m.w / m.h < 1.8 && m.area > m.w * m.h * 0.6)
    .sort((a, b) => b.area - a.area).slice(0, 14).map(m => ({ area: m.area, point: [(m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2] }));
  const share = (place, x, y, size) => {
    let sum = 0;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) sum += at(place(x + (i / 6 - 0.5) * size, y + (j / 6 - 0.5) * size));
    return sum / 49;
  };

  let place = null;
  let code = null;
  const attempt = four => {
    const centre = [0, 1].map(k => four.reduce((s, q) => s + q.point[k], 0) / 4);
    const round = four.map(q => q.point).sort((a, b) => Math.atan2(a[1] - centre[1], a[0] - centre[0]) - Math.atan2(b[1] - centre[1], b[0] - centre[0]));
    const size = round.reduce((s, p, i) => { const q = round[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    if (size < ink.width * ink.height * 0.08) return false;
    for (let turn = 0; turn < 4; turn++) {
      const map = pageToPhoto([0, 1, 2, 3].map(i => round[(i + turn) % 4]));
      if (!map) continue;
      const { x, y, step, size: s, count } = SHEET.code;
      const cells = Array.from({ length: count }, (_, i) => share(map, x + i * step, y, s * 0.6));
      const gaps = Array.from({ length: count - 1 }, (_, i) => share(map, x + (i + 0.5) * step, y, 1.2));
      if (cells.some(v => v > 0.3 && v < 0.7) || gaps.some(v => v > 0.3)) continue;
      code = readCode(cells.map(v => (v > 0.5 ? 1 : 0)));
      if (code) { place = map; return true; }
    }
    return false;
  };
  search: for (let a = 0; a < squares.length; a++) for (let b = a + 1; b < squares.length; b++) for (let c = b + 1; c < squares.length; c++) for (let d = c + 1; d < squares.length; d++) {
    if (squares[a].area < squares[d].area * 3.5 && attempt([squares[a], squares[b], squares[c], squares[d]])) break search;
  }
  if (!place) return null;

  const { x, size } = SHEET.box;
  const rows = Array.from({ length: SHEET.rows }, (_, i) => {
    // Paper is never perfectly flat, so the printed box is looked for a little around its place.
    let best = { hit: -1 };
    for (let dy = -2.5; dy <= 2.5; dy += 0.25) for (let dx = -2.5; dx <= 2.5; dx += 0.25) {
      let hit = 0;
      for (let k = 0; k < 12; k++) {
        const t = ((k + 0.5) / 12 - 0.5) * size;
        const [cx, cy, h] = [x + dx, rowMiddle(i) + dy, size / 2];
        hit += at(place(cx + t, cy - h)) + at(place(cx + t, cy + h)) + at(place(cx - h, cy + t)) + at(place(cx + h, cy + t));
      }
      hit -= (Math.abs(dx) + Math.abs(dy)) * 0.5;
      if (hit > best.hit) best = { hit, dx, dy };
    }
    let filled = 0;
    const inside = size - 1.7;
    for (let i2 = 0; i2 < 24; i2++) for (let j = 0; j < 24; j++) filled += at(place(x + best.dx + (i2 / 23 - 0.5) * inside, rowMiddle(i) + best.dy + (j / 23 - 0.5) * inside));
    filled /= 576;
    return { box: best.hit > 24, ticked: filled > 0.045, sure: best.hit > 30 && (filled > 0.07 || filled < 0.02) };
  });
  return { ...code, rows };
}
