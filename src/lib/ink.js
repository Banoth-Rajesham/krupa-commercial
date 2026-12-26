// The ink of a cleaned picture: which pixels are dark, and the separate marks they form.
export function inkOf(canvas, darkness = 160) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
  const dark = new Uint8Array(width * height);
  for (let i = 0; i < dark.length; i++) dark[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11 < darkness ? 1 : 0;
  return { dark, width, height };
}

export function marksOf({ dark, width, height }) {
  const owner = new Int32Array(dark.length);
  const stack = new Int32Array(dark.length);
  const marks = [];
  for (let start = 0; start < dark.length; start++) {
    if (!dark[start] || owner[start]) continue;
    const id = marks.length + 1;
    const mark = { id, x0: width, y0: height, x1: 0, y1: 0, area: 0 };
    let top = 0;
    stack[top++] = start;
    owner[start] = id;
    while (top) {
      const at = stack[--top];
      const x = at % width;
      const y = (at - x) / width;
      mark.area++;
      if (x < mark.x0) mark.x0 = x;
      if (x > mark.x1) mark.x1 = x;
      if (y < mark.y0) mark.y0 = y;
      if (y > mark.y1) mark.y1 = y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
        const next = ny * width + nx;
        if (dark[next] && !owner[next]) { owner[next] = id; stack[top++] = next; }
      }
    }
    mark.w = mark.x1 - mark.x0 + 1;
    mark.h = mark.y1 - mark.y0 + 1;
    marks.push(mark);
  }
  return { marks, owner };
}
