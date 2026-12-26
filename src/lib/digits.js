import modelUrl from '../assets/digits.bin?url';

// Reads one handwritten digit. The small network was trained on 60,000 handwritten digits (MNIST) and runs in the
// browser, so photos never leave this website.
const SHAPES = [[12, 1 * 25], [24, 12 * 25], [64, 384], [10, 64]];

let loading;
export function loadDigits() {
  loading ??= fetch(modelUrl).then(async response => {
    if (!response.ok) throw new Error('The number reader could not be loaded. Check your connection and try again.');
    const buffer = await response.arrayBuffer();
    let at = 0;
    return SHAPES.map(([count, inputs]) => {
      const [scale] = new Float32Array(buffer, at, 1);
      const bias = new Float32Array(buffer, at + 4, count);
      const weights = Float32Array.from(new Int8Array(buffer, at + 4 + count * 4, count * inputs), w => w * scale);
      at += 4 + count * 4 + Math.ceil(count * inputs / 4) * 4;
      return { count, inputs, weights, bias };
    });
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

// 5 x 5 filters, then the strongest value of every 2 x 2 block
function filter({ count, weights, bias }, input, channels, size) {
  const out = size - 4;
  const half = out / 2;
  const result = new Float32Array(count * half * half);
  for (let f = 0; f < count; f++) for (let y = 0; y < out; y++) for (let x = 0; x < out; x++) {
    let sum = bias[f];
    for (let c = 0, w = f * channels * 25; c < channels; c++) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++, w++) {
      sum += weights[w] * input[(c * size + y + j) * size + x + i];
    }
    const to = (f * half + (y >> 1)) * half + (x >> 1);
    if (sum > result[to]) result[to] = sum;
  }
  return result;
}

const connect = ({ count, inputs, weights, bias }, input) => Float32Array.from({ length: count }, (_, n) => {
  let sum = bias[n];
  for (let i = 0; i < inputs; i++) sum += weights[n * inputs + i] * input[i];
  return sum;
});

export function scoreDigit(layers, picture) {
  const hidden = connect(layers[2], filter(layers[1], filter(layers[0], picture, 1, 28), 12, 12)).map(v => Math.max(0, v));
  return connect(layers[3], hidden);
}

// ink(x, y) is 1 where there is ink. The box is made 20 pixels big and put in the middle of 28 x 28, as in training.
export function readDigit(layers, ink, { x0, y0, x1, y1 }) {
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
  const scale = 20 / Math.max(w, h);
  const [cols, rows] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  const [left, top] = [(28 - cols) >> 1, (28 - rows) >> 1];
  const picture = new Float32Array(784);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [fromX, toX] = [x0 + c * w / cols, x0 + (c + 1) * w / cols];
    const [fromY, toY] = [y0 + r * h / rows, y0 + (r + 1) * h / rows];
    let [sum, area] = [0, 0];
    for (let y = Math.floor(fromY); y < toY; y++) for (let x = Math.floor(fromX); x < toX; x++) {
      const part = (Math.min(x + 1, toX) - Math.max(x, fromX)) * (Math.min(y + 1, toY) - Math.max(y, fromY));
      sum += part * ink(x, y);
      area += part;
    }
    picture[(top + r) * 28 + left + c] = sum / area;
  }
  const powers = [...scoreDigit(layers, picture)].map(Math.exp);
  const total = powers.reduce((a, b) => a + b, 0);
  const best = powers.indexOf(Math.max(...powers));
  return { digit: best, sure: powers[best] / total };
}
