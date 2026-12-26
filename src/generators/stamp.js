export const STAMP = 38; // millimetres, the size of a real round stamp

// Loaded once and shrunk to print size, so the live preview can redraw quickly.
let stampImage;
export const loadStamp = (url) => {
  stampImage ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 700 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ink = canvas.getContext('2d');
      ink.imageSmoothingQuality = 'high';
      // Slightly tilted and not fully solid, like a stamp pressed by hand.
      ink.globalAlpha = 0.88;
      ink.translate(canvas.width / 2, canvas.height / 2);
      ink.rotate(-7 * Math.PI / 180);
      ink.drawImage(img, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    // Never print an invoice without its stamp unnoticed.
    img.onerror = () => { stampImage = undefined; reject(new Error('The stamp could not be loaded. Refresh the page, sign in and try again.')); };
    img.src = url;
  });
  return stampImage;
};
