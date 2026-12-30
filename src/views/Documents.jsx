import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Empty, LongList, PageHeader } from '../components/ui';
import DocumentTable from '../components/DocumentTable';
import { DOC_TYPES } from '../lib/docTypes';

export default function Documents({ type, history, onNew, onOpen, onDownload, onDelete, onMakeInvoice, onShare }) {
  const [query, setQuery] = useState('');
  const { word, plural } = DOC_TYPES[type];
  const isQuote = type === 'Quotation';
  const invoicedAs = quote => history.find(h => h.type === 'GST' && h.data?.fromQuotation === quote.id)?.id;
  const all = history.filter(r => r.type === type);
  const needle = query.trim().toLowerCase();
  const shown = all.filter(r => `${r.id} ${r.customerName} ${r.date}`.toLowerCase().includes(needle));

  return (
    <>
      <PageHeader title={plural} description={isQuote ? 'Prices for the customer before the work starts' : `Open, correct or download any saved ${word}`}>
        <Button variant="primary" icon={Plus} onClick={onNew}>{`New ${word}`}</Button>
      </PageHeader>
      <section className="card">
        <div className="toolbar">
          <input type="search" aria-label={`Search ${word}s`} placeholder="Search by number, customer or date" value={query} onChange={e => setQuery(e.target.value)} />
        </div>
        {shown.length
          ? <LongList key={needle} items={shown}>{part => <DocumentTable records={part} onOpen={onOpen} onDownload={onDownload} onDelete={onDelete} {...(isQuote ? { onMakeInvoice, onShare, invoicedAs } : {})} />}</LongList>
          : <Empty title={all.length ? `No ${word}s match "${query}"` : `No ${word}s yet`}>
              {!all.length && <p>Create your first one and it will appear here.</p>}
            </Empty>}
      </section>
    </>
  );
}
