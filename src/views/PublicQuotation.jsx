import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest } from '../api';
import { BUSINESS, DEFAULT_DETAILS } from '../business';
import AboutUs from '../components/AboutUs';
import { Button } from '../components/ui';
import PublicPage from '../components/PublicPage';
import { money, showDate } from '../lib/gst';

const readToken = () => encodeURIComponent(window.location.hash.slice(1));

// What a customer sees after opening the link to their quotation. No sign-in.
export default function PublicQuotation() {
  const [token, setToken] = useState(readToken);
  const [state, setState] = useState({});

  useEffect(() => {
    const update = () => { setState({}); setToken(readToken()); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest(`shared/${token || 'none'}`).then(
      quotation => { if (!cancelled) setState({ quotation }); },
      error => { if (!cancelled) setState({ error: error.message }); },
    );
    return () => { cancelled = true; };
  }, [token]);

  const { quotation, error } = state;
  return (
    <PublicPage label="Quotation">
      <section className="card shared-quotation">
        {error && <><h1>Quotation not opened</h1><p role="alert">{error}</p></>}
        {!quotation && !error && <p role="status">Opening your quotation…</p>}
        {quotation && <>
          <div>
            <h1>{`Quotation ${quotation.id}`}</h1>
            <p className="muted">{`For ${quotation.customerName}`}</p>
          </div>
          <dl>
            <div><dt>Total with GST</dt><dd>{money(quotation.amount)}</dd></div>
            <div><dt>Date</dt><dd>{showDate(quotation.date)}</dd></div>
            {quotation.validUntil && <div><dt>Valid until</dt><dd>{showDate(quotation.validUntil)}</dd></div>}
          </dl>
          <Button variant="primary" icon={Download} href={`/api/shared/${token}/pdf`} download>Download PDF</Button>
        </>}
        <p className="muted small">{`Questions? Call ${BUSINESS.displayName} on ${DEFAULT_DETAILS.fromPhone}.`}</p>
      </section>
      {quotation && <AboutUs />}
    </PublicPage>
  );
}
