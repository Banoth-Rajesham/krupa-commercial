import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, ClipboardList, Download, FileText, House, LogOut, Mail, Menu, MessageCircle, Plus, Settings as SettingsIcon, Share2, ShoppingBag, X } from 'lucide-react';
import { BUSINESS, DEFAULT_DETAILS, FIRST_INVOICE_NO, FIRST_WORK_ORDER_NO, KNOWN_CUSTOMERS } from './business';
import { apiRequest, jsonRequest } from './api';
import { blankDocument, documentTotals, money, monthOf, nextInvoiceNo, normaliseOnlineSale, removeCustomerAddressGstin, sameDocument } from './lib/gst';
import { buildPdf, pdfName, saveFile } from './lib/files';
import { Button, Confirm, Modal } from './components/ui';
import PdfPreview from './components/PdfPreview';
import Home from './views/Home';
import Documents from './views/Documents';
import Editor from './views/Editor';
import Ledger from './views/Ledger';
import OnlineSales from './views/OnlineSales';
import Settings from './views/Settings';
import Login from './views/Login';

const NAV = [
  { key: 'home', label: 'Home', icon: House },
  { key: 'invoices', label: 'Invoices', icon: FileText },
  { key: 'work-orders', label: 'Work orders', icon: ClipboardList },
  { key: 'ledger', label: 'CA ledger', icon: BookOpenText },
  { key: 'online-sales', label: 'Online sales', icon: ShoppingBag },
  { key: 'business', label: 'Settings', icon: SettingsIcon },
];
const EDITORS = { invoice: 'GST', 'work-order': 'WorkOrder' };
const PARENT = { invoice: 'invoices', 'work-order': 'work-orders' };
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
  const [toast, setToast] = useState(null);
  const docRef = useRef(doc);
  const menuButton = useRef(null);

  const notify = useCallback((text, tone = 'info') => setToast({ text, tone, key: Date.now() }), []);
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
      const [historyData, billData, salesData, draft] = await Promise.all(['history', 'cabills', 'ecombills', 'draft'].map(p => apiRequest(p)));
      setHistory(historyData);
      setCaBills(billData);
      setRawSales(salesData);
      const local = docRef.current;
      if (Array.isArray(draft?.items)) {
        // Keep whichever copy was edited last, so work done offline is not lost.
        if (!local.editedAt || (draft.editedAt || 0) > local.editedAt) setDoc(cleanDraft(draft));
      } else if (!local.editedAt && !local.customerName) {
        const numbers = [...historyData.map(h => h.id), ...billData.filter(b => b.type === 'Sales').map(b => b.invoiceNo)];
        setDoc(d => ({ ...d, invoiceNo: nextInvoiceNo(numbers, d.invoiceNo) }));
      }
      setApi({ status: 'connected', error: '' });
    } catch (error) {
      setApi({ status: error.status === 401 ? 'signed-out' : 'error', error: error.message });
    }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the requests finish
  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { writeLocal('ecom_bills', rawSales); }, [rawSales]);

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

  const editorType = EDITORS[route];
  const isSaved = type => sameDocument(history.find(h => h.type === type && h.id === doc.invoiceNo)?.data, doc);
  const hasContent = Boolean(doc.customerName || doc.items.some(i => i.description || Number(i.unitCost)));
  const unsaved = hasContent && !isSaved('GST') && !isSaved('WorkOrder');

  // Runs the action straight away, or asks first when it would throw away an unsaved draft.
  const guardDraft = action => {
    if (!unsaved) { action(); return; }
    setConfirm({ title: 'Discard the unsaved draft?', message: `${doc.invoiceNo || 'The draft'} for ${doc.customerName || 'an unnamed customer'} has changes that are not saved.`, action: 'Discard draft', danger: true, onConfirm: action });
  };

  const startNew = type => guardDraft(() => {
    const details = Object.fromEntries(Object.keys(DEFAULT_DETAILS).map(k => [k, doc[k] ?? DEFAULT_DETAILS[k]]));
    const numbers = [...history.map(h => h.id), ...caBills.filter(b => b.type === 'Sales').map(b => b.invoiceNo)];
    // Invoices and work orders can use different number series, so continue from the last one of the same kind.
    const last = history.find(h => h.type === type)?.id || (type === 'GST' ? FIRST_INVOICE_NO : FIRST_WORK_ORDER_NO);
    setDoc({ ...blankDocument(details, nextInvoiceNo(numbers, last)), editedAt: Date.now() });
    go(type === 'GST' ? 'invoice' : 'work-order');
  });

  const openRecord = record => {
    const target = record.type === 'GST' ? 'invoice' : 'work-order';
    if (sameDocument(record.data, doc)) { go(target); return; }
    guardDraft(() => { setDoc({ ...cleanDraft(record.data), editedAt: Date.now() }); go(target); });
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
  const saveSale = upsert(setRawSales, 'ecombills');

  const ledgerEntry = caBills.find(b => b.type === 'Sales' && b.invoiceNo === doc.invoiceNo);

  const saveDocument = async type => {
    setSaving(true);
    const snapshot = doc;
    try {
      if (type === 'GST' || snapshot.addToLedger !== false) {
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
      setSavedDialog({ type, doc: snapshot, total: totals.total });
    } catch (error) {
      notify(`Not saved. ${error.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestSave = type => {
    const exists = history.some(h => h.type === type && h.id === doc.invoiceNo) || ledgerEntry;
    if (exists && !isSaved(type)) {
      setConfirm({
        title: `Replace ${doc.invoiceNo}?`, action: 'Replace saved copy',
        message: `${doc.invoiceNo} is already in your records${ledgerEntry ? ` for ${ledgerEntry.name}` : ''}. Saving updates the saved copy${type === 'GST' || doc.addToLedger !== false ? ' and its CA ledger entry' : ''}. For a different job, change the invoice number first.`,
        onConfirm: () => saveDocument(type),
      });
    } else saveDocument(type);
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
    if (done && !isSaved(type)) notify(`PDF downloaded. ${doc.invoiceNo} is not saved yet, so it is not in your records or the CA ledger.`);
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

  const current = PARENT[route] || route;
  const drawerHidden = !menuOpen;
  const closeMenu = () => { setMenuOpen(false); menuButton.current?.focus(); };
  const status = editorType && isSaved(editorType) ? { text: 'Saved', tone: 'saved' } : { text: 'Not saved yet', tone: 'draft' };

  const signOut = async () => {
    await apiRequest('logout', { method: 'POST' }).catch(() => {});
    window.location.reload();
  };
  const nav = (
    <nav aria-label="Main">
      {NAV.map(({ key, label, icon }) => {
        const Icon = icon;
        return (
          <a key={key} href={`#${key}`} aria-current={current === key ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
            <Icon size={20} aria-hidden="true" /> {label}
          </a>
        );
      })}
      {import.meta.env.PROD && <button type="button" onClick={signOut}><LogOut size={20} aria-hidden="true" /> Sign out</button>}
    </nav>
  );
  if (api.status === 'signed-out') return <Login />;

  const brand = <a className="brand" href="#home"><span aria-hidden="true">KE</span>{BUSINESS.displayName}</a>;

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

          {route === 'home' && <Home history={history} caBills={caBills} onlineSales={onlineSales} draftOpen={unsaved} invoiceNo={doc.invoiceNo} loading={api.status === 'checking'} onNew={() => startNew('GST')} onOpen={openRecord} onDownload={downloadRecord} />}
          {route === 'invoices' && <Documents key="GST" type="GST" history={history} onNew={() => startNew('GST')} onOpen={openRecord} onDownload={downloadRecord} />}
          {route === 'work-orders' && <Documents key="WO" type="WorkOrder" history={history} onNew={() => startNew('WorkOrder')} onOpen={openRecord} onDownload={downloadRecord} />}
          {editorType && <Editor key={editorType} type={editorType} doc={doc} totals={totals} status={status} saving={saving} customers={[...history.map(h => h.data).filter(Boolean), ...KNOWN_CUSTOMERS]} ledgerEntry={ledgerEntry} onChange={changeDoc} onNew={() => startNew(editorType)} onSave={() => requestSave(editorType)} onPreview={() => setPreview({ type: editorType, doc })} onDownload={() => downloadDraft(editorType)} />}
          {route === 'ledger' && <Ledger bills={caBills} sellerGstin={doc.fromGstn} onSave={saveBill} onDelete={remove(setCaBills, 'cabills')} notify={notify} />}
          {route === 'online-sales' && <OnlineSales sales={onlineSales} sellerGstin={doc.fromGstn} onSave={saveSale} onDelete={remove(setRawSales, 'ecombills')} notify={notify} />}
          {route === 'business' && <Settings doc={doc} onChange={changeDoc} />}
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
  const word = type === 'GST' ? 'Invoice' : 'Work order';
  const text = `Hello ${doc.customerName},\n\n${word} ${doc.invoiceNo} from ${BUSINESS.displayName}.\nTotal: ${money(total)}`;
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
