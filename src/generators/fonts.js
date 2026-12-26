import carlito from '../assets/fonts/Carlito-Regular.ttf?url';
import carlitoBold from '../assets/fonts/Carlito-Bold.ttf?url';
import caladea from '../assets/fonts/Caladea-Regular.ttf?url';
import caladeaBold from '../assets/fonts/Caladea-Bold.ttf?url';

// Free fonts with the same letter widths as Calibri and Cambria, which the original work order PDF uses.
const FONTS = [['Carlito', 'normal', carlito], ['Carlito', 'bold', carlitoBold], ['Caladea', 'normal', caladea], ['Caladea', 'bold', caladeaBold]];

async function toBase64(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('The PDF fonts could not be loaded. Check your connection and try again.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

let loaded;
export async function addFonts(doc) {
  loaded ??= Promise.all(FONTS.map(([, , url]) => toBase64(url))).catch(error => { loaded = undefined; throw error; });
  const files = await loaded;
  FONTS.forEach(([name, style], i) => {
    const file = `${name}-${style}.ttf`;
    doc.addFileToVFS(file, files[i]);
    doc.addFont(file, name, style);
  });
}
