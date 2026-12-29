import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Button, Field, PageHeader } from '../components/ui';
import FileDrop from '../components/FileDrop';
import { pdfBlob, saveFile } from '../lib/files';
import { showDate, todayStr } from '../lib/gst';
import { formatNumbers, parseNumbers } from '../lib/numberList';

const LETTER = {
  to: 'The Store In-charge\nBlue Star Limited\nHyderabad',
  subject: 'Submission of defective parts',
  message: 'Please find below the list of defective parts we are submitting to your store.',
};
const IDLE = { busy: false, message: '', failed: false };
const many = n => `${n} ${n === 1 ? 'part' : 'parts'}`;

export default function StoreLetter({ notify }) {
  const [excel, setExcel] = useState(null);
  const [excelStatus, setExcelStatus] = useState(IDLE);
  const [photoStatus, setPhotoStatus] = useState(IDLE);
  const [photo, setPhoto] = useState('');
  const [typed, setTyped] = useState('');
  const [unsure, setUnsure] = useState(new Set());
  const [hidden, setHidden] = useState(new Set());
  const [renumber, setRenumber] = useState(true);
  const [stamp, setStamp] = useState(false);
  const [letter, setLetter] = useState(() => ({ ...LETTER, date: showDate(todayStr()) }));
  const [working, setWorking] = useState('');
  const reading = useRef(0);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);

  const known = useMemo(() => new Set(excel?.parts.map(p => p.no)), [excel]);
  const { found: picked, unknown } = useMemo(() => parseNumbers(typed, known), [typed, known]);
  const content = useMemo(() => {
    if (!excel) return null;
    const shown = excel.columns.map((_, c) => c).filter(c => !hidden.has(c));
    const chosen = excel.parts.filter(p => picked.has(p.no)).map((p, i) => ({ ...p, no: renumber ? i + 1 : p.no }));
    return { ...letter, stamp, chosen, columns: shown.map(c => excel.columns[c]), rows: chosen.map(p => ({ no: p.no, cells: shown.map(c => p.cells[c]) })) };
  }, [excel, picked, hidden, renumber, letter, stamp]);

  const openExcel = async file => {
    reading.current++;
    setExcelStatus({ busy: true, message: `Reading ${file.name}…`, failed: false });
    try {
      const { readParts } = await import('../lib/excel');
      const data = await readParts(file);
      setExcel({ ...data, name: file.name });
      setTyped('');
      setUnsure(new Set());
      setHidden(new Set());
      setPhoto('');
      setPhotoStatus(IDLE);
      setExcelStatus({ busy: false, failed: false, message: `${file.name}: ${data.parts.length} ${data.parts.length === 1 ? 'record' : 'records'}` });
    } catch (error) {
      setExcelStatus({ busy: false, failed: true, message: error.message });
    }
  };

  const openPhoto = async file => {
    const turn = ++reading.current;
    setPhotoStatus({ busy: true, message: 'Reading the photo…', failed: false });
    try {
      let source = file;
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const { pdfPictures } = await import('../lib/pdf');
        [source] = await pdfPictures(file, 1, 3);
      }
      const { readPenPhoto } = await import('../lib/penPhoto');
      const read = await readPenPhoto(source, excel.parts);
      const picture = source === file ? file : await new Promise(done => source.toBlob(done, 'image/jpeg', 0.85));
      if (turn !== reading.current) return;
      setPhoto(URL.createObjectURL(picture));
      setTyped(text => formatNumbers([...parseNumbers(text, known).found, ...read.numbers]));
      setUnsure(before => new Set([...before, ...read.unsure]));
      const page = read.page && read.pages > 1 ? ` on page ${read.page} of ${read.pages}` : '';
      const strange = read.unknown?.length ? ` These are not in the Excel: ${read.unknown.join(', ')}.` : '';
      setPhotoStatus({
        busy: false, failed: !read.numbers.length,
        message: read.numbers.length || strange
          ? `Found ${many(read.numbers.length)}${page}.${strange}${read.unsure.length ? ` Look again at ${formatNumbers(read.unsure)}.` : ''} Check them with your photo.`
          : read.page ? `No ticks were found${page}.` : 'No numbers were found. Take the photo closer and in good light, or type the numbers below.',
      });
    } catch (error) {
      console.error('Reading the photo failed:', error);
      if (turn === reading.current) setPhotoStatus({ busy: false, failed: true, message: error.message });
    }
  };

  const toggle = no => {
    const next = new Set(picked);
    if (!next.delete(no)) next.add(no);
    setTyped(formatNumbers(next));
    setUnsure(before => { const left = new Set(before); left.delete(no); return left; });
  };
  const pickOnly = numbers => { setTyped(formatNumbers(numbers)); setUnsure(new Set()); };

  const save = async (what, make) => {
    setWorking(what);
    try {
      const [blob, name] = await make();
      await saveFile(blob, name);
    } catch (error) {
      console.error('Making the file failed:', error);
      notify(error.message || 'The file could not be made. Try again.', 'error');
    }
    setWorking('');
  };
  const stampDate = letter.date.replace(/[\\/:*?"<>|]/g, '-');
  const saveCheckList = () => save('list', async () => {
    const { generateCheckList } = await import('../generators/StoreLetter');
    return [pdfBlob(await generateCheckList({ ...excel, fileName: excel.name })), 'Parts-check-list.pdf'];
  });
  const saveLetter = () => save('letter', async () => {
    const { generateStoreLetter } = await import('../generators/StoreLetter');
    return [pdfBlob(await generateStoreLetter(content)), `Store-letter-${stampDate}.pdf`];
  });
  const saveExcel = () => save('excel', async () => {
    const { partsExcel } = await import('../lib/excel');
    return [partsExcel(excel.columns, content.chosen), `Store-parts-${stampDate}.xlsx`];
  });
  const bind = field => ({ value: letter[field], onChange: e => setLetter({ ...letter, [field]: e.target.value }) });

  return (
    <div className="editor">
      <PageHeader title="Store letter" description="Print the parts you have on your letter pad and submit it in the store" />

      <FileDrop title="1. Upload the Excel" accept=".xlsx,.xls" status={excelStatus} onFile={openExcel}
        hint="The same RMR Excel you use for the defective tags. It stays on this device and is not saved." />

      {excel && <>
        <FileDrop title="2. Upload the photo marked with pen" status={photoStatus} onFile={openPhoto}
          hint="Print the check list and tick the parts you have. Or write only their numbers on plain paper, like 1, 5, 8.">
          <Button icon={Printer} onClick={saveCheckList} disabled={working === 'list'}>{working === 'list' ? 'Preparing…' : 'Print check list'}</Button>
        </FileDrop>

        <section className="card">
          <div className="card-head">
            <h2>{`${picked.size} of ${many(excel.parts.length)} picked`}</h2>
            <div className="actions">
              <Button variant="quiet" onClick={() => pickOnly(excel.parts.map(p => p.no))}>Pick all</Button>
              <Button variant="quiet" onClick={() => pickOnly([])}>Clear</Button>
            </div>
          </div>
          <Field label="Numbers of the parts you have" value={typed} inputMode="text" placeholder="1, 5, 8-12" onChange={e => { setTyped(e.target.value); setUnsure(new Set()); }}
            error={unknown.length ? `Not in the Excel: ${unknown.slice(0, 12).join(', ')}${unknown.length > 12 ? '…' : ''}` : ''}
            hint="You can type or correct them here, or tick them in the list" />
          <div className={`pick ${photo ? 'with-photo' : ''}`}>
            <ul className="parts">
              {excel.parts.map(({ no, cells }) => (
                <li key={no}>
                  <label className={unsure.has(no) ? 'is-unsure' : ''}>
                    <input type="checkbox" checked={picked.has(no)} onChange={() => toggle(no)} />
                    <strong>{no}</strong>
                    <span>{cells.filter(Boolean).join(' · ')}{unsure.has(no) && <em>Check this one with your photo</em>}</span>
                  </label>
                </li>
              ))}
            </ul>
            {photo && <a href={photo} target="_blank" rel="noopener"><img src={photo} alt="Your photo. Opens larger in a new tab." /></a>}
          </div>
        </section>

        <section className="card">
          <div className="card-head"><h2>3. The letter</h2></div>
          <div className="editor-grid with-preview letter-form">
            <div>
              <div className="fields">
                <Field className="wide" label="Date" {...bind('date')} />
                <Field className="wide" label="To" as="textarea" rows={3} {...bind('to')} />
                <Field className="wide" label="Subject" {...bind('subject')} />
                <Field className="wide" label="Message" as="textarea" rows={3} {...bind('message')} />
              </div>
              <fieldset className="columns">
                <legend>Columns to print</legend>
                {excel.columns.map((name, c) => (
                  <label key={c}><input type="checkbox" checked={!hidden.has(c)} disabled={!hidden.has(c) && hidden.size === excel.columns.length - 1}
                    onChange={() => { const next = new Set(hidden); if (!next.delete(c)) next.add(c); setHidden(next); }} /> {name}</label>
                ))}
              </fieldset>
              <fieldset className="columns">
                <legend>Sl No in the letter</legend>
                <label><input type="radio" name="numbering" checked={renumber} onChange={() => setRenumber(true)} /> New: 1, 2, 3</label>
                <label><input type="radio" name="numbering" checked={!renumber} onChange={() => setRenumber(false)} /> Same as the Excel and tags</label>
              </fieldset>
              <fieldset className="columns">
                <legend>Stamp and signature</legend>
                <label><input type="checkbox" checked={stamp} onChange={e => setStamp(e.target.checked)} /> Print the stamp from the website</label>
              </fieldset>
              {!stamp && <p className="note">The letter has an empty place for your own round stamp and signature.</p>}
              <div className="actions">
                <Button variant="primary" icon={Download} onClick={saveLetter} disabled={!picked.size || working === 'letter'}>{working === 'letter' ? 'Preparing…' : 'Download letter PDF'}</Button>
                <Button icon={FileSpreadsheet} onClick={saveExcel} disabled={!picked.size || working === 'excel'}>Download short Excel</Button>
              </div>
              <p className="muted small">The short Excel has only the picked parts. You can use it to make their defective tags.</p>
            </div>
            <LetterPreview content={content} />
          </div>
        </section>
      </>}
    </div>
  );
}

function LetterPreview({ content }) {
  const pages = useRef(null);
  const titleId = useId();
  const [failed, setFailed] = useState(false);
  const empty = !content.rows.length;

  useEffect(() => {
    if (empty) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [{ generateStoreLetter }, { renderPdf }] = await Promise.all([import('../generators/StoreLetter'), import('../lib/pdf')]);
        const blob = pdfBlob(await generateStoreLetter(content));
        if (!cancelled) await renderPdf(blob, pages.current, () => cancelled);
        if (!cancelled) setFailed(false);
      } catch (error) {
        console.error('Letter preview failed:', error);
        if (!cancelled) setFailed(true);
      }
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [content, empty]);

  return (
    <div className="live letter-live" role="region" aria-labelledby={titleId} tabIndex={0}>
      <h3 id={titleId} className="sr-only">Letter preview</h3>
      {empty && <p className="muted">Pick the parts you have. The letter shows here.</p>}
      {failed && !empty && <p className="muted" role="status">The preview could not be shown. You can still download the PDF.</p>}
      <div ref={pages} className="pdf-pages" hidden={empty} />
    </div>
  );
}
