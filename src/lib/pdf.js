import * as pdfjs from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

let worker;
function openPdf(data) {
  if (!worker) {
    worker = new PdfWorker();
    pdfjs.GlobalWorkerOptions.workerPort = worker;
  }
  return pdfjs.getDocument({ data }).promise;
}

export async function renderPdf(blob, container, isCancelled) {
  const pdf = await openPdf(await blob.arrayBuffer());
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const canvas = document.createElement('canvas');
    const viewport = page.getViewport({ scale: 2 });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Page ${n} of ${pdf.numPages}`);
    await page.render({ canvas, viewport }).promise;
    pages.push(canvas);
  }
  if (!isCancelled()) container.replaceChildren(...pages);
}

export async function pdfText(file) {
  const pdf = await openPdf(await file.arrayBuffer());
  let text = '';
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    text += content.items.map(item => item.str).join(' ') + '\n';
  }
  return text;
}
