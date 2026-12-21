import React, { useState, useEffect } from 'react';
import { 
  FileText, ClipboardList, Send, Download, Plus, Trash2, Home, 
  Search, X, Receipt, TrendingUp, FileSpreadsheet, DownloadCloud,
  ChevronRight, Calendar as CalendarIcon, Save, Menu, Eye, ShoppingBag, Printer, UploadCloud
} from 'lucide-react';
import './index.css';
import { apiRequest, jsonRequest } from './api';

import * as pdfjsLib from 'pdfjs-dist';
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
import Tesseract from 'tesseract.js';

// Importing from the new separate folders
import { generateGSTInvoice } from './generators/GSTInvoice';
import { generateWorkOrder } from './generators/WorkOrder';

const removeCustomerAddressGstin = address =>
  String(address || '').replace(/(?:^|\n)\s*GSTI?N\s*(?:No\.?)?\s*:.*$/i, '').trim();

// Typewriter animation component
const TypewriterText = ({ text, style, speed = 55 }) => {
  const [displayed, setDisplayed] = useState('');
  const [showCursor, setShowCursor] = useState(true);

  useEffect(() => {
    let i = 0;
    let cursorTimeout;
    const interval = setInterval(() => {
      if (i < text.length) {
        setDisplayed(text.slice(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
        cursorTimeout = setTimeout(() => setShowCursor(false), 800);
      }
    }, speed);
    return () => {
      clearInterval(interval);
      clearTimeout(cursorTimeout);
    };
  }, [text, speed]);

  return (
    <span style={style}>
      {displayed}
      {showCursor && <span style={{ borderRight: '3px solid currentColor', marginLeft: '2px', animation: 'blink 0.7s step-end infinite' }}></span>}
    </span>
  );
};

const CAFilingView = ({ bills, setBills, onPreview, onApiError, onApiSuccess }) => {
  const [activeSubTab, setActiveSubTab] = useState('Sales');
  const [newBill, setNewBill] = useState({
    month: 'Apr-26',
    gstin: '',
    name: '',
    invoiceNo: '',
    date: '2026-04-22',
    hsn: '',
    rate: '18',
    taxableValue: ''
  });

  const addBill = async () => {
    if (!newBill.name || !newBill.taxableValue) return;
    const taxable = parseFloat(newBill.taxableValue) || 0;
    const rate = parseFloat(newBill.rate) / 100;
    const gst = taxable * rate;
    const total = taxable + gst;

    const billEntry = {
      ...newBill,
      id: Date.now().toString(),
      type: activeSubTab,
      cgst: gst / 2,
      sgst: gst / 2,
      igst: 0,
      totalValue: total
    };

    try {
      const savedBill = await apiRequest('cabills', jsonRequest('POST', billEntry));
      setBills(currentBills => currentBills.some(bill => bill.id === savedBill.id)
        ? currentBills
        : [...currentBills, savedBill]);
      setNewBill(current => ({ ...current, gstin: '', name: '', invoiceNo: '', taxableValue: '' }));
      onApiSuccess();
    } catch (error) {
      onApiError(error);
    }
  };

  const deleteBill = async (id) => {
    if (window.confirm("Are you sure you want to completely delete this entry from the Database and CA Filing?")) {
      try {
        await apiRequest(`cabills/${encodeURIComponent(id)}`, { method: 'DELETE' });
        setBills(currentBills => currentBills.filter(bill => bill.id !== id));
        onApiSuccess();
      } catch (error) {
        onApiError(error);
      }
    }
  };

  const exportToExcel = () => {
    if (bills.length === 0) return;

    const purchaseBills = bills.filter(b => b.type === 'Purchase');
    const salesBills = bills.filter(b => b.type === 'Sales');

    const headers = ["S.No", "Month", "GSTIN", "Name", "Invoice No", "Date", "HSN", "Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Total Value"];
    
    let html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <!--[if gte mso 9]>
        <xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>CA Filing</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml>
        <![endif]-->
        <style>
          td { text-align: center; vertical-align: middle; padding: 5px; border: 0.5pt solid #000; }
          .title-row { background-color: #ffff00; font-weight: bold; font-size: 14pt; }
          .header-row { background-color: #92d050; font-weight: bold; color: black; }
        </style>
      </head>
      <body>
        <table border="1" style="border-collapse: collapse; table-layout: auto;">
          <tr><td colspan="13" class="title-row">PURCHASE BILLS</td></tr>
          <tr class="header-row">
            ${headers.map(h => `<td>${h}</td>`).join('')}
          </tr>
          ${purchaseBills.map((b, i) => `
            <tr>
              <td>${i + 1}</td><td>${b.month}</td><td>${b.gstin}</td><td>${b.name}</td><td>${b.invoiceNo}</td><td>${b.date}</td><td>${b.hsn}</td><td>${b.rate}</td><td>${b.taxableValue}</td><td>${b.igst}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.totalValue.toFixed(2)}</td>
            </tr>
          `).join('')}
          <tr><td colspan="13" style="border: none; height: 20px;"></td></tr>
          <tr><td colspan="13" class="title-row">SALES BILLS</td></tr>
          <tr class="header-row">
            ${headers.map(h => `<td>${h}</td>`).join('')}
          </tr>
          ${salesBills.map((b, i) => `
            <tr>
              <td>${i + 1}</td><td>${b.month}</td><td>${b.gstin}</td><td>${b.name}</td><td>${b.invoiceNo}</td><td>${b.date}</td><td>${b.hsn}</td><td>${b.rate}</td><td>${b.taxableValue}</td><td>${b.igst}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.totalValue.toFixed(2)}</td>
            </tr>
          `).join('')}
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `CA_Filing_Master_Report_${new Date().toLocaleDateString()}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const currentBills = bills.filter(b => b.type === activeSubTab);

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2.5rem', gap: '1.5rem' }}>
        <div style={{ minWidth: '280px' }}>
          <h1 className="title" style={{ fontSize: '2.5rem', background: 'linear-gradient(to right, #fff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            <TypewriterText text="CA Filing Ledger" style={{ background: 'linear-gradient(to right, #fff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }} />
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>Generate structured Excel reports for your Tax Auditor.</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <button className="btn" onClick={onPreview} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'rgba(255,255,255,0.1)' }}>
            <Eye size={20} /> Preview Report
          </button>
          <button className="btn" onClick={exportToExcel} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'linear-gradient(to right, #10b981, #059669)' }}>
            <DownloadCloud size={20} /> Export Master Excel (All Data)
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', overflowX: 'auto', paddingBottom: '0.5rem' }} className="custom-scroll">
        {['Sales', 'Purchase'].map(tab => (
          <button 
            key={tab}
            onClick={() => setActiveSubTab(tab)}
            style={{ 
              padding: '0.75rem 2rem', 
              borderRadius: '12px', 
              border: 'none',
              background: activeSubTab === tab ? 'var(--primary)' : 'rgba(255,255,255,0.05)',
              color: activeSubTab === tab ? 'white' : 'var(--text-muted)',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.3s',
              whiteSpace: 'nowrap'
            }}
          >
            {tab} Bills
          </button>
        ))}
      </div>

      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem' }}>Add New {activeSubTab} Entry</h3>
        <div className="grid grid-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
          <input className="input" placeholder="GSTIN Of Supplier" value={newBill.gstin} onChange={e => setNewBill({...newBill, gstin: e.target.value})} />
          <input className="input" placeholder="Name Of Supplier" value={newBill.name} onChange={e => setNewBill({...newBill, name: e.target.value})} />
          <input className="input" placeholder="Invoice Number" value={newBill.invoiceNo} onChange={e => setNewBill({...newBill, invoiceNo: e.target.value})} />
          <input className="input" placeholder="Taxable Value" type="number" value={newBill.taxableValue} onChange={e => setNewBill({...newBill, taxableValue: e.target.value})} />
        </div>
        <button className="btn" onClick={addBill} style={{ marginTop: '1.5rem', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem' }}>
          <Plus size={20} /> Add to Ledger
        </button>
      </div>

      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>S.No</th>
                <th>Name of Supplier</th>
                <th>GSTIN Of Supplier</th>
                <th>Invoice Number</th>
                <th>Taxable Value</th>
                <th>CGST (9%)</th>
                <th>SGST (9%)</th>
                <th>Invoice Value</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {currentBills.length === 0 ? (
                <tr><td colSpan="9" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No entries found for this category.</td></tr>
              ) : (
                currentBills.map((bill, index) => (
                  <tr key={bill.id}>
                    <td>{index + 1}</td>
                    <td style={{ fontWeight: 600 }}>{bill.name}</td>
                    <td style={{ fontSize: '0.8rem' }}>{bill.gstin || 'N/A'}</td>
                    <td>{bill.invoiceNo}</td>
                    <td>₹{parseFloat(bill.taxableValue).toLocaleString()}</td>
                    <td style={{ color: '#a78bfa' }}>₹{bill.cgst.toFixed(2)}</td>
                    <td style={{ color: '#a78bfa' }}>₹{bill.sgst.toFixed(2)}</td>
                    <td style={{ fontWeight: 700, color: '#10b981' }}>₹{bill.totalValue.toLocaleString()}</td>
                    <td>
                      <button title="Delete from DB" onClick={() => deleteBill(bill.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Trash2 size={16} /> Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

const EComFilingView = ({ bills, setBills, onPreview, onApiError, onApiSuccess }) => {
  const [platform, setPlatform] = useState('Flipkart');
  const [newBill, setNewBill] = useState({
    beneficiaryName: '',
    monthOfSupply: '2026-04-22',
    buyerInvoiceId: '',
    orderId: '',
    hsnCode: '',
    quantity: '1.0',
    usualPrice: '',
    rate: '18.0',
    state: ''
  });

  const addBill = async () => {
    if (!newBill.beneficiaryName || !newBill.usualPrice) return;
    const price = parseFloat(newBill.usualPrice) || 0;
    const rate = parseFloat(newBill.rate) / 100;
    const gst = price * rate;
    const entry = {
      ...newBill,
      id: Date.now().toString(),
      platform,
      cgst: gst / 2,
      sgst: gst / 2,
      igst: gst,
      total: price + gst
    };
    try {
      const savedBill = await apiRequest('ecombills', jsonRequest('POST', entry));
      setBills(currentBills => currentBills.some(bill => bill.id === savedBill.id)
        ? currentBills
        : [...currentBills, savedBill]);
      setNewBill(current => ({ ...current, beneficiaryName: '', buyerInvoiceId: '', orderId: '', usualPrice: '', state: '' }));
      onApiSuccess();
    } catch (error) {
      onApiError(error);
    }
  };

  const deleteBill = async (id) => {
    try {
      await apiRequest(`ecombills/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setBills(currentBills => currentBills.filter(bill => bill.id !== id));
      onApiSuccess();
    } catch (error) {
      onApiError(error);
    }
  };

  const exportFlipkart = () => {
    const flipkartBills = bills.filter(b => b.platform === 'Flipkart');
    if (flipkartBills.length === 0) return;
    const headers = ["Beneficiary Name", "Month of supply", "Buyer Invoice ID", "Order ID", "HSN Code", "Item Quantity", "Usual Price", "Rate", "CGST Amount", "SGST Amount (Or UTGST as applicable)", "IGST Amount", "Customer's Delivery State"];
    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>td { text-align: center; vertical-align: middle; padding: 5px; border: 0.5pt solid #000; }.header-row { background-color: #d9e9f3; font-weight: bold; }</style></head><body><table border="1" style="border-collapse: collapse;"><tr class="header-row">${headers.map(h => `<td>${h}</td>`).join('')}</tr>${flipkartBills.map(b => `<tr><td>${b.beneficiaryName}</td><td>${b.monthOfSupply}</td><td>${b.buyerInvoiceId}</td><td>${b.orderId}</td><td>${b.hsnCode}</td><td>${b.quantity}</td><td>${b.usualPrice}</td><td>${b.rate}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.igst.toFixed(2)}</td><td>${b.state}</td></tr>`).join('')}</table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Flipkart_Filing_${new Date().toLocaleDateString()}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
      {/* HEADER - matches CA Filing exactly */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2.5rem', gap: '1.5rem' }}>
        <div style={{ minWidth: '280px' }}>
          <h1 className="title" style={{ fontSize: '2.5rem', background: 'linear-gradient(to right, #fff, #60a5fa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            <TypewriterText key={platform} text={`${platform} Filing Ledger`} style={{ background: 'linear-gradient(to right, #fff, #60a5fa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }} />
          </h1>
          <p style={{ color: 'var(--text-muted)' }}>Manage your {platform} marketplace sales reports for tax filing.</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <button className="btn" onClick={onPreview} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'rgba(255,255,255,0.1)' }}>
            <Eye size={20} /> Preview Report
          </button>
          <button className="btn" onClick={exportFlipkart} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: 'linear-gradient(to right, #10b981, #059669)' }}>
            <DownloadCloud size={20} /> Export {platform} Excel (All Data)
          </button>
        </div>
      </div>

      {/* PLATFORM TABS - same style as CA Filing */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
        {['Flipkart', 'Amazon'].map(tab => (
          <button
            key={tab}
            onClick={() => setPlatform(tab)}
            style={{
              padding: '0.75rem 2rem',
              borderRadius: '12px',
              border: 'none',
              background: platform === tab ? 'var(--primary)' : 'rgba(255,255,255,0.05)',
              color: platform === tab ? 'white' : 'var(--text-muted)',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.3s',
              fontFamily: 'inherit',
              fontSize: '0.9rem'
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ADD FORM */}
      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <h3 style={{ marginBottom: '1rem', fontSize: '1rem' }}>Add New {platform} Sale</h3>
        <div className="grid grid-4" style={{ gap: '1rem' }}>
          <input className="input" placeholder="Beneficiary Name" value={newBill.beneficiaryName} onChange={e => setNewBill({...newBill, beneficiaryName: e.target.value})} />
          <input className="input" placeholder="Buyer Invoice ID" value={newBill.buyerInvoiceId} onChange={e => setNewBill({...newBill, buyerInvoiceId: e.target.value})} />
          <input className="input" placeholder="Order ID" value={newBill.orderId} onChange={e => setNewBill({...newBill, orderId: e.target.value})} />
          <input className="input" placeholder="Usual Price" type="number" value={newBill.usualPrice} onChange={e => setNewBill({...newBill, usualPrice: e.target.value})} />
          <input className="input" placeholder="Delivery State" value={newBill.state} onChange={e => setNewBill({...newBill, state: e.target.value})} />
          <input className="input" placeholder="HSN Code" value={newBill.hsnCode} onChange={e => setNewBill({...newBill, hsnCode: e.target.value})} />
        </div>
        <button className="btn" onClick={addBill} style={{ marginTop: '1rem', width: '100%', background: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
          <Plus size={18} /> Add to {platform} Ledger
        </button>
      </div>

      {/* LEDGER TABLE */}
      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr style={{ background: 'rgba(59, 130, 246, 0.12)' }}>
                <th>S.No</th>
                <th>Beneficiary Name</th>
                <th>Buyer Invoice ID</th>
                <th>Order ID</th>
                <th>Usual Price</th>
                <th>Delivery State</th>
                <th>CGST</th>
                <th>SGST</th>
                <th>IGST</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {bills.filter(b => b.platform === platform).length === 0 ? (
                <tr><td colSpan="10" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No {platform} entries found. Add your first sale above.</td></tr>
              ) : (
                bills.filter(b => b.platform === platform).map((bill, index) => (
                  <tr key={bill.id}>
                    <td>{index + 1}</td>
                    <td style={{ fontWeight: 600 }}>{bill.beneficiaryName}</td>
                    <td>{bill.buyerInvoiceId}</td>
                    <td>{bill.orderId}</td>
                    <td>₹{bill.usualPrice}</td>
                    <td>{bill.state}</td>
                    <td style={{ color: '#60a5fa' }}>₹{bill.cgst.toFixed(2)}</td>
                    <td style={{ color: '#60a5fa' }}>₹{bill.sgst.toFixed(2)}</td>
                    <td style={{ color: '#3b82f6', fontWeight: 700 }}>₹{bill.igst.toFixed(2)}</td>
                    <td><button onClick={() => deleteBill(bill.id)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer' }}><Trash2 size={16}/></button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

function App() {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('activeTab') || 'Dashboard');
  const [generatorType, setGeneratorType] = useState(() => localStorage.getItem('generatorType') || 'GST');
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [history, setHistory] = useState([]);
  const [apiStatus, setApiStatus] = useState('checking');
  const [apiError, setApiError] = useState('');
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isEcomPreviewOpen, setIsEcomPreviewOpen] = useState(false);
  const [caBills, setCaBills] = useState([]);
  const [ecomBills, setEcomBills] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('ecom_bills') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (error) {
      console.error('Unable to load saved e-commerce bills:', error);
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('ecom_bills', JSON.stringify(ecomBills));
  }, [ecomBills]);

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    const handleResize = () => {
      if (window.innerWidth > 1024) {
        setIsSidebarOpen(true);
      } else {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => {
      clearInterval(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const today = new Date();
  const dateStr = `${String(today.getDate()).padStart(2,'0')}-${String(today.getMonth()+1).padStart(2,'0')}-${today.getFullYear()}`;

  const [invoiceData, setInvoiceData] = useState(() => {
    const saved = localStorage.getItem('invoice_draft');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.items)) {
          return {
            ...parsed,
            customerAddress: removeCustomerAddressGstin(parsed.customerAddress),
          };
        }
      } catch (error) {
        console.error('Unable to load saved invoice draft:', error);
      }
    }
    return {
      invoiceNo: 'KE0034',
      customerName: 'BLUE STAR LIMITED',
      customerAddress: 'Ashoka Raghupati Chambers, No 1-10-60-64\n4th Floor, S P Road, Begumpet,\nHyderabad,, Telangana- 500016 India\nState: TELANGANA Code: 36',
    mobileNo: '',
    date: dateStr,
    customerGstn: '36AAACB4487D1ZT',
    brandComplaintNo: '',
    customerEmail: '',
    fromPhone: '7674902277, 9182874261',
    fromEmail: 'Krupaenterprisess777@gmail.com',
    fromGstn: '36MUHPS6665J1ZK',
    acNo: '770305500037',
    ifsc: 'ICIC0007703',
    bankHolder: 'Krupa Enterprises',
    notes: 'Payment is due within 30 days.',
    workOrderNo: '3001218419',
    woDate: dateStr,
    items: [
      { siNo: '1', description: 'BSL_LAB_MAT_AMC Service\nLabour&Material-AMC (Downloaded) SAC Code: 995469 Contract Type: RPC Period: 01.01.2026 To 31.03.2026', hsn: '', qty: 1, uom: 'AU', unitCost: 158492.53, gstRate: 18 }
    ]
    };
  });

  useEffect(() => {
    let cancelled = false;
    const loadBackendData = async () => {
      try {
        const health = await apiRequest('health');
        if (health.database !== 'connected') {
          throw new Error('The database is disconnected. Check the backend MongoDB configuration.');
        }

        const [historyData, caBillData, ecomBillData, draftData] = await Promise.all([
          apiRequest('history'),
          apiRequest('cabills'),
          apiRequest('ecombills'),
          apiRequest('draft'),
        ]);
        if (cancelled) return;

        if (Array.isArray(historyData)) setHistory(historyData);
        if (Array.isArray(caBillData)) setCaBills(caBillData);
        if (Array.isArray(ecomBillData)) setEcomBills(ecomBillData);
        if (draftData && typeof draftData === 'object' && Array.isArray(draftData.items)) {
          setInvoiceData({
            ...draftData,
            customerAddress: removeCustomerAddressGstin(draftData.customerAddress),
          });
        }
        setApiStatus('connected');
        setApiError('');
      } catch (error) {
        if (cancelled) return;
        setApiStatus('error');
        setApiError(error.message);
      } finally {
        if (!cancelled) setDraftLoaded(true);
      }
    };

    loadBackendData();
    return () => {
      cancelled = true;
    };
  }, []);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadedPdfText, setUploadedPdfText] = useState(null);

  const handlePdfUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setIsUploading(true);
    try {
      if (file.type.startsWith('image/')) {
        const result = await Tesseract.recognize(file, 'eng');
        setUploadedPdfText(result.data.text);
      } else if (file.type === 'application/pdf') {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          fullText += textContent.items.map(item => item.str).join(' ') + '\n';
        }
        
        if (fullText.trim().length < 20) {
          alert("Warning: This PDF seems to be a scanned image with no actual text. For best results, please take a screenshot and upload it as an Image (JPG/PNG) instead.");
        }
        setUploadedPdfText(fullText);
      } else {
        alert("Please upload a PDF or an Image.");
      }
    } catch (err) {
      console.error('Error parsing file:', err);
      alert("There was an error reading the file. See console for details.");
    } finally {
      setIsUploading(false);
      e.target.value = null;
    }
  };

  const handleExtractAndFill = () => {
    if (!uploadedPdfText) return;
    const text = uploadedPdfText;
    const updates = {};
    
    const invMatch = text.match(/Invoice\s*No\.?\s*([A-Z0-9-]+)/i);
    if (invMatch) updates.invoiceNo = invMatch[1].trim();
    
    const customerMatch = text.match(/To\.?Customer\s*:\s*(.*?)(?=Address:|Mobile\s*No|Date:|GSTI?N|Email)/i);
    if (customerMatch) updates.customerName = customerMatch[1].trim();
    
    const addressMatch = text.match(/Address:\s*(.*?)(?=Mobile\s*No|Date:|GSTI?N|Email)/i);
    if (addressMatch) updates.customerAddress = removeCustomerAddressGstin(addressMatch[1]);
    
    const mobileMatch = text.match(/Mobile\s*No\s*:\s*(\d+)/i);
    if (mobileMatch) updates.mobileNo = mobileMatch[1].trim();
    
    const dateMatch = text.match(/Date:\s*([\d-]+)/i);
    if (dateMatch) updates.date = dateMatch[1].trim();
    
    const gstinMatch = text.match(/GSTI?N\s*No\.?\s*([A-Z0-9]{15})/i);
    if (gstinMatch) updates.customerGstn = gstinMatch[1].trim();

    const brandComplaintMatch = text.match(/Brand\s*complaint\s*number\s*:?\s*([A-Z0-9-]+)/i);
    if (brandComplaintMatch) updates.brandComplaintNo = brandComplaintMatch[1].trim();
    
    const emailMatch = text.match(/Email\s*:\s*([^\s]+@[^\s]+)/i);
    if (emailMatch) updates.customerEmail = emailMatch[1].trim();
    
    // Highly constrained regex to reject trailing amounts from previous rows (like '1,414.82') and tax labels
    const itemRegex = /\b([1-9][0-9]?)\s+((?:(?!CGST|SGST|IGST|Total|Invoice|\.\d{2}\s)[A-Za-z0-9\s&/.,\-+()]){2,120}?)\s+(\d{1,5})\s+([\d,.]+)\s+(?:SGST|CGST|IGST)/gi;
    const items = [];
    let match;
    while ((match = itemRegex.exec(text)) !== null) {
      items.push({
        siNo: match[1],
        description: match[2].trim(),
        qty: parseInt(match[3], 10),
        unitCost: parseFloat(match[4].replace(/,/g, '')),
        uom: 'Nos',
        hsn: '',
        gstRate: 18
      });
    }
    
    if (items.length > 0) updates.items = items;

    if (!updates.customerGstn) {
      const gstinMatches = text.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/g);
      if (gstinMatches) {
        const otherGstn = gstinMatches.find(g => g !== invoiceData.fromGstn);
        if (otherGstn) updates.customerGstn = otherGstn;
      }
    }

    if (Object.keys(updates).length > 0) {
      setInvoiceData(prev => ({ ...prev, ...updates }));
    }
    setUploadedPdfText(null); 
  };

  useEffect(() => {
    localStorage.setItem('invoice_draft', JSON.stringify(invoiceData));
  }, [invoiceData]);

  useEffect(() => {
    if (!draftLoaded || apiStatus !== 'connected') return;

    const timeout = setTimeout(() => {
      apiRequest('draft', jsonRequest('POST', invoiceData))
        .then(() => {
          setApiStatus('connected');
          setApiError('');
        })
        .catch(error => {
          setApiStatus('error');
          setApiError(error.message);
        });
    }, 500);

    return () => clearTimeout(timeout);
  }, [invoiceData, draftLoaded, apiStatus]);

  React.useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  React.useEffect(() => {
    localStorage.setItem('generatorType', generatorType);
  }, [generatorType]);

  const handleField = (field, value) => setInvoiceData(prev => ({ ...prev, [field]: value }));

  const handleItem = (index, field, value) => {
    const items = [...invoiceData.items];
    items[index] = { ...items[index], [field]: value };
    setInvoiceData(prev => ({ ...prev, items }));
  };

  const addItem = () =>
    setInvoiceData(prev => ({ 
      ...prev, 
      items: [...prev.items, { siNo: String(prev.items.length + 1), description: '', hsn: '', qty: 1, uom: 'Nos', unitCost: 0, gstRate: 18 }] 
    }));

  const removeItem = (index) =>
    setInvoiceData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));

  const grandTotal = invoiceData.items.reduce((acc, item) => {
    return acc + Number(item.qty) * Number(item.unitCost) * (1 + Number(item.gstRate) / 100);
  }, 0).toFixed(2);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  const reportApiError = (error) => {
    setApiStatus('error');
    setApiError(error.message);
  };

  const reportApiSuccess = () => {
    setApiStatus('connected');
    setApiError('');
  };

  const handlePreview = () => {
    const data = { ...invoiceData, isPreview: true };
    if (generatorType === 'GST') generateGSTInvoice(data);
    else generateWorkOrder(data);
    void recordHistory();
  };

  const handleDownload = () => {
    if (generatorType === 'GST') generateGSTInvoice(invoiceData);
    else generateWorkOrder(invoiceData);
    void recordHistory();
  };

  const handleSaveToDB = async () => {
    if (await recordHistory()) {
      alert("Saved to Database and CA Filing successfully!");
    }
  };

  const recordHistory = async () => {
    const entry = { 
      date: invoiceData.date, 
      id: invoiceData.invoiceNo, 
      type: generatorType,
      amount: Number(grandTotal),
      customerName: invoiceData.customerName
    };

    const taxableValue = invoiceData.items.reduce((acc, item) => acc + (Number(item.qty) * Number(item.unitCost)), 0);
    const cgst = invoiceData.items.reduce((acc, item) => acc + (Number(item.qty) * Number(item.unitCost) * Number(item.gstRate) / 200), 0);
    const sgst = invoiceData.items.reduce((acc, item) => acc + (Number(item.qty) * Number(item.unitCost) * Number(item.gstRate) / 200), 0);
    const monthParts = invoiceData.date.split('-');
    let monthStr = 'Apr-26';
    if (monthParts.length === 3) {
      const d = new Date(monthParts[2], parseInt(monthParts[1], 10) - 1, monthParts[0]);
      if (!isNaN(d)) {
        monthStr = d.toLocaleString('en-US', { month: 'short' }) + '-' + d.getFullYear().toString().slice(-2);
      }
    }

    const bill = {
      id: Date.now().toString() + Math.random().toString(),
      type: 'Sales',
      month: monthStr,
      gstin: invoiceData.customerGstn,
      name: invoiceData.customerName,
      invoiceNo: invoiceData.invoiceNo,
      date: invoiceData.date,
      hsn: invoiceData.items[0]?.hsn || '',
      rate: invoiceData.items[0]?.gstRate || 18,
      taxableValue: taxableValue.toFixed(2),
      cgst,
      sgst,
      igst: 0,
      totalValue: Number(grandTotal)
    };

    try {
      await apiRequest('history', jsonRequest('POST', entry));
      if (!caBills.some(existingBill => existingBill.invoiceNo === invoiceData.invoiceNo)) {
        await apiRequest('cabills', jsonRequest('POST', bill));
        setCaBills(currentBills => currentBills.some(existingBill => existingBill.invoiceNo === bill.invoiceNo)
          ? currentBills
          : [...currentBills, bill]);
      }
      setHistory(currentHistory => currentHistory.some(item => item.id === entry.id)
        ? currentHistory
        : [entry, ...currentHistory]);
      setApiStatus('connected');
      setApiError('');
      return true;
    } catch (error) {
      reportApiError(error);
      return false;
    }
  };

  const sendWhatsApp = () => {
    const msg = `Hello ${invoiceData.customerName},\n\nPlease find the ${generatorType === 'GST' ? 'Invoice' : 'Work Order'} No: ${invoiceData.invoiceNo} from KRUPA ENTERPRISES.\n\nTotal Amount: ₹ ${Number(grandTotal).toLocaleString('en-IN')}\n\nKindly check the attachment.`;
    const url = `https://wa.me/${invoiceData.mobileNo.replace(/\D/g,'')}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const sendEmail = () => {
    const subject = `${generatorType === 'GST' ? 'GST Invoice' : 'Work Order'} - ${invoiceData.invoiceNo}`;
    const mailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${invoiceData.customerEmail}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent("Please find the attached invoice.")}`;
    window.open(mailUrl, '_blank');
  };

  const totalGSTCollected = caBills
    .filter(b => b.type === 'Sales')
    .reduce((acc, bill) => acc + (Number(bill.cgst) || 0) + (Number(bill.sgst) || 0) + (Number(bill.igst) || 0), 0);

  return (
    <div className="app-container custom-scroll">
      <div 
        className={`sidebar-overlay ${isSidebarOpen && window.innerWidth <= 1024 ? 'active' : ''}`} 
        onClick={() => setIsSidebarOpen(false)}
      ></div>

      <button className="mobile-menu-btn" onClick={toggleSidebar}>
        <Menu size={24} />
      </button>

      <aside className={`sidebar ${isSidebarOpen ? 'mobile-active' : ''}`}>
        <div className="sidebar-logo">
          <div style={{ background: 'linear-gradient(135deg,var(--primary),var(--secondary))', width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Receipt size={18} color="white" />
          </div>
          <span style={{ fontWeight: 700, fontSize: '1.25rem', color: 'white' }}>GSTiVoice</span>
          {isSidebarOpen && <button onClick={toggleSidebar} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'white' }}><X size={20}/></button>}
        </div>

        <div className="sidebar-search">
          <Search size={16} />
          <input type="text" placeholder="Search..." />
        </div>

        <nav className="custom-scroll" style={{ flex: 1, overflowY: 'auto', marginBottom: '1.5rem' }}>
          <div className="menu-category">Main</div>
          <div className={`nav-item ${activeTab === 'Dashboard' ? 'active' : ''}`} onClick={() => { setActiveTab('Dashboard'); setIsSidebarOpen(false); }}>
            <Home size={20}/> Home
          </div>

          <div className="menu-category">Generator</div>
          <div className={`nav-item ${activeTab === 'Generator' && generatorType === 'GST' ? 'active' : ''}`} onClick={() => { setActiveTab('Generator'); setGeneratorType('GST'); setIsSidebarOpen(false); }}>
            <FileText size={20}/> GST Invoice
          </div>
          <div className={`nav-item ${activeTab === 'Generator' && generatorType === 'WorkOrder' ? 'active' : ''}`} onClick={() => { setActiveTab('Generator'); setGeneratorType('WorkOrder'); setIsSidebarOpen(false); }}>
            <ClipboardList size={20}/> Work Order
          </div>

          <div className="menu-category">Accounting</div>
          <button className={`nav-item ${activeTab === 'CAFiling' ? 'active' : ''}`} onClick={() => setActiveTab('CAFiling')}>
            <FileSpreadsheet size={20}/> CA Filing
          </button>
          <button className={`nav-item ${activeTab === 'EComFiling' ? 'active' : ''}`} onClick={() => setActiveTab('EComFiling')}>
            <ShoppingBag size={20}/> E-COM Filing
          </button>
        </nav>

        <div className="sidebar-user">
          <div className="avatar">KE</div>
          <div className="sidebar-user-info">
            <strong>Krupa Enterprises</strong>
            <span>Admin Control</span>
          </div>
        </div>
      </aside>

      <main className="custom-scroll">
        {apiStatus === 'error' && (
          <div role="alert" style={{ position: 'relative', zIndex: 2, margin: '1rem auto', maxWidth: '1200px', padding: '1rem', borderRadius: '12px', border: '1px solid rgba(248,113,113,0.5)', background: 'rgba(127,29,29,0.35)', color: '#fecaca' }}>
            <strong>Backend unavailable:</strong> {apiError}
          </div>
        )}
        {/* ANIMATED MESH GRADIENT BACKGROUND */}
        <div className="mesh-gradient-container">
          <div className="mesh-blob blob-1"></div>
          <div className="mesh-blob blob-2"></div>
          <div className="mesh-blob blob-3"></div>
          <div className="mesh-blob blob-4"></div>
        </div>
        <div style={{ 
          position: 'absolute', 
          top: 0, left: 0, right: 0, bottom: 0, 
          background: 'rgba(10, 10, 15, 0.2)', 
          backdropFilter: 'blur(100px)', 
          zIndex: 0 
        }}></div>
        <div style={{ position: 'absolute', top: '-10%', right: '-10%', width: '40%', height: '40%', background: 'radial-gradient(circle, rgba(138,43,226,0.15) 0%, transparent 70%)', zIndex: 0, pointerEvents: 'none' }}></div>
        <div style={{ position: 'absolute', bottom: '10%', left: '10%', width: '30%', height: '30%', background: 'radial-gradient(circle, rgba(0,240,255,0.1) 0%, transparent 70%)', zIndex: 0, pointerEvents: 'none' }}></div>

        {/* MOTION FIREBALLS */}
        {activeTab === 'Dashboard' && (
          <>
            <div className="fireball fire-1"></div>
            <div className="fireball fire-2"></div>
            <div className="fireball fire-3"></div>
          </>
        )}

        {activeTab === 'Dashboard' && (
          <div style={{ maxWidth: '1200px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: '2.5rem', gap: '1.5rem' }}>
              <div>
                <h1 className="title" style={{ fontSize: '2.5rem', marginBottom: '0.5rem', background: 'linear-gradient(to right, #fff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                <TypewriterText text="Business Overview" style={{ background: 'linear-gradient(to right, #fff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }} speed={60} />
              </h1>
                <p style={{ color: 'var(--text-muted)' }}>Welcome back, Krupa Enterprises Control Center.</p>
              </div>
              <div className="glass-panel" style={{ padding: '0.75rem 1.5rem', borderRadius: '50px', border: '1px solid rgba(138,43,226,0.3)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: apiStatus === 'connected' ? '#10b981' : '#f59e0b', boxShadow: `0 0 10px ${apiStatus === 'connected' ? '#10b981' : '#f59e0b'}` }}></div>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{apiStatus === 'connected' ? 'System Online' : apiStatus === 'checking' ? 'Connecting...' : 'Backend Offline'}</span>
              </div>
            </div>
            
            <div className="grid grid-3" style={{ marginBottom: '2.5rem', gap: '2rem' }}>
              {/* PENDULUM CLOCK WIDGET */}
              <div className="glass-panel stunning-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', minHeight: '350px', background: 'linear-gradient(160deg, rgba(30,20,50,0.9), rgba(10,8,20,0.95))' }}>
                {/* Clock body */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0 }}>
                  {/* Clock arch top */}
                  <div style={{ width: '16px', height: '16px', background: 'linear-gradient(135deg, #b8860b, #ffd700)', borderRadius: '50%', boxShadow: '0 0 8px #ffd700' }}></div>
                  {/* Clock case top border */}
                  <div style={{ width: '200px', height: '8px', background: 'linear-gradient(to right, #5a3e1b, #b8860b, #5a3e1b)', borderRadius: '4px 4px 0 0' }}></div>
                  {/* Clock face */}
                  <div style={{ position: 'relative', width: '180px', height: '180px', borderRadius: '50%', background: 'radial-gradient(circle at 30% 30%, #1a1a2e, #0d0d1a)', border: '6px solid #b8860b', boxShadow: '0 0 20px rgba(184,134,11,0.4), inset 0 0 30px rgba(0,0,0,0.5)' }}>
                    {/* Hour markers */}
                    {[...Array(12)].map((_, i) => (
                      <div key={i} style={{ position: 'absolute', top: '50%', left: '50%', width: i % 3 === 0 ? '14px' : '8px', height: i % 3 === 0 ? '3px' : '2px', background: i % 3 === 0 ? '#ffd700' : 'rgba(255,215,0,0.4)', transformOrigin: 'left center', transform: `rotate(${i * 30}deg) translateX(75px)`, marginTop: '-1px' }}></div>
                    ))}
                    {/* Hour numbers */}
                    {[12,1,2,3,4,5,6,7,8,9,10,11].map((num, i) => {
                      const angle = (i * 30 - 90) * (Math.PI / 180);
                      const r = 70;
                      return (
                        <div key={num} style={{ position: 'absolute', top: `calc(50% + ${Math.sin(angle) * r}px)`, left: `calc(50% + ${Math.cos(angle) * r}px)`, transform: 'translate(-50%,-50%)', fontSize: '0.65rem', fontWeight: 700, color: '#ffd700', fontFamily: 'Georgia, serif' }}>{num}</div>
                      );
                    })}
                    {/* Hour hand */}
                    <div style={{ position: 'absolute', bottom: '50%', left: '50%', width: '3px', height: '52px', background: 'linear-gradient(to top, #ffd700, #fff)', borderRadius: '3px', transformOrigin: 'bottom center', transform: `rotate(${(currentTime.getHours() % 12) * 30 + currentTime.getMinutes() * 0.5}deg)`, marginLeft: '-1.5px', boxShadow: '0 0 6px rgba(255,215,0,0.7)' }}></div>
                    {/* Minute hand */}
                    <div style={{ position: 'absolute', bottom: '50%', left: '50%', width: '2px', height: '70px', background: 'linear-gradient(to top, #c0c0c0, #fff)', borderRadius: '2px', transformOrigin: 'bottom center', transform: `rotate(${currentTime.getMinutes() * 6 + currentTime.getSeconds() * 0.1}deg)`, marginLeft: '-1px', boxShadow: '0 0 4px rgba(255,255,255,0.5)' }}></div>
                    {/* Second hand */}
                    <div style={{ position: 'absolute', bottom: '50%', left: '50%', width: '1px', height: '78px', background: 'linear-gradient(to top, #ff4444, #ff0000)', borderRadius: '1px', transformOrigin: 'bottom center', transform: `rotate(${currentTime.getSeconds() * 6}deg)`, marginLeft: '-0.5px', boxShadow: '0 0 6px #ff0000' }}></div>
                    {/* Center cap */}
                    <div style={{ position: 'absolute', top: '50%', left: '50%', width: '10px', height: '10px', borderRadius: '50%', background: '#ffd700', transform: 'translate(-50%,-50%)', boxShadow: '0 0 8px #ffd700', zIndex: 10 }}></div>
                  </div>
                  {/* Clock case bottom border */}
                  <div style={{ width: '200px', height: '8px', background: 'linear-gradient(to right, #5a3e1b, #b8860b, #5a3e1b)' }}></div>
                  {/* Pendulum case */}
                  <div style={{ width: '60px', height: '80px', background: 'linear-gradient(to right, #3a2810, rgba(30,20,10,0.6), #3a2810)', border: '2px solid #5a3e1b', borderTop: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', paddingTop: '8px', overflow: 'hidden', position: 'relative' }}>
                    {/* Pendulum rod + bob */}
                    <div style={{ transformOrigin: 'top center', animation: 'pendulumSwing 1.5s ease-in-out infinite', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <div style={{ width: '2px', height: '45px', background: 'linear-gradient(to bottom, #b8860b, #8b6914)' }}></div>
                      <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #ffd700, #b8860b)', boxShadow: '0 0 12px rgba(255,215,0,0.6), 2px 2px 6px rgba(0,0,0,0.4)' }}></div>
                    </div>
                  </div>
                  {/* Clock base */}
                  <div style={{ width: '220px', height: '8px', background: 'linear-gradient(to right, #5a3e1b, #b8860b, #5a3e1b)', borderRadius: '0 0 4px 4px' }}></div>
                </div>
                {/* Digital time display */}
                <div style={{ marginTop: '1.25rem', fontSize: '1.5rem', fontWeight: 900, background: 'linear-gradient(to right, #ffd700, #fff, #ffd700)', backgroundSize: '200% auto', animation: 'gradientText 3s linear infinite', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', letterSpacing: '2px', fontFamily: 'Georgia, serif' }}>
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </div>
              </div>

              {/* INTERACTIVE CALENDAR WIDGET */}
              <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                  <h3 style={{ fontSize: '1rem', color: '#a78bfa' }}>{currentTime.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }}></div>
                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Generated</span>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
                  {['S','M','T','W','T','F','S'].map((d, idx) => <div key={`${d}-${idx}`} style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>{d}</div>)}
                  {Array.from({ length: 30 }).map((_, i) => {
                    const day = i + 1;
                    const dateKey = `${String(day).padStart(2,'0')}-04-2026`;
                    const hasData = history.filter(h => h.date === dateKey);
                    return (
                      <div 
                        key={i} 
                        title={hasData.length ? hasData.map(h => `${h.type}: ${h.id}`).join('\n') : ''}
                        className={`calendar-day ${hasData.length ? 'has-data' : ''} ${day === currentTime.getDate() ? 'today' : ''}`}
                      >
                        {day}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="glass-panel stunning-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ fontSize: '1rem', color: '#a78bfa', marginBottom: '1.5rem', textTransform: 'uppercase', letterSpacing: '1px' }}>Document Analysis</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
                  <div style={{ padding: '1rem', background: 'rgba(138,43,226,0.05)', borderRadius: '16px', borderLeft: '4px solid var(--primary)' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{history.filter(h => h.type === 'GST').length}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>Total GST Invoices</div>
                  </div>
                  <div style={{ padding: '1rem', background: 'rgba(0,240,255,0.05)', borderRadius: '16px', borderLeft: '4px solid #00f0ff' }}>
                    <div style={{ fontSize: '1.75rem', fontWeight: 800 }}>{history.filter(h => h.type === 'WorkOrder').length}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>Total Work Orders</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-2" style={{ gap: '2rem' }}>
               <div className="glass-panel stunning-card" style={{ position: 'relative', overflow: 'hidden' }}>
                 <div style={{ position: 'absolute', top: 0, right: 0, width: '200px', height: '200px', background: 'var(--primary)', filter: 'blur(100px)', opacity: 0.2 }}></div>
                 <h3 style={{ marginBottom: '2rem', fontSize: '1.25rem' }}>Financial Insights</h3>
                 <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                   <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1.5rem', background: 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(16,185,129,0.02))', borderRadius: '20px', border: '1px solid rgba(16,185,129,0.2)' }}>
                      <div>
                        <div style={{ color: '#10b981', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.5rem' }}>Total GST Collected</div>
                        <div style={{ fontSize: '2.5rem', fontWeight: 900, color: '#10b981' }}>₹ {totalGSTCollected.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                      </div>
                      <div style={{ background: 'rgba(16,185,129,0.1)', padding: '1rem', borderRadius: '50%' }}>
                        <TrendingUp color="#10b981" size={40} />
                      </div>
                   </div>
                 </div>
               </div>

               <div className="glass-panel">
                 <h3 style={{ marginBottom: '1.5rem' }}>Recent Activity</h3>
                 <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {history.length === 0 ? (
                      <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>No recent activity</div>
                    ) : (
                      history.slice(0, 3).map((item, index) => (
                        <div key={item.id || index} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
                          <div style={{ background: 'rgba(138,43,226,0.1)', padding: '0.5rem', borderRadius: '8px' }}>
                            {item.type === 'GST' ? <Receipt size={16} color="var(--primary)" /> : <ClipboardList size={16} color="#00f0ff" />}
                          </div>
                          <div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{item.type === 'GST' ? 'Invoice' : 'WO'} #{item.id}</div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{item.date}</div>
                          </div>
                          <div style={{ marginLeft: 'auto', fontWeight: 700, fontSize: '0.85rem' }}>
                            {item.amount ? `₹ ${item.amount.toLocaleString('en-IN')}` : '-'}
                          </div>
                        </div>
                      ))
                    )}
                 </div>
               </div>
            </div>
          </div>
        )}

        {activeTab === 'Generator' && (
          <div style={{ maxWidth: '1000px', margin: '0 auto', position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2.5rem', gap: '1rem' }}>
              <div>
                <h1 className="title">{generatorType === 'GST' ? 'GST Invoice' : 'Work Order'}</h1>
                <p className="subtitle">Folders separated coding for clarity.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="btn" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--glass-border)' }} onClick={handlePreview}>
                  <Eye size={18} /> Preview
                </button>
                <button title="WhatsApp" onClick={sendWhatsApp} style={{ background: '#25D366', border: 'none', borderRadius: '12px', padding: '10px', cursor: 'pointer', display: 'flex' }}>
                   <img src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg" width="24" height="24" alt="WA" />
                </button>
                <button title="Gmail" onClick={sendEmail} style={{ background: '#fff', border: '1px solid #ddd', borderRadius: '12px', padding: '10px', cursor: 'pointer', display: 'flex' }}>
                   <img src="https://upload.wikimedia.org/wikipedia/commons/7/7e/Gmail_icon_%282020%29.svg" width="24" height="24" alt="Mail" />
                </button>
                <button className="btn" style={{ background: '#10b981', borderColor: '#10b981' }} onClick={handleSaveToDB}>
                  <Save size={18} /> Save to DB
                </button>
                <button className="btn" onClick={handleDownload}><Printer size={18} /> Download</button>
              </div>
            </div>

            <div className="grid grid-2" style={{ marginBottom: '2rem' }}>
              <div className="glass-panel">
                <h3 style={{ marginBottom: '1.25rem', fontSize: '1rem', color: '#a78bfa' }}>Invoice Metadata</h3>
                <div className="grid">
                  {generatorType === 'GST' ? (
                    [
                      ['Invoice No.', 'invoiceNo'], ['Date', 'date'],
                      ['Customer Name', 'customerName'], ['Customer GSTN', 'customerGstn'],
                      ['Mobile No.', 'mobileNo'], ['Brand Complaint Number', 'brandComplaintNo'],
                      ['Email', 'customerEmail'],
                    ].map(([label, field]) => (
                      <div className="form-group" key={field}>
                        <label>{label}</label>
                        <input className="input" value={invoiceData[field]} onChange={e => handleField(field, e.target.value)} />
                      </div>
                    ))
                  ) : (
                    [
                      ['Work Order No', 'workOrderNo'], ['WO Date', 'woDate'],
                      ['Invoice No', 'invoiceNo'], ['Date', 'date'],
                    ].map(([label, field]) => (
                      <div className="form-group" key={field}>
                        <label>{label}</label>
                        <input className="input" value={invoiceData[field]} onChange={e => handleField(field, e.target.value)} />
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="glass-panel">
                <h3 style={{ marginBottom: '1.25rem', fontSize: '1rem', color: '#a78bfa' }}>
                  {generatorType === 'GST' ? 'Bank Details' : 'Billing Address'}
                </h3>
                {generatorType === 'GST' ? (
                  <>
                    <div className="form-group"><label>Bank Name</label><input className="input" value={invoiceData.bankHolder} onChange={e => handleField('bankHolder', e.target.value)} /></div>
                    <div className="form-group"><label>Account No.</label><input className="input" value={invoiceData.acNo} onChange={e => handleField('acNo', e.target.value)} /></div>
                    <div className="form-group"><label>IFSC Code</label><input className="input" value={invoiceData.ifsc} onChange={e => handleField('ifsc', e.target.value)} /></div>
                    
                    <div style={{ marginTop: '1.5rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', color: '#a78bfa', fontSize: '0.9rem', fontWeight: 600 }}>Auto-fill via PDF or Image</label>
                      {!uploadedPdfText ? (
                        <label style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                          border: '2px dashed rgba(167, 139, 250, 0.4)', borderRadius: '16px', padding: '1.5rem',
                          cursor: 'pointer', background: 'rgba(138, 43, 226, 0.03)', transition: 'all 0.3s'
                        }}
                        onMouseOver={e => e.currentTarget.style.background = 'rgba(138, 43, 226, 0.08)'}
                        onMouseOut={e => e.currentTarget.style.background = 'rgba(138, 43, 226, 0.03)'}
                        >
                          <UploadCloud size={32} color="#a78bfa" style={{ marginBottom: '0.5rem' }} />
                          <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#e2e8f0' }}>{isUploading ? 'Scanning Document...' : 'Drag & drop PDF or Image'}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>or click to browse file</span>
                          <input type="file" accept="application/pdf, image/*" style={{ display: 'none' }} onChange={handlePdfUpload} disabled={isUploading} />
                        </label>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', background: 'rgba(16,185,129,0.1)', padding: '1.5rem', borderRadius: '16px', border: '1px solid rgba(16,185,129,0.3)', alignItems: 'center' }}>
                          <span style={{ color: '#10b981', fontWeight: 600 }}>Document Scanned Successfully!</span>
                          <button className="btn" onClick={handleExtractAndFill} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', background: '#10b981' }}>
                            <FileText size={18} /> Extract & Fill Data
                          </button>
                          <button onClick={() => setUploadedPdfText(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}>
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="form-group"><label>Full Address</label><textarea className="input" rows={6} value={invoiceData.customerAddress} onChange={e => handleField('customerAddress', e.target.value)} /></div>
                )}
              </div>
            </div>

            {generatorType === 'GST' && (
               <div className="glass-panel" style={{ marginBottom: '2rem' }}>
                  <h3 style={{ marginBottom: '1rem', fontSize: '1rem', color: '#a78bfa' }}>Customer Address</h3>
                  <textarea className="input" rows={3} value={invoiceData.customerAddress} onChange={e => handleField('customerAddress', e.target.value)} />
               </div>
            )}

            <div className="glass-panel">
              <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', color: '#a78bfa' }}>Grid Items</h3>
              <div className="table-wrapper">
                <table style={{ minWidth: '940px' }}>
                  <thead>
                    <tr>
                      <th style={{ width: 60, textAlign: 'center' }}>Sl#</th>
                      <th>Work Description</th>
                      <th style={{ width: 110 }}>{generatorType === 'GST' ? 'Qty' : 'Qty/UOM'}</th>
                      <th style={{ width: 140 }}>Rate (₹)</th>
                      <th style={{ width: 80 }}>GST %</th>
                      <th style={{ width: 150, textAlign: 'right' }}>Amt (₹)</th>
                      <th style={{ width: 60 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceData.items.map((item, idx) => {
                      const rowTotal = (Number(item.qty) * Number(item.unitCost) * (1 + Number(item.gstRate) / 100)).toFixed(2);
                      return (
                        <tr key={idx}>
                          <td style={{ textAlign: 'center' }}><input className="input" style={{ textAlign: 'center', padding: '0.4rem', width: '40px' }} value={item.siNo} onChange={e => handleItem(idx, 'siNo', e.target.value)} /></td>
                          <td><textarea className="input" style={{ minHeight: '60px', fontSize: '0.85rem' }} value={item.description} onChange={e => handleItem(idx, 'description', e.target.value)} /></td>
                          <td>
                            <input type="number" className="input" style={{ padding: '0.4rem' }} value={item.qty} onChange={e => handleItem(idx, 'qty', e.target.value)} />
                            {generatorType === 'WorkOrder' && <input className="input" style={{ marginTop: '5px', fontSize: '0.75rem', padding: '0.2rem' }} value={item.uom} onChange={e => handleItem(idx, 'uom', e.target.value)} />}
                          </td>
                          <td><input type="number" className="input" style={{ padding: '0.4rem' }} value={item.unitCost} onChange={e => handleItem(idx, 'unitCost', e.target.value)} /></td>
                          <td><input type="number" className="input" style={{ padding: '0.4rem' }} value={item.gstRate} onChange={e => handleItem(idx, 'gstRate', e.target.value)} /></td>
                          <td style={{ fontWeight: 700, color: '#a78bfa', textAlign: 'right' }}>₹ {Number(rowTotal).toLocaleString('en-IN', {minimumFractionDigits: 2})}</td>
                          <td><button onClick={() => removeItem(idx)} style={{ color: '#ff4d4d', background: 'none', border: 'none', cursor: 'pointer' }}><Trash2 size={16}/></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button className="btn" style={{ background: 'rgba(138,43,226,0.1)', color: 'var(--primary)', border: '1px solid var(--primary)' }} onClick={addItem}>+ New Item</button>
                <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>Total: <span style={{ color: '#a78bfa' }}>₹ {Number(grandTotal).toLocaleString('en-IN', {minimumFractionDigits: 2})}</span></div>
              </div>
            </div>
          </div>
        )}
        {activeTab === 'CAFiling' && (
          <CAFilingView 
            bills={caBills} 
            setBills={setCaBills} 
            onPreview={() => setIsPreviewOpen(true)} 
            onApiError={reportApiError}
            onApiSuccess={reportApiSuccess}
          />
        )}
        {activeTab === 'EComFiling' && (
          <EComFilingView 
            bills={ecomBills} 
            setBills={setEcomBills}
            onPreview={() => setIsEcomPreviewOpen(true)}
            onApiError={reportApiError}
            onApiSuccess={reportApiSuccess}
          />
        )}
      </main>

      {/* FLIPKART PREVIEW MODAL */}
      {isEcomPreviewOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(15px)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: window.innerWidth <= 640 ? '0.5rem' : '2rem' }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '1200px', maxHeight: '95vh', overflowY: 'auto', padding: window.innerWidth <= 640 ? '1rem' : '2rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: '1rem' }}>
              <h2 style={{ fontSize: window.innerWidth <= 640 ? '1.1rem' : '1.5rem', fontWeight: 800 }}>Flipkart Filing — Report Preview</h2>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => {
                  const flipkartBills = ecomBills.filter(b => b.platform === 'Flipkart');
                  const headers = ["Beneficiary Name", "Month of supply", "Buyer Invoice ID", "Order ID", "HSN Code", "Item Quantity", "Usual Price", "Rate", "CGST Amount", "SGST Amount (Or UTGST as applicable)", "IGST Amount", "Customer's Delivery State"];
                  let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><style>td{text-align:center;vertical-align:middle;padding:5px;border:0.5pt solid #000}.header-row{background-color:#d9e9f3;font-weight:bold}</style></head><body><table border="1" style="border-collapse:collapse"><tr class="header-row">${headers.map(h=>`<td>${h}</td>`).join('')}</tr>${flipkartBills.map(b=>`<tr><td>${b.beneficiaryName}</td><td>${b.monthOfSupply}</td><td>${b.buyerInvoiceId}</td><td>${b.orderId}</td><td>${b.hsnCode}</td><td>${b.quantity}</td><td>${b.usualPrice}</td><td>${b.rate}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.igst.toFixed(2)}</td><td>${b.state}</td></tr>`).join('')}</table></body></html>`;
                  const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
                  const link = document.createElement('a');
                  link.href = URL.createObjectURL(blob);
                  link.download = `Flipkart_Filing_${new Date().toLocaleDateString()}.xls`;
                  document.body.appendChild(link); link.click(); document.body.removeChild(link);
                }} style={{ background: '#3b82f6' }}>Download Flipkart Excel</button>
                <button className="btn" onClick={() => setIsEcomPreviewOpen(false)} style={{ background: 'rgba(255,255,255,0.1)' }}>Close Preview</button>
              </div>
            </div>
            <div style={{ background: 'white', padding: '1.5rem', borderRadius: '12px', overflowX: 'auto' }}>
              <table border="1" style={{ width: '100%', borderCollapse: 'collapse', color: 'black', fontFamily: 'Calibri, sans-serif', fontSize: '13px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#d9e9f3', fontWeight: 'bold', textAlign: 'center' }}>
                    {["Beneficiary Name", "Month of supply", "Buyer Invoice ID", "Order ID", "HSN Code", "Item Qty", "Usual Price", "Rate", "CGST Amount", "SGST Amount", "IGST Amount", "Delivery State"].map(h => (
                      <td key={h} style={{ padding: '8px', border: '1px solid #aaa' }}>{h}</td>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ecomBills.filter(b => b.platform === 'Flipkart').map(b => (
                    <tr key={b.id} style={{ textAlign: 'center' }}>
                      <td style={{ border: '1px solid #ccc' }}>{b.beneficiaryName}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.monthOfSupply}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.buyerInvoiceId}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.orderId}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.hsnCode}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.quantity}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.usualPrice}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.rate}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.cgst.toFixed(2)}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.sgst.toFixed(2)}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.igst.toFixed(2)}</td>
                      <td style={{ border: '1px solid #ccc' }}>{b.state}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {/* GLOBAL PREVIEW MODAL */}
      {isPreviewOpen && (
        <div style={{ 
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
          background: 'rgba(0,0,0,0.9)', backdropFilter: 'blur(15px)', 
          zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: window.innerWidth <= 640 ? '0.5rem' : '2rem' 
        }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '1200px', maxHeight: '95vh', overflowY: 'auto', padding: window.innerWidth <= 640 ? '1rem' : '2rem', position: 'relative' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', gap: '1rem' }}>
              <h2 style={{ fontSize: window.innerWidth <= 640 ? '1.1rem' : '1.5rem', fontWeight: 800 }}>Master Report Preview</h2>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button className="btn" onClick={() => {
                  // Trigger export from here
                  const purchaseBills = caBills.filter(b => b.type === 'Purchase');
                  const salesBills = caBills.filter(b => b.type === 'Sales');
                  const headers = ["S.No", "Month of Supply", "GSTIN Of Supplier", "Name of Supplier", "Invoice Number", "Invoice Date", "HSN Number", "GST Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Invoice Value"];
                  let html = `
                    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                    <head><meta charset="utf-8"><style>td { text-align: center; vertical-align: middle; padding: 5px; border: 0.5pt solid #000; }.title-row { background-color: #ffff00; font-weight: bold; font-size: 14pt; }.header-row { background-color: #92d050; font-weight: bold; color: black; }</style></head>
                    <body><table border="1" style="border-collapse: collapse;">
                      <tr><td colspan="13" class="title-row">PURCHASE BILLS</td></tr>
                      <tr class="header-row">${headers.map(h => `<td>${h}</td>`).join('')}</tr>
                      ${purchaseBills.map((b, i) => `<tr><td>${i+1}</td><td>${b.month}</td><td>${b.gstin}</td><td>${b.name}</td><td>${b.invoiceNo}</td><td>${b.date}</td><td>${b.hsn}</td><td>${b.rate}</td><td>${b.taxableValue}</td><td>${b.igst}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.totalValue.toFixed(2)}</td></tr>`).join('')}
                      <tr><td colspan="13" style="height: 20px;"></td></tr>
                      <tr><td colspan="13" class="title-row">SALES BILLS</td></tr>
                      <tr class="header-row">${headers.map(h => `<td>${h}</td>`).join('')}</tr>
                      ${salesBills.map((b, i) => `<tr><td>${i+1}</td><td>${b.month}</td><td>${b.gstin}</td><td>${b.name}</td><td>${b.invoiceNo}</td><td>${b.date}</td><td>${b.hsn}</td><td>${b.rate}</td><td>${b.taxableValue}</td><td>${b.igst}</td><td>${b.cgst.toFixed(2)}</td><td>${b.sgst.toFixed(2)}</td><td>${b.totalValue.toFixed(2)}</td></tr>`).join('')}
                    </table></body></html>
                  `;
                  const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(blob);
                  link.download = `CA_Master_Report_${new Date().toLocaleDateString()}.xls`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }} style={{ background: '#10b981' }}>Download Master Excel</button>
                <button className="btn" onClick={() => setIsPreviewOpen(false)} style={{ background: 'rgba(255,255,255,0.1)' }}>Close Preview</button>
              </div>
            </div>
            
            <div style={{ background: 'white', padding: '2rem', borderRadius: '12px', overflowX: 'auto' }}>
               <table border="1" style={{ width: '100%', borderCollapse: 'collapse', color: 'black', fontFamily: 'Calibri, sans-serif' }}>
                 <thead>
                   <tr><td colSpan="13" style={{ backgroundColor: '#ffff00', fontWeight: 'bold', textAlign: 'center', fontSize: '14pt', padding: '10px', border: '1px solid black' }}>PURCHASE BILLS</td></tr>
                   <tr style={{ backgroundColor: '#92d050', fontWeight: 'bold', textAlign: 'center', border: '1px solid black' }}>
                     {["S.No", "Month of Supply", "GSTIN Of Supplier", "Name of Supplier", "Invoice Number", "Invoice Date", "HSN Number", "GST Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Invoice Value"].map(h => (
                       <td key={h} style={{ padding: '8px', border: '1px solid black' }}>{h}</td>
                     ))}
                   </tr>
                 </thead>
                 <tbody>
                   {caBills.filter(b => b.type === 'Purchase').map((b, i) => (
                     <tr key={b.id} style={{ textAlign: 'center' }}>
                       <td style={{ border: '1px solid black' }}>{i + 1}</td>
                       <td style={{ border: '1px solid black' }}>{b.month}</td>
                       <td style={{ border: '1px solid black' }}>{b.gstin}</td>
                       <td style={{ border: '1px solid black' }}>{b.name}</td>
                       <td style={{ border: '1px solid black' }}>{b.invoiceNo}</td>
                       <td style={{ border: '1px solid black' }}>{b.date}</td>
                       <td style={{ border: '1px solid black' }}>{b.hsn}</td>
                       <td style={{ border: '1px solid black' }}>{b.rate}</td>
                       <td style={{ border: '1px solid black' }}>{b.taxableValue}</td>
                       <td style={{ border: '1px solid black' }}>{b.igst}</td>
                       <td style={{ border: '1px solid black' }}>{b.cgst.toFixed(2)}</td>
                       <td style={{ border: '1px solid black' }}>{b.sgst.toFixed(2)}</td>
                       <td style={{ border: '1px solid black' }}>{b.totalValue.toFixed(2)}</td>
                     </tr>
                   ))}
                   <tr><td colSpan="13" style={{ border: 'none', height: '20px' }}></td></tr>
                   <tr><td colSpan="13" style={{ backgroundColor: '#ffff00', fontWeight: 'bold', textAlign: 'center', fontSize: '14pt', padding: '10px', border: '1px solid black' }}>SALES BILLS</td></tr>
                   <tr style={{ backgroundColor: '#92d050', fontWeight: 'bold', textAlign: 'center', border: '1px solid black' }}>
                     {["S.No", "Month of Supply", "GSTIN Of Supplier", "Name of Supplier", "Invoice Number", "Invoice Date", "HSN Number", "GST Rate (%)", "Taxable Value", "IGST", "CGST", "SGST", "Invoice Value"].map(h => (
                       <td key={h} style={{ padding: '8px', border: '1px solid black' }}>{h}</td>
                     ))}
                   </tr>
                   {caBills.filter(b => b.type === 'Sales').map((b, i) => (
                     <tr key={b.id} style={{ textAlign: 'center' }}>
                       <td style={{ border: '1px solid black' }}>{i + 1}</td>
                       <td style={{ border: '1px solid black' }}>{b.month}</td>
                       <td style={{ border: '1px solid black' }}>{b.gstin}</td>
                       <td style={{ border: '1px solid black' }}>{b.name}</td>
                       <td style={{ border: '1px solid black' }}>{b.invoiceNo}</td>
                       <td style={{ border: '1px solid black' }}>{b.date}</td>
                       <td style={{ border: '1px solid black' }}>{b.hsn}</td>
                       <td style={{ border: '1px solid black' }}>{b.rate}</td>
                       <td style={{ border: '1px solid black' }}>{b.taxableValue}</td>
                       <td style={{ border: '1px solid black' }}>{b.igst}</td>
                       <td style={{ border: '1px solid black' }}>{b.cgst.toFixed(2)}</td>
                       <td style={{ border: '1px solid black' }}>{b.sgst.toFixed(2)}</td>
                       <td style={{ border: '1px solid black' }}>{b.totalValue.toFixed(2)}</td>
                     </tr>
                   ))}
                 </tbody>
               </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
