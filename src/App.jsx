import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BadgeIndianRupee, BookOpenText, ChevronDown, ClipboardList, Download, FileText, House, LogOut, Mail, Menu, MessageCircle, PackageCheck, Plus, ScanFace, ScrollText, Stamp, Settings as SettingsIcon, Share2, ShoppingBag, Tag, X } from 'lucide-react';
import { BUSINESS, DEFAULT_DETAILS, FIRST_INVOICE_NO, KNOWN_CUSTOMERS, QUOTATION_VALID_DAYS } from './business';
import { apiRequest, jsonRequest } from './api';
import { DOC_TYPES, countsAsSale } from './lib/docTypes';
import { RATE_CARDS } from './lib/rates';
import { blankDocument, daysFromToday, documentTotals, money, monthOf, nextInvoiceNo, normaliseOnlineSale, removeCustomerAddressGstin, sameDocument, todayStr } from './lib/gst';
import { buildPdf, pdfName, saveFile } from './lib/files';
import { useTimer } from './lib/timer';
import { Button, Confirm, Modal } from './components/ui';
import PdfPreview from './components/PdfPreview';
import Home from './views/Home';
import Documents from './views/Documents';
import Editor from './views/Editor';
import Ledger from './views/Ledger';
import OnlineSales from './views/OnlineSales';
import DefectiveTags from './views/DefectiveTags';
import Attendance from './views/Attendance';
import RateCard from './views/RateCard';
import StoreLetter from './views/StoreLetter';
import LetterPad from './views/LetterPad';
import Settings from './views/Settings';
import Login from './views/Login';
import TreeLogo from './components/TreeLogo';

const NAV = [
  { key: 'home', label: 'Home', icon: House },
  { key: 'quotations', label: 'Quotations', icon: ScrollText },
  { key: 'invoices', label: 'Invoices', icon: FileText },
  { key: 'work-orders', label: 'Work orders', icon: ClipboardList },
  { key: 'ledger', label: 'CA ledger', icon: BookOpenText },
  { key: 'online-sales', label: 'Online sales', icon: ShoppingBag },
  { key: 'letter-pad', label: 'Letter pad', icon: Stamp },
  { key: 'defective-tags', label: 'Defective tags', icon: Tag },
  { key: 'store-letter', label: 'Store letter', icon: PackageCheck, sub: true },
  { key: 'rate-card', label: 'Rate card', icon: BadgeIndianRupee },
  ...RATE_CARDS.map(card => ({ key: card.route, label: card.title, icon: card.icon, sub: true })),
  { key: 'attendance', label: 'Attendance', icon: ScanFace },
  { key: 'business', label: 'Settings', icon: SettingsIcon },
];
// Each "sub" item belongs to the nearest main item above it.
const MENU = NAV.reduce((menu, item) => {
  if (item.sub) menu.at(-1).subs.push(item);
  else menu.push({ ...item, subs: [] });
  return menu;
}, []);
const EDITORS = Object.fromEntries(Object.entries(DOC_TYPES).map(([type, t]) => [t.route, type]));
const readRoute = () => {
  const name = window.location.hash.slice(1);
  return NAV.some(item => item.key === name) || EDITORS[name] ? name : 'home';
};
const go = route => { window.location.hash = route; };

const cleanDraft = draft => ({ ...DEFAULT_DETAILS, supply: 'auto', addToLedger: true, ...draft, customerAddress: removeCustomerAddressGstin(draft.customerAddress) });

