// Evens out the light. In a photo of paper the page is grey and has shadows, so each part is compared with the paper
// colour around it. Anything much darker than the paper over a wide area (a table, a desk) becomes white.
function evenLight(data, width, height, darkest = 0.6) {
  const size = Math.max(8, Math.round(Math.max(width, height) / 120));
  const [cols, rows] = [Math.ceil(width / size), Math.ceil(height / size)];
  const grey = new Uint8Array(width * height);
  const counts = new Uint32Array(cols * rows * 256);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    grey[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
    counts[(Math.floor(y / size) * cols + Math.floor(x / size)) * 256 + grey[i]]++;
  }
  // The paper colour of a block is its bright end, leaving out the brightest few pixels.
  const bright = new Float32Array(cols * rows);
  for (let b = 0; b < bright.length; b++) {
    let total = 0;
    for (let v = 0; v < 256; v++) total += counts[b * 256 + v];
    let seen = 0;
    let v = 255;
    for (; v > 0; v--) { seen += counts[b * 256 + v]; if (seen > total * 0.15) break; }
    bright[b] = v;
  }
  const around = (list, by, join) => list.map((_, b) => {
    const [bx, by0] = [b % cols, Math.floor(b / cols)];
    const near = [];
    for (let y = Math.max(0, by0 - by); y <= Math.min(rows - 1, by0 + by); y++) for (let x = Math.max(0, bx - by); x <= Math.min(cols - 1, bx + by); x++) near.push(list[y * cols + x]);
    return join(near);
  });
  const paper = around(around(bright, 1, n => Math.max(...n)), 1, n => n.reduce((a, b) => a + b, 0) / n.length);
  const level = [...paper].sort((a, b) => b - a)[Math.floor(paper.length * 0.1)];
  for (let y = 0, i = 0; y < height; y++) {
    const gy = Math.min(rows - 1, Math.max(0, y / size - 0.5));
    const [y0, fy] = [Math.floor(gy), gy % 1];
    const y1 = Math.min(rows - 1, y0 + 1);
    for (let x = 0; x < width; x++, i++) {
      const gx = Math.min(cols - 1, Math.max(0, x / size - 0.5));
      const [x0, fx] = [Math.floor(gx), gx % 1];
      const x1 = Math.min(cols - 1, x0 + 1);
      const here = (paper[y0 * cols + x0] * (1 - fx) + paper[y0 * cols + x1] * fx) * (1 - fy) + (paper[y1 * cols + x0] * (1 - fx) + paper[y1 * cols + x1] * fx) * fy;
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = here < level * darkest ? 255 : Math.min(255, grey[i] / here * 255);
    }
  }
}

// Prepares a photo or scan for reading: the picture is enlarged (text in screenshots is tiny) and table lines are removed,
// because text inside boxes is otherwise often skipped.
export async function cleanPicture(source, { longest = 3600, enlarge = 3, keepLines = false } = {}) {
  const image = source instanceof HTMLCanvasElement ? source : await createImageBitmap(source);
  const scale = Math.min(enlarge, longest / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  const width = canvas.width = Math.round(image.width * scale);
  const height = canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);

  const picture = context.getImageData(0, 0, width, height);
  const { data } = picture;
  // With the lines kept, a corner of the page in deep shadow must stay readable, so only a very dark table is removed.
  evenLight(data, width, height, keepLines ? 0.15 : 0.6);
  if (keepLines) {
    context.putImageData(picture, 0, 0);
    return canvas;
  }
  const dark = new Uint8Array(width * height);
  for (let i = 0; i < dark.length; i++) dark[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11 < 150 ? 1 : 0;

  const erase = i => { if (i >= 0 && i < dark.length) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255; };
  // A dark run much longer than any letter is a line.
  const sweep = (lines, length, at, across, longest) => {
    for (let line = 0; line < lines; line++) {
      for (let n = 0, start = 0; n <= length; n++) {
        if (n < length && dark[at(line, n)]) continue;
        if (n - start > longest) {
          for (let k = start; k < n; k++) for (let side = -2; side <= 2; side++) erase(at(line, k) + side * across);
        }
        start = n + 1;
      }
    }
  };
  sweep(height, width, (y, x) => y * width + x, width, width / 20);
  sweep(width, height, (x, y) => y * width + x, 1, width / 25);
  context.putImageData(picture, 0, 0);
  return canvas;
}
