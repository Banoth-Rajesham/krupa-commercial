import * as pdfjs from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

let worker;
function openPdf(data) {
  if (!worker) {
    worker = new pdfjs.PDFWorker({ port: new PdfWorker() });
  }
  return pdfjs.getDocument({ data, worker }).promise;
}

export async function renderPdf(blob, container, isCancelled, limit = Infinity, scale = 2) {
  const pdf = await openPdf(await blob.arrayBuffer());
  const pages = [];
  for (let n = 1; n <= Math.min(pdf.numPages, limit) && !isCancelled(); n++) {
    const page = await pdf.getPage(n);
    const canvas = document.createElement('canvas');
    const viewport = page.getViewport({ scale });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Page ${n} of ${pdf.numPages}`);
    await page.render({ canvas, viewport }).promise;
    pages.push(canvas);
  }
  await pdf.loadingTask.destroy();
  if (!isCancelled()) container.replaceChildren(...pages);
}

// Returns the text as printed, and each piece of text with its position (y counts down from the first page).
export async function readPdf(file) {
  const pdf = await openPdf(await file.arrayBuffer());
  let text = '';
  const words = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    text += items.map(item => item.str).join(' ') + '\n';
    for (const item of items) {
      if (item.str.trim()) words.push({ text: item.str, x: item.transform[4], y: n * 10000 - item.transform[5], w: item.width, h: item.height || 10 });
    }
  }
  await pdf.loadingTask.destroy();
  return { text, words };
}

// Pictures of the first pages, for reading scanned PDFs.
export async function pdfPictures(file, limit = 3, scale = 2) {
  const holder = document.createElement('div');
  await renderPdf(file, holder, () => false, limit, scale);
  return [...holder.children];
}