function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ }
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenus, setOpenMenus] = useState(() => readLocal('open_menus') || {});
  const [history, setHistory] = useState([]);
  const [caBills, setCaBills] = useState([]);
  const [rawSales, setRawSales] = useState(() => { const saved = readLocal('ecom_bills'); return Array.isArray(saved) ? saved : []; });
  const [api, setApi] = useState({ status: 'checking', error: '' });
  const [doc, setDoc] = useState(() => {
    const saved = readLocal('invoice_draft');
    return Array.isArray(saved?.items) ? cleanDraft(saved) : blankDocument(DEFAULT_DETAILS, FIRST_INVOICE_NO);
  });
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [savedDialog, setSavedDialog] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [links, setLinks] = useState(null);
  const [rates, setRates] = useState(null);
  const [toast, setToast] = useState(null);
  const [keptDrafts, setKeptDrafts] = useState(() => { const saved = readLocal('kept_drafts'); return Array.isArray(saved) ? saved.filter(d => Array.isArray(d?.items)) : []; });
  const docRef = useRef(doc);
  const menuButton = useRef(null);

  const notify = useCallback((text, tone = 'info') => setToast({ text, tone, key: Date.now() }), []);
  const timerDone = useCallback(minutes => notify(`Time is up. Your ${minutes} minute timer has finished.`), [notify]);
  const timer = useTimer(timerDone);
  useEffect(() => { docRef.current = doc; }, [doc]);

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); setMenuOpen(false); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadAll = useCallback(async () => {
    try {
      const [historyData, billData, salesData, draft, rateData] = await Promise.all(['history', 'cabills', 'ecombills', 'draft', 'rates'].map(p => apiRequest(p)));
      setHistory(historyData);
      setCaBills(billData);
      setRawSales(salesData);
      setRates(rateData);
      const local = docRef.current;
      if (Array.isArray(draft?.items)) {
        // Keep whichever copy was edited last, so work done offline is not lost.
        if (!local.editedAt || (draft.editedAt || 0) > local.editedAt) setDoc(cleanDraft(draft));
      } else if (!local.editedAt && !local.customerName) {
        const numbers = [...historyData.map(h => h.id), ...billData.filter(b => b.type === 'Sales').map(b => b.invoiceNo)];
        setDoc(d => ({ ...d, invoiceNo: nextInvoiceNo(numbers, d.invoiceNo) }));
      }
      // Kept in memory only, never in the browser's storage, because links can hold passwords.
      setLinks(await apiRequest('links').catch(() => null));
      setApi({ status: 'connected', error: '' });
    } catch (error) {
      setApi({ status: error.status === 401 ? 'signed-out' : 'error', error: error.message });
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the requests finish
  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { writeLocal('ecom_bills', rawSales); }, [rawSales]);
  useEffect(() => { writeLocal('open_menus', openMenus); }, [openMenus]);
  useEffect(() => { writeLocal('kept_drafts', keptDrafts); }, [keptDrafts]);

  useEffect(() => {
    writeLocal('invoice_draft', doc);
    if (api.status !== 'connected') return undefined;
    const timer = setTimeout(() => {
      apiRequest('draft', jsonRequest('POST', doc)).catch(error => setApi({ status: 'error', error: error.message }));
    }, 500);
    return () => clearTimeout(timer);
  }, [doc, api.status]);

  const changeDoc = updates => setDoc(d => ({ ...d, ...updates, editedAt: Date.now() }));
  const totals = useMemo(() => documentTotals(doc), [doc]);
  const onlineSales = useMemo(() => rawSales.map(b => normaliseOnlineSale(b, doc.fromGstn)), [rawSales, doc.fromGstn]);

  // The browser's Back button can lead to another form's address. The draft keeps its own type, so a
  // quotation can never be saved as an invoice by accident.
  const editorType = EDITORS[route] && (doc.kind || EDITORS[route]);
  // Compared after the same clean-up that opening a record does, so an opened record counts as saved.
  const matches = record => Boolean(record?.data?.items) && sameDocument(cleanDraft(record.data), doc);
  const isSaved = type => matches(history.find(h => h.type === type && h.id === doc.invoiceNo));
  const hasContent = Boolean(doc.customerName || doc.items.some(i => i.description || Number(i.unitCost)));
  const unsaved = hasContent && !Object.keys(DOC_TYPES).some(isSaved);

  // All documents share one form, so the draft remembers which one it was started as.
  const kindOf = draft => draft.kind || (draft.workOrderNo ? 'WorkOrder' : 'GST');
  const sameDraft = (a, b) => a.invoiceNo === b.invoiceNo && kindOf(a) === kindOf(b);

  // Runs the action straight away. An unfinished draft is kept on the Home page instead of being lost.
  const keepDraft = action => {
    if (unsaved) {
      setKeptDrafts(list => [doc, ...list.filter(d => !sameDraft(d, doc))].slice(0, 10));
      notify(`${doc.invoiceNo || 'Your draft'} was not saved. You can finish it from Home.`);
    }
    action();
  };
  const openKept = draft => {
    keepDraft(() => { setDoc({ ...draft, editedAt: Date.now() }); go(DOC_TYPES[kindOf(draft)].route); });
    setKeptDrafts(list => list.filter(d => d !== draft));
  };

  const numberFor = (type, records = history) => {
    const numbers = [...records.map(h => h.id), ...caBills.filter(b => b.type === 'Sales').map(b => b.invoiceNo)];
    // Each kind of document has its own number series, so continue from the last one of the same kind.
    return nextInvoiceNo(numbers, records.find(h => h.type === type)?.id || DOC_TYPES[type].first);
  };

  const newDocument = (type, records) => {
    const details = Object.fromEntries(Object.keys(DEFAULT_DETAILS).map(k => [k, doc[k] ?? DEFAULT_DETAILS[k]]));
    const extra = type === 'Quotation' ? { validUntil: daysFromToday(QUOTATION_VALID_DAYS), terms: '' } : {};
    return { ...blankDocument(details, numberFor(type, records)), ...extra, kind: type, editedAt: Date.now() };
  };
  const startNew = type => keepDraft(() => {
    setDoc(newDocument(type));
    go(DOC_TYPES[type].route);
  });

  // Copies an accepted quotation into a new invoice. The quotation itself stays as it is.
  const makeInvoice = quotation => keepDraft(() => {
    const { validUntil: _UNTIL, terms: _TERMS, ...rest } = cleanDraft(quotation);
    setDoc({ ...rest, kind: 'GST', invoiceNo: numberFor('GST'), date: todayStr(), fromQuotation: quotation.invoiceNo, editedAt: Date.now() });
    go('invoice');
  });

  const openRecord = record => {
    const target = DOC_TYPES[record.type].route;
    if (matches(record)) { go(target); return; }
    keepDraft(() => { setDoc({ ...cleanDraft(record.data), kind: record.type, editedAt: Date.now() }); go(target); });
  };

  const upsert = (setter, path) => async record => {
    try {
      const saved = await apiRequest(`${path}/${encodeURIComponent(record.id)}`, jsonRequest('PUT', record));
      setter(list => (list.some(r => r.id === saved.id) ? list.map(r => (r.id === saved.id ? saved : r)) : [...list, saved]));
      return saved;
    } catch (error) {
      notify(`Not saved. ${error.message}`, 'error');
      return null;
    }
  };
  const remove = (setter, path) => async id => {
    try {
      await apiRequest(`${path}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setter(list => list.filter(r => r.id !== id));
      notify('Entry deleted.');
    } catch (error) {
      notify(`Not deleted. ${error.message}`, 'error');
    }
  };
  const saveBill = upsert(setCaBills, 'cabills');
  const saveLink = upsert(setLinks, 'links');
  const saveRate = upsert(setRates, 'rates');
  const saveSale = upsert(setRawSales, 'ecombills');

  const ledgerEntry = caBills.find(b => b.type === 'Sales' && b.invoiceNo === doc.invoiceNo);

  const saveDocument = async type => {
    setSaving(true);
    const snapshot = doc;
    try {
      if (countsAsSale(type, snapshot)) {
        const bill = await saveBill({
          id: ledgerEntry?.id || crypto.randomUUID(), type: 'Sales', month: monthOf(snapshot.date), gstin: snapshot.customerGstn,
          name: snapshot.customerName, invoiceNo: snapshot.invoiceNo, date: snapshot.date, hsn: snapshot.items[0]?.hsn || '',
          rate: [...new Set(snapshot.items.map(i => Number(i.gstRate)))].length === 1 ? Number(snapshot.items[0].gstRate) : null,
          taxableValue: totals.taxable, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, totalValue: totals.total,
        });
        if (!bill) return;
      }
      const record = { id: snapshot.invoiceNo, type, date: snapshot.date, amount: totals.total, customerName: snapshot.customerName, data: snapshot };
      const saved = await apiRequest(`history/${encodeURIComponent(record.id)}`, jsonRequest('PUT', record));
      setHistory(list => [saved, ...list.filter(h => !(h.id === saved.id && h.type === saved.type))]);
      setToast(null);
      setSavedDialog({ type, doc: snapshot, total: totals.total });
    } catch (error) {
      notify(`Not saved. ${error.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestSave = type => {
    const inLedger = type !== 'Quotation' && ledgerEntry;
    const exists = history.some(h => h.type === type && h.id === doc.invoiceNo) || inLedger;
    if (exists && !isSaved(type)) {
      setConfirm({
        title: `Replace ${doc.invoiceNo}?`, action: 'Replace saved copy',
        message: `${doc.invoiceNo} is already in your records${inLedger ? ` for ${ledgerEntry.name}` : ''}. Saving updates the saved copy${countsAsSale(type, doc) ? ' and its CA ledger entry' : ''}. For a different job, change the number first.`,
        onConfirm: () => saveDocument(type),
      });
    } else saveDocument(type);
  };

  const deleteRecord = async record => {
    try {
      await apiRequest(`history/${record.type}/${encodeURIComponent(record.id)}`, { method: 'DELETE' });
      const rest = history.filter(h => !(h.id === record.id && h.type === record.type));
      setHistory(rest);
      if (matches(record)) setDoc(newDocument(record.type, rest)); // or it would come back as an unsaved draft
      notify(`${record.id} deleted.`);
    } catch (error) {
      notify(`Not deleted. ${error.message}`, 'error');
    }
  };
  const requestDelete = record => {
    const { word } = DOC_TYPES[record.type];
    const inLedger = record.type !== 'Quotation' && caBills.some(b => b.type === 'Sales' && b.invoiceNo === record.id);
    setConfirm({
      danger: true, title: `Delete ${record.id}?`, action: `Delete ${word}`,
      message: `This ${word}${record.customerName ? ` for ${record.customerName}` : ''} will be removed for everyone. This cannot be undone.${inLedger ? ' Its entry in the CA ledger stays. To remove that too, delete it on the CA ledger page.' : ''}`,
      onConfirm: () => deleteRecord(record),
    });
  };

  const download = async (type, data) => {
    try {
      await saveFile(await buildPdf(type, data), pdfName(type, data));
    } catch (error) {
      console.error('Download failed:', error);
      notify(error.message || 'The download did not finish.', 'error');
      return false;
    }
    return true;
  };
  const downloadDraft = async type => {
    const done = await download(type, doc);
    if (done && !isSaved(type)) notify(`PDF downloaded. ${doc.invoiceNo} is not saved yet, so it is not in your records${countsAsSale(type, doc) ? ' or the CA ledger' : ''}.`);
  };
  const downloadRecord = record => download(record.type, record.data);

  const share = async (type, data) => {
    try {
      const file = new File([await buildPdf(type, data)], pdfName(type, data), { type: 'application/pdf' });
      await navigator.share({ files: [file], title: `${BUSINESS.displayName} ${data.invoiceNo}` });
    } catch (error) {
      if (error.name !== 'AbortError') notify('Sharing did not work. Download the PDF and attach it instead.', 'error');
    }
  };

  const current = editorType ? DOC_TYPES[editorType].list : route;
  const rateCard = RATE_CARDS.find(card => card.route === route);
  const drawerHidden = !menuOpen;
  const closeMenu = () => { setMenuOpen(false); menuButton.current?.focus(); };
  const status = editorType && isSaved(editorType) ? { text: 'Saved', tone: 'saved' } : { text: 'Not saved yet', tone: 'draft' };

  const signOut = async () => {
    await apiRequest('logout', { method: 'POST' }).catch(() => {});
    window.location.reload();
  };
  // A closed menu shows its own name as selected when the open page is inside it.
  const navLink = ({ key, label, icon, sub }, selected = false, onOpen) => {
    const Icon = icon;
    return (
      <a key={key} className={sub ? 'nav-sub' : undefined} href={`#${key}`} aria-current={current === key ? 'page' : selected || undefined} onClick={() => { onOpen?.(); setMenuOpen(false); }}>
        <Icon size={20} aria-hidden="true" /> {label}
      </a>
    );
  };
  const nav = (
    <nav aria-label="Main">
      {MENU.map(({ subs, ...item }) => {
        if (!subs.length) return navLink(item);
        const inside = subs.some(s => s.key === current);
        const open = openMenus[item.key] ?? (inside || current === item.key);
        return (
          <div className="nav-group" key={item.key}>
            <div className="nav-parent">
              {navLink(item, inside && !open, () => setOpenMenus(m => ({ ...m, [item.key]: true })))}
              <button type="button" className="nav-toggle" aria-expanded={open} aria-label={`${item.label} options`} onClick={() => setOpenMenus(m => ({ ...m, [item.key]: !open }))}><ChevronDown size={18} aria-hidden="true" /></button>
            </div>
            {open && subs.map(s => navLink(s))}
          </div>
        );
      })}
      {import.meta.env.PROD && <button type="button" onClick={signOut}><LogOut size={20} aria-hidden="true" /> Sign out</button>}
    </nav>
  );
  if (api.status === 'signed-out') return <Login />;

  const brand = <a className="brand" href="#home"><TreeLogo />{BUSINESS.displayName}</a>;

  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>

      <header className="topbar">
        <button ref={menuButton} type="button" className="icon-btn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
        {brand}
      </header>

      <aside className="sidebar">
        {brand}
        {nav}
        <p className={`connection ${api.status}`} role="status">{{ connected: 'Connected', checking: 'Connecting…', error: 'Not connected' }[api.status]}</p>
      </aside>

      <div className={`drawer ${menuOpen ? 'open' : ''}`} inert={drawerHidden} onKeyDown={e => e.key === 'Escape' && closeMenu()}>
        <div className="scrim" onClick={closeMenu} />
        <div className="drawer-panel" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="drawer-head">{brand}<button type="button" className="icon-btn" aria-label="Close menu" onClick={closeMenu}><X size={22} /></button></div>
          {nav}
        </div>
      </div>

      <main id="main" tabIndex={-1} inert={menuOpen}>
        <div className="container">
          {api.status === 'error' && (
            <div className="banner" role="alert">
              <div><strong>Can't connect. New changes aren't saved to the database.</strong><p>{api.error}</p></div>
              <Button onClick={() => { setApi({ status: 'checking', error: '' }); loadAll(); }}>Try again</Button>
            </div>
          )}

          {route === 'home' && <Home timer={timer} history={history} caBills={caBills} onlineSales={onlineSales} draftOpen={unsaved} draftRoute={`#${DOC_TYPES[kindOf(doc)].route}`} invoiceNo={doc.invoiceNo} keptDrafts={keptDrafts} onOpenKept={openKept} onDeleteKept={draft => setKeptDrafts(list => list.filter(d => d !== draft))} loading={api.status === 'checking'} onNew={() => startNew('GST')} onNewQuotation={() => startNew('Quotation')} links={links} onSaveLink={saveLink} onDeleteLink={remove(setLinks, 'links')} notify={notify} onOpen={openRecord} onDownload={downloadRecord} />}
          {route === 'quotations' && <Documents key="QT" type="Quotation" history={history} onNew={() => startNew('Quotation')} onOpen={openRecord} onDownload={downloadRecord} onDelete={requestDelete} onMakeInvoice={makeInvoice} />}
          {route === 'invoices' && <Documents key="GST" type="GST" history={history} onNew={() => startNew('GST')} onOpen={openRecord} onDownload={downloadRecord} onDelete={requestDelete} />}
          {route === 'work-orders' && <Documents key="WO" type="WorkOrder" history={history} onNew={() => startNew('WorkOrder')} onOpen={openRecord} onDownload={downloadRecord} onDelete={requestDelete} />}
          {editorType && <Editor key={editorType} type={editorType} doc={doc} totals={totals} status={status} saving={saving} customers={[...history.map(h => h.data).filter(Boolean), ...KNOWN_CUSTOMERS]} ledgerEntry={ledgerEntry} onChange={changeDoc} onNew={() => startNew(editorType)} onSave={() => requestSave(editorType)} onPreview={() => setPreview({ type: editorType, doc })} onDownload={() => downloadDraft(editorType)} onMakeInvoice={() => makeInvoice(doc)} />}
          {route === 'ledger' && <Ledger bills={caBills} sellerGstin={doc.fromGstn} onSave={saveBill} onDelete={remove(setCaBills, 'cabills')} notify={notify} />}
          {route === 'online-sales' && <OnlineSales sales={onlineSales} sellerGstin={doc.fromGstn} onSave={saveSale} onDelete={remove(setRawSales, 'ecombills')} notify={notify} />}
          {route === 'letter-pad' && <LetterPad />}
          {route === 'defective-tags' && <DefectiveTags />}
          {route === 'store-letter' && <StoreLetter notify={notify} />}
          {(route === 'rate-card' || rateCard) && <RateCard key={route} card={rateCard} rates={rates} onSave={saveRate} onDelete={remove(setRates, 'rates')} notify={notify} />}
          {route === 'attendance' && <Attendance notify={notify} />}
          {route === 'business' && <Settings doc={doc} onChange={changeDoc} notify={notify} />}
        </div>
      </main>

      {preview && <PdfPreview {...preview} onDownload={() => download(preview.type, preview.doc)} onClose={() => setPreview(null)} />}
      {savedDialog && <SavedDialog {...savedDialog} onDownload={() => download(savedDialog.type, savedDialog.doc)} onShare={() => share(savedDialog.type, savedDialog.doc)} onNew={() => { setSavedDialog(null); startNew(savedDialog.type); }} onClose={() => setSavedDialog(null)} />}
      {confirm && <Confirm {...confirm} onClose={() => setConfirm(null)} />}
      <div className="toast-area" role="status">{toast && <p key={toast.key} className={`toast toast-${toast.tone}`}>{toast.text}</p>}</div>
    </div>
  );
}

const canShareFiles = () => {
  try { return Boolean(navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })); } catch { return false; }
};

function SavedDialog({ type, doc, total, onDownload, onShare, onNew, onClose }) {
  const word = DOC_TYPES[type].title;
  const text = `Hello ${doc.customerName},\n\n${word} ${doc.invoiceNo} from ${BUSINESS.displayName}.\nTotal: ${money(total)}${type === 'Quotation' && doc.validUntil ? `\nValid until: ${doc.validUntil}` : ''}`;
  const phone = String(doc.mobileNo || '').replace(/\D/g, '');
  const whatsapp = `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(text)}`;
  const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(doc.customerEmail || '')}&su=${encodeURIComponent(`${word} ${doc.invoiceNo}`)}&body=${encodeURIComponent(text)}`;
  return (
    <Modal title={`${word} ${doc.invoiceNo} saved`} onClose={onClose}
      footer={<><Button icon={Plus} onClick={onNew}>{`New ${word.toLowerCase()}`}</Button><Button onClick={onClose}>Done</Button></>}>
      <p>{doc.customerName}, <strong>{money(total)}</strong></p>
      <div className="send">
        <Button variant="primary" icon={Download} onClick={onDownload}>Download PDF</Button>
        {canShareFiles() && <Button icon={Share2} onClick={onShare}>Share PDF</Button>}
        <Button icon={MessageCircle} href={whatsapp} target="_blank" rel="noreferrer">WhatsApp message</Button>
        <Button icon={Mail} href={gmail} target="_blank" rel="noreferrer">Gmail message</Button>
      </div>
      <p className="muted small">WhatsApp and Gmail open with the message written. Attach the downloaded PDF before you send it.</p>
    </Modal>
  );
}
