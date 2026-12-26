/**
 * Blue Star Defective Tag Generator — Frontend Engine
 * =====================================================
 * Handles:
 *  - Excel upload and smart column parsing (WPS/xlsx format)
 *  - Canvas-based tag rendering (exact Blue Star orange sticker)
 *  - A4 PDF generation with 3x3, 2x2, or 1x1 grid layout
 *  - Live table preview with search filtering
 */

/* ===================== STATE ===================== */
let allRows = [];          // All parsed rows from Excel
let filteredRows = [];     // Rows after search filter applied
let selectedLayout = '3x3'; // Default: 9 tags per A4 page
let selectedColor = '#D32F2F'; // Default: Vibrant Red colored number
let selectedSrMode = 'sequential'; // Default: 'sequential' (1, 2, 3, 4...) or 'excel'
let currentFileName = '';

// Smart column name resolver – handles WPS / Excel variants
const COL_MAP = {
  serviceTicket: ['Ticket / Complaint No.', 'Complaint No', 'Service Ticket N', 'Service Ticket No', 'Service Ticket', 'Ticket', 'Ticket No', 'Call Number', 'Complaint'],
  rmrNo: ['RMR No.', 'RMR N', 'RMR No', 'RMR Number', 'RMR'],
  materialCode: ['Component Name', 'Material Code', 'Part Number', 'Part No', 'Mat Code'],
  materialDescription: ['Material Description', 'Material Desc', 'Component Name', 'Part Name', 'Description'],
  dealerName: ['Dealer Name', 'Dealer Name & Code', 'Dealer'],
  customerName: ['Customer Name', 'Customer', 'Cust Name', 'Client'],
  alternatePartNo: ['Alternate Part No', 'Alt Part No', 'Alternate Part', 'Alt Part'],
  serialNumber: [
    'Sr no', 'Sr. no', 'Sr. No', 'Sr. No.', 'Sr No', 'Sr No.', 'SrNo',
    'S.No', 'S.No.', 'S. No', 'S. No.', 'SL NO', 'Sl No', 'Sl. No', 'Sl.No',
    'S NO', 'SL NO.', 'Serial No', 'Serial Number', 'S/N', 'SN', 'Item No'
  ]
};

// The columns every sheet should have, with the names shown to the user
const REQUIRED = {
  serviceTicket: 'Service Ticket', rmrNo: 'RMR Number', materialCode: 'Material Code',
  materialDescription: 'Material Description', dealerName: 'Dealer Name', customerName: 'Customer Name'
};

/* ===================== DOM REFS ===================== */
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const uploadSection = document.getElementById('uploadSection');
const controlsSection = document.getElementById('controlsSection');
const headerStats = document.getElementById('headerStats');
const tableBody = document.getElementById('tableBody');
const filteredCount = document.getElementById('filteredCount');
const rowCountEl = document.getElementById('rowCount');
const pageCountEl = document.getElementById('pageCount');
const tagCountEl = document.getElementById('tagCount');
const fileNameEl = document.getElementById('fileName');
const fileMetaEl = document.getElementById('fileMeta');
const searchInput = document.getElementById('searchInput');
const generateBtn = document.getElementById('generateBtn');
const changeFileBtn = document.getElementById('changeFileBtn');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const generateSummaryEl = document.getElementById('generateSummary');
const generateDetailEl = document.getElementById('generateDetail');
const canvas = document.getElementById('tagCanvas');
const ctx = canvas.getContext('2d');
const toast = document.getElementById('toast');
const missingBar = document.getElementById('missingBar');
const sampleBtn = document.getElementById('sampleBtn');

/* ===================== TOAST ===================== */
let toastTimer;
function showToast(msg, type = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.className = `toast show ${type}`;
  toastTimer = setTimeout(() => toast.className = 'toast', type === 'error' ? 9000 : 3500);
}

/* ===================== DRAG & DROP ===================== */
dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));

dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

// An empty sheet with the right column names, ready to fill in
sampleBtn.addEventListener('click', e => {
  e.stopPropagation(); // the box around it opens the file picker
  const names = ['Sr No', ...Object.values(REQUIRED), 'Alternate Part No'];
  const sheet = XLSX.utils.aoa_to_sheet([names]);
  sheet['!cols'] = names.map(name => ({ wch: Math.max(14, name.length + 6) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'RMR');
  XLSX.writeFile(book, 'Defective-tag-sample.xlsx');
});

dropZone.addEventListener('click', e => {
  if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'LABEL') {
    fileInput.click();
  }
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) handleFile(fileInput.files[0]);
});

