import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Empty, PageHeader } from '../components/ui';
import DocumentTable from '../components/DocumentTable';

export default function Documents({ type, history, onNew, onOpen, onDownload }) {
  const [query, setQuery] = useState('');
  const isInvoice = type === 'GST';
  const word = isInvoice ? 'invoice' : 'work order';
  const all = history.filter(r => r.type === type);
  const needle = query.trim().toLowerCase();
  const shown = all.filter(r => `${r.id} ${r.customerName} ${r.date}`.toLowerCase().includes(needle));

  return (
    <>
      <PageHeader title={isInvoice ? 'Invoices' : 'Work orders'} description={`Open, correct or download any saved ${word}`}>
        <Button variant="primary" icon={Plus} onClick={onNew}>{`New ${word}`}</Button>
      </PageHeader>
      <section className="card">
        <div className="toolbar">
          <input type="search" aria-label={`Search ${word}s`} placeholder="Search by number, customer or date" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        {shown.length
          ? <DocumentTable records={shown} onOpen={onOpen} onDownload={onDownload} />
          : <Empty title={all.length ? `No ${word}s match "${query}"` : `No ${word}s yet`}>
              {!all.length && <p>Create your first one and it will appear here.</p>}
            </Empty>}
      </section>
    </>
  );
}
