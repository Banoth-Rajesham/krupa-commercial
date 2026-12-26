// Prepares a photo or scan for reading: the picture is enlarged (text in screenshots is tiny) and table lines are removed,
// because text inside boxes is otherwise often skipped.
export async function cleanPicture(source) {
  const image = source instanceof HTMLCanvasElement ? source : await createImageBitmap(source);
  const scale = Math.min(3, 3600 / Math.max(image.width, image.height));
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