changeFileBtn.addEventListener('click', () => {
  fileInput.value = '';
  fileInput.click();
});

/* ===================== FILE HANDLER ===================== */
function handleFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['xlsx', 'xls'].includes(ext)) {
    showToast('Please upload a valid .xlsx or .xls Excel file.', 'error');
    return;
  }

  currentFileName = file.name;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      parseExcel(e.target.result, file);
    } catch (err) {
      showToast('Failed to read Excel file: ' + err.message, 'error');
    }
  };
  reader.readAsArrayBuffer(file);
}

/* ===================== EXCEL PARSER ===================== */
function parseExcel(buffer, file) {
  const workbook = XLSX.read(buffer, { type: 'array' });

  // Try sheet named "RMR" first, then first sheet
  let sheetName = workbook.SheetNames.find(n => n === 'RMR') || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  if (rawRows.length === 0) {
    showToast('Excel sheet appears to be empty!', 'error');
    return;
  }

  // Detect column names from first row keys
  const firstRowKeys = Object.keys(rawRows[0]);
  const colMap = resolveColumns(firstRowKeys);

  const missing = Object.keys(REQUIRED).filter(field => !colMap[field]).map(field => REQUIRED[field]);
  if (!colMap.serviceTicket && !colMap.rmrNo && !colMap.customerName) {
    showToast('This Excel does not have the right columns. Missing: ' + missing.join(', ') + '.', 'error');
    return;
  }
  missingBar.style.display = missing.length ? 'block' : 'none';
  missingBar.textContent = missing.length
    ? `Column not found in your Excel: ${missing.join(', ')}. It will be empty on the tags. Add it in the first row and upload again.`
    : '';

  // Parse all rows
  allRows = rawRows.map((row, i) => {
    let srVal = colMap.serialNumber ? safeStr(row[colMap.serialNumber]) : '';
    if (!srVal) srVal = String(i + 1);

    return {
      index: i + 1,
      serviceTicket: safeStr(row[colMap.serviceTicket]),
      rmrNo: safeStr(row[colMap.rmrNo]),
      materialCode: safeStr(row[colMap.materialCode]),
      materialDescription: safeStr(row[colMap.materialDescription]),
      dealerName: safeStr(row[colMap.dealerName]),
      customerName: safeStr(row[colMap.customerName]),
      alternatePartNo: colMap.alternatePartNo ? safeStr(row[colMap.alternatePartNo]) : '',
      serialNumber: srVal
    };
  }).filter(r => r.serviceTicket || r.rmrNo || r.customerName); // Skip blank rows

  filteredRows = [...allRows];

  // Update UI
  fileNameEl.textContent = file.name;
  fileMetaEl.textContent = `${allRows.length} records found on sheet "${sheetName}" · ${(file.size / 1024).toFixed(1)} KB`;
  updateStats();
  renderTable();
  uploadSection.style.display = 'none';
  controlsSection.style.display = 'flex';
  headerStats.style.display = 'flex';
  showToast(`${allRows.length} records loaded successfully!`, 'success');
}

function resolveColumns(keys) {
  const result = {};
  const assigned = new Set();
  const norm = str => String(str).trim().toLowerCase().replace(/[\._\s\-\/]/g, '');

  // Pass 1: Exact matches (High Priority - normalized)
  for (const field of Object.keys(COL_MAP)) {
    const found = keys.find(k => !assigned.has(k) && COL_MAP[field].some(a => norm(k) === norm(a)));
    if (found) {
      result[field] = found;
      assigned.add(found);
    }
  }

  // Pass 2: Partial matches (Fallback for variations, ensuring no column reuse)
  for (const field of Object.keys(COL_MAP)) {
    if (!result[field]) {
      const found = keys.find(k => !assigned.has(k) && COL_MAP[field].some(a => norm(k).includes(norm(a))));
      if (found) {
        result[field] = found;
        assigned.add(found);
      }
    }
  }

  // Fallback for serialNumber: check if the first column is a sequence column
  if (!result.serialNumber && keys.length > 0) {
    const k0 = norm(keys[0]);
    if (k0.includes('sr') || k0.includes('sl') || k0.includes('sno') || k0.includes('no') || k0 === '' || k0 === 'id') {
      result.serialNumber = keys[0];
    }
  }

  return result;
}

