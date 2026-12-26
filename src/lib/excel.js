import { read, utils, write } from 'xlsx';

const plain = text => String(text).toLowerCase().replace(/[._\s\-/]/g, '');
const SERIAL = ['srno', 'slno', 'sno', 'sn', 'serialno', 'serialnumber', 'itemno', 'sr', 'sl', 'no', '#'];

const cellText = cell => {
  if (!cell || cell.v === undefined || cell.v === null || cell.t === 'e') return '';
  // Excel shortens long plain numbers such as ticket numbers to 1.2E+11, so those are taken in full.
  if (cell.t === 'n' && (!cell.z || cell.z === 'General')) return String(cell.v);
  return String(cell.w ?? cell.v).replace(/\s+/g, ' ').trim();
};

// Returns the column names and the records. Every record keeps its number: the one in the Sr No column when that
// column is complete, otherwise its place in the sheet, which is the number printed on the defective tags.
export async function readParts(file) {
  let book;
  try {
    book = read(await file.arrayBuffer(), { cellNF: true });
  } catch (error) {
    console.error('Reading the Excel failed:', error);
    throw new Error('This file could not be opened. Upload an Excel file (.xlsx or .xls) without a password.');
  }
  const sheet = book.Sheets[book.SheetNames.find(name => name === 'RMR') || book.SheetNames[0]];
  if (!sheet?.['!ref']) throw new Error('This Excel sheet is empty.');
  const area = utils.decode_range(sheet['!ref']);
  const grid = [];
  for (let r = area.s.r; r <= area.e.r; r++) {
    const row = [];
    for (let c = area.s.c; c <= area.e.c; c++) row.push(cellText(sheet[utils.encode_cell({ r, c })]));
    if (row.some(Boolean)) grid.push(row);
  }
  // A title can stand above the table: the headings are the first of the top rows that has the most cells filled in.
  const filled = grid.slice(0, 8).map(row => row.filter(Boolean).length);
  const head = filled.indexOf(Math.max(...filled));
  const rows = grid.slice(head + 1);
  if (!rows.length || filled[head] < 2) throw new Error('No records were found. The first row must have the column names, with the parts below it.');

  const names = grid[head].map((name, c) => name || `Column ${c + 1}`);
  const serial = names.findIndex(name => SERIAL.includes(plain(name)));
  const numbers = serial < 0 ? [] : rows.map(row => row[serial]);
  const useSerial = serial >= 0 && numbers.every(n => /^[1-9]\d{0,4}$/.test(n)) && new Set(numbers).size === rows.length;
  // The number has its own column in the letter, and columns without any text are left out.
  const keep = names.map((_, c) => c).filter(c => c !== serial && rows.some(row => row[c]));
  return {
    columns: keep.map(c => names[c]),
    parts: rows.map((row, i) => ({ no: useSerial ? Number(row[serial]) : i + 1, cells: keep.map(c => row[c]) })),
  };
}

export function partsExcel(columns, rows) {
  const sheet = utils.aoa_to_sheet([['Sr No', ...columns], ...rows.map(({ no, cells }) => [no, ...cells])]);
  sheet['!cols'] = [{ wch: 7 }, ...columns.map((name, c) => ({ wch: Math.min(60, Math.max(name.length, ...rows.map(r => r.cells[c].length)) + 2) }))];
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, 'RMR');
  return new Blob([write(book, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
