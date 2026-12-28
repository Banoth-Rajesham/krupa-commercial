import { ArrowRight, FolderOpen, Plus, Trash2 } from 'lucide-react';
import picture from '../assets/service.svg';
import { Button, Empty, Stats } from '../components/ui';
import QuickLinks from '../components/QuickLinks';
import Calendar from '../components/Calendar';
import ClockTimer from '../components/ClockTimer';
import { AppGrid } from '../components/PhoneApp';
import DocumentTable from '../components/DocumentTable';
import { SHORTCUTS } from '../lib/nav';
import { billGst, money, monthOf, todayStr } from '../lib/gst';

export default function Home({ history, caBills, onlineSales, draftOpen, draftRoute, invoiceNo, keptDrafts, onOpenKept, onDeleteKept, onNew, onNewQuotation, links, onSaveLink, onDeleteLink, notify, onOpen, onDownload, loading, timer }) {
  const month = monthOf(todayStr());
  const inMonth = caBills.filter(b => b.month === month);
  const sales = inMonth.filter(b => b.type === 'Sales');
  const sum = (list, get) => list.reduce((total, b) => total + (Number(get(b)) || 0), 0);

  const missingGstin = sales.filter(b => !b.gstin).length;
  const defaultDates = caBills.filter(b => b.date === '2026-04-22').length;
  const missingState = onlineSales.filter(b => b.needsState).length;
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const attention = [
    draftOpen && [draftRoute, `${invoiceNo || 'Your draft'} has not been saved`, 'Finish it to add it to your records.'],
    missingGstin && ['#ledger', `${count(missingGstin, 'sale has', 'sales have')} no customer GSTIN this month`, 'Fine for unregistered customers. Business customers need it to claim credit.'],
    defaultDates && ['#ledger', `${count(defaultDates, 'ledger entry is', 'ledger entries are')} dated 22-04-2026`, 'The old form filled this date in for every manual entry. Check them.'],
    missingState && ['#online-sales', `${count(missingState, 'online sale has', 'online sales have')} no delivery state`, 'The state decides between CGST + SGST and IGST.'],
  ].filter(Boolean);

  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <header className="page-header hero">
        <div>
          <p>{date}</p>
          <h1>This month at a glance</h1>
          <p>AC and water purifier sales, GST and documents</p>
        </div>
        <img src={picture} width="520" height="256" alt="" />
        <div className="actions">
          <Button variant="primary" icon={Plus} onClick={onNew}>New invoice</Button>
          <Button icon={Plus} onClick={onNewQuotation}>New quotation</Button>
        </div>
      </header>

      <nav className="shortcuts" aria-label="Shortcuts"><AppGrid items={SHORTCUTS} /></nav>

      <Stats items={[
        ['Sales before GST', money(sum(sales, b => b.taxableValue))],
        ['GST on sales', money(sum(sales, billGst))],
        ['GST on purchases', money(sum(inMonth.filter(b => b.type === 'Purchase'), billGst))],
        ['Sales entries', sales.length],
      ]} />

      <div className="home-grid">
        <section className="card">
          <div className="card-head">
            <h2>Recent documents</h2>
            <a className="text-link" href="#invoices">All invoices <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
          {history.length
            ? <DocumentTable records={history.slice(0, 5)} onOpen={onOpen} onDownload={onDownload} showType />
            : <Empty title={loading ? 'Loading your documents…' : 'No invoices yet'}>{!loading && <p>Create your first one and it will appear here.</p>}</Empty>}
        </section>

        <Calendar history={history} />

        <section className="card">
          <div className="card-head"><h2>Needs attention</h2></div>
          {attention.length || keptDrafts.length ? (
            <ul className="attention">
              {keptDrafts.map(draft => (
                <li key={`${draft.invoiceNo}-${draft.editedAt}`} className="kept">
                  <div><strong>{draft.invoiceNo || 'Draft'} is not finished</strong><span>{draft.customerName || 'No customer name yet'}</span></div>
                  <Button icon={FolderOpen} onClick={() => onOpenKept(draft)}>Open</Button>
                  <button type="button" className="icon-btn danger" aria-label={`Delete draft ${draft.invoiceNo}`} onClick={() => onDeleteKept(draft)}><Trash2 size={18} /></button>
                </li>
              ))}
              {attention.map(([href, title, detail]) => (
                <li key={title}><a href={href}><strong>{title}</strong><span>{detail}</span></a></li>
              ))}
            </ul>
          ) : <Empty title="Nothing to check"><p>Your records for this month look complete.</p></Empty>}
        </section>

        <ClockTimer timer={timer} />

        <QuickLinks links={links} loading={loading} onSave={onSaveLink} onDelete={onDeleteLink} notify={notify} />
      </div>
    </>
  );
}