function safeStr(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    // Avoid trailing .0 on integer-like numbers
    return Number.isInteger(val) ? String(val) : String(val);
  }
  return String(val).trim();
}

/* ===================== TABLE RENDER ===================== */
// Excel text is shown as plain text, never run as part of the page. The PDF uses the original values.
const HTML_CODES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value).replace(/[&<>"']/g, c => HTML_CODES[c]);
const short = (value, max) => esc(value.substring(0, max)) + (value.length > max ? '…' : '');

function renderTable() {
  tableBody.innerHTML = '';
  filteredCount.textContent = filteredRows.length;

  filteredRows.forEach(row => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${row.index}</td>
      <td class="ticket-col">${esc(row.serviceTicket)}</td>
      <td>${esc(row.rmrNo)}</td>
      <td>${esc(row.materialCode)}</td>
      <td title="${esc(row.materialDescription)}">${short(row.materialDescription, 45)}</td>
      <td title="${esc(row.dealerName)}">${short(row.dealerName, 30)}</td>
      <td title="${esc(row.customerName)}">${esc(row.customerName)}</td>
    `;
    tableBody.appendChild(tr);
  });

  updateStats();
  updateLivePreview();
}

/* ===================== SEARCH ===================== */
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) {
    filteredRows = [...allRows];
  } else {
    filteredRows = allRows.filter(r =>
      r.serviceTicket.toLowerCase().includes(q) ||
      r.rmrNo.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.dealerName.toLowerCase().includes(q) ||
      r.materialCode.toLowerCase().includes(q) ||
      r.materialDescription.toLowerCase().includes(q)
    );
  }
  renderTable();
});

/* ===================== LAYOUT & COLOR TOGGLE ===================== */
document.querySelectorAll('.layout-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.layout-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedLayout = btn.dataset.layout;
    updateStats();
  });
});

document.querySelectorAll('.color-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedColor = btn.dataset.color || '#D32F2F';
    updateLivePreview();
  });
});

document.querySelectorAll('.sr-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sr-mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedSrMode = btn.dataset.srmode || 'sequential';
    updateLivePreview();
  });
});

function getGridConfig() {
  if (selectedLayout === '3x3') return { cols: 3, rows: 3 };
  if (selectedLayout === '2x2') return { cols: 2, rows: 2 };
  return { cols: 1, rows: 1 };
}

function updateStats() {
  const grid = getGridConfig();
  const tagsPerPage = grid.cols * grid.rows;
  const totalTags = filteredRows.length;
  const totalPages = Math.ceil(totalTags / tagsPerPage);

  rowCountEl.textContent = allRows.length;
  pageCountEl.textContent = totalPages;
  tagCountEl.textContent = totalTags;

  generateSummaryEl.textContent = `Ready to generate ${totalTags} tags`;
  const layoutLabel = selectedLayout === '3x3' ? '9 per page' : selectedLayout === '2x2' ? '4 per page' : '1 per page';
  generateDetailEl.textContent = `A4 PDF · ${totalPages} pages · ${layoutLabel}`;
}

/* ===================== TAG CANVAS RENDERER ===================== */
// Draws one Blue Star Defective Part Tag on the canvas (1024 x 774 px)
function drawTag(row, targetCanvas = canvas) {
  const W = 1024, H = 774;
  targetCanvas.width = W;
  targetCanvas.height = H;
  const drawCtx = targetCanvas.getContext('2d');

  // Normal background (White)
  drawCtx.fillStyle = '#FFFFFF';
  drawCtx.fillRect(0, 0, W, H);

  // Outer black border
  drawCtx.strokeStyle = '#000';
  drawCtx.lineWidth = 6;
  drawCtx.strokeRect(12, 12, W - 24, H - 24);

  // Header divider line (below title)
  drawCtx.lineWidth = 4;
  drawCtx.beginPath();
  drawCtx.moveTo(15, 108);
  drawCtx.lineTo(W - 15, 108);
  drawCtx.stroke();

  // Vertical column divider (labels | values)
  drawCtx.beginPath();
  drawCtx.moveTo(412, 108);
  drawCtx.lineTo(412, H - 15);
  drawCtx.stroke();

  // Horizontal row separators
  const rowLines = [198, 288, 378, 474, 570, 666];
  drawCtx.lineWidth = 2;
  rowLines.forEach(y => {
    drawCtx.beginPath();
    drawCtx.moveTo(15, y);
    drawCtx.lineTo(W - 15, y);
    drawCtx.stroke();
  });

  // Title: "Defective Part Tag"
  drawCtx.fillStyle = '#000';
  drawCtx.font = 'bold 36px Arial, sans-serif';
  drawCtx.textAlign = 'left';
  drawCtx.textBaseline = 'middle';
  drawCtx.fillText('Defective Part Tag', 36, 60);

  // "BLUE STAR" on the right
  drawCtx.textAlign = 'right';
  drawCtx.font = 'bold 38px Arial, sans-serif';
  drawCtx.fillText('BLUE STAR', W - 36, 60);

  // Serial Number in a Circle — dynamically positioned between "Defective Part Tag" and "BLUE STAR"
  const srNo = (selectedSrMode === 'sequential' || !row.serialNumber) ? String(row.index) : String(row.serialNumber);
  const srStr = String(srNo).trim();

  // Compute exact center of the white space between "Defective Part Tag" and "BLUE STAR"
  drawCtx.font = 'bold 36px Arial, sans-serif';
  const titleW = drawCtx.measureText('Defective Part Tag').width;
  drawCtx.font = 'bold 38px Arial, sans-serif';
  const brandW = drawCtx.measureText('BLUE STAR').width;

  const titleRight = 36 + titleW;
  const brandLeft = (W - 36) - brandW;
  const circleX = Math.round((titleRight + brandLeft) / 2);
  const circleY = 60;

  let radius = 35;
  let srFontSize = 26;
  if (srStr.length <= 2) {
    radius = 34;
    srFontSize = 30;
  } else if (srStr.length === 3) {
    radius = 35;
    srFontSize = 26;
  } else if (srStr.length === 4) {
    radius = 36;
    srFontSize = 22;
  } else {
    radius = 38;
    srFontSize = 18;
  }

  const badgeColor = selectedColor || '#D32F2F';

  // Draw circle badge
  drawCtx.beginPath();
  drawCtx.arc(circleX, circleY, radius, 0, 2 * Math.PI);
  drawCtx.fillStyle = '#FFFFFF';
  drawCtx.fill();
  drawCtx.lineWidth = 3.5;
  drawCtx.strokeStyle = badgeColor;
  drawCtx.stroke();

  // Draw bold colored serial number
  drawCtx.fillStyle = badgeColor;
  drawCtx.font = `bold ${srFontSize}px Arial, sans-serif`;
  drawCtx.textAlign = 'center';
  drawCtx.textBaseline = 'middle';
  drawCtx.fillText(srStr, circleX, circleY);

  // Label data (left column)
  drawCtx.font = 'bold 30px Arial, sans-serif';
  drawCtx.textAlign = 'left';
  drawCtx.fillStyle = '#111';

  const labels = [
    { text: 'Ticket / Call Number', y: 153 },
    { text: 'RMR Number', y: 243 },
    { text: 'Part Number', y: 333 },
    { text: 'Part Name', y: 425 },
    { text: 'Alternate Part No if applicable', y: 522 },
    { text: 'Dealer Name & Code', y: 618 },
    { text: 'Customer Name', y: 712 },
  ];

  labels.forEach(l => drawCtx.fillText(l.text, 30, l.y));

  // Value data (right column)
  drawCtx.font = 'bold 42px Arial, sans-serif';
  drawCtx.fillStyle = '#000';

  const values = [
    { text: row.serviceTicket, y: 153 },
    { text: row.rmrNo, y: 243 },
    { text: row.materialCode, y: 333 },
    { text: row.materialDescription, y: 404, wrap: true, maxY: 466, maxW: 580 },
    { text: row.alternatePartNo, y: 522 },
    { text: row.dealerName, y: 618 },
    { text: row.customerName, y: 712 },
  ];

  const maxValueWidth = W - 412 - 30; // right side width

  values.forEach(v => {
    if (v.wrap) {
      const lines = wrapTextCanvas(drawCtx, v.text, maxValueWidth - 10);
      lines.slice(0, 2).forEach((line, i) => {
        drawCtx.fillText(line, 428, v.y + (i * 46));
      });
    } else {
      // Clamp overflowing text
      let txt = v.text;
      while (drawCtx.measureText(txt).width > maxValueWidth && txt.length > 0) {
        txt = txt.slice(0, -1);
      }
      if (txt !== v.text) txt += '…';
      drawCtx.fillText(txt, 428, v.y);
    }
  });

  // DEF-TAG-STICKER bottom right
  drawCtx.font = '13px Arial, sans-serif';
  drawCtx.fillStyle = '#000';
  drawCtx.textAlign = 'right';
  drawCtx.fillText('DEF-TAG-STICKER', W - 20, H - 18);
}

function updateLivePreview() {
  const previewCanvas = document.getElementById('livePreviewCanvas');
  const previewCard = document.getElementById('tagVisualPreviewCard');
  const previewRecordIdx = document.getElementById('previewRecordIndex');

  if (filteredRows && filteredRows.length > 0 && previewCanvas && previewCard) {
    const firstRow = filteredRows[0];
    if (previewRecordIdx) previewRecordIdx.textContent = firstRow.serialNumber || firstRow.index;
    drawTag(firstRow, previewCanvas);
    previewCard.style.display = 'block';
  } else if (previewCard) {
    previewCard.style.display = 'none';
  }
}

function wrapTextCanvas(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/* ===================== PDF GENERATOR ===================== */
generateBtn.addEventListener('click', async () => {
  if (filteredRows.length === 0) {
    showToast('No records to generate tags for!', 'error');
    return;
  }

  generateBtn.disabled = true;
  generateBtn.textContent = 'Generating PDF…';
  progressSection.style.display = 'block';
  progressFill.style.width = '0%';

  // Small async delay so UI updates before heavy work
  await new Promise(r => setTimeout(r, 60));

  try {
    await generatePDF();
  } catch (err) {
    showToast('PDF generation failed: ' + err.message, 'error');
    console.error(err);
  } finally {
    generateBtn.disabled = false;
    generateBtn.innerHTML = `<svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20"><path fill-rule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm5 6a1 1 0 10-2 0v3.586l-1.293-1.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 11.586V8z" clip-rule="evenodd"/></svg>Generate & Download PDF`;
    progressSection.style.display = 'none';
  }
});

async function generatePDF() {
  const { jsPDF } = window.jspdf;

  const MARGIN = 10; // 10mm margin as requested

  // Use landscape orientation to fit 3x3 tags "properly" without huge vertical gaps
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const A4_W = 297;
  const A4_H = 210;

  const grid = getGridConfig();
  const tagsPerPage = grid.cols * grid.rows;

  // Tag cell dimensions (Filling available space completely with no gaps between tags)
  const cellW = (A4_W - MARGIN * 2) / grid.cols;
  const cellH = (A4_H - MARGIN * 2) / grid.rows;

  const total = filteredRows.length;

  for (let i = 0; i < total; i++) {
    const row = filteredRows[i];
    drawTag(row);

    const imgData = canvas.toDataURL('image/jpeg', 0.92);

    const posOnPage = i % tagsPerPage;
    const col = posOnPage % grid.cols;
    const rowIdx = Math.floor(posOnPage / grid.cols);

    if (posOnPage === 0 && i > 0) {
      pdf.addPage();
    }

    const x = MARGIN + col * cellW;
    const y = MARGIN + rowIdx * cellH;

    // Add image filling the cell entirely (No gap between tags)
    pdf.addImage(imgData, 'JPEG', x, y, cellW, cellH);

    // Progress
    const pct = Math.round(((i + 1) / total) * 100);
    progressFill.style.width = pct + '%';
    progressText.textContent = `Rendering tag ${i + 1} of ${total}…`;

    // Yield to browser every 20 tags
    if (i % 20 === 0) {
      await new Promise(r => setTimeout(r, 0));
    }
  }

  // Build filename
  const date = new Date();
  const ds = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const fname = `BlueStar_DefectiveTags_${total}records_${ds}.pdf`;

  pdf.save(fname);
  progressFill.style.width = '100%';
  progressText.textContent = `Done! ${total} tags compiled into ${Math.ceil(total / tagsPerPage)} A4 pages.`;
  showToast(`PDF saved: ${fname}`, 'success');
}
