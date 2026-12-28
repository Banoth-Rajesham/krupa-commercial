import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest } from '../api';
import PublicPage from '../components/PublicPage';
import RateLists from '../components/RateLists';
import { RATE_CARDS, RATE_GST } from '../lib/rates';

const CHECK_EVERY = 60 * 1000;

// What technicians see: read only, no sign-in. It gets the latest rates when opened, when they come back to it,
// and every minute while it is on screen.
export default function PublicRates() {
  const [rates, setRates] = useState(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState('');

  useEffect(() => {
    const load = async () => {
      if (document.hidden) return;
      try {
        setRates(await apiRequest('rates?view=public'));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    load();
    const timer = setInterval(load, CHECK_EVERY);
    document.addEventListener('visibilitychange', load);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, []);

  const cards = RATE_CARDS.filter(card => rates?.some(r => r.card === card.key));
  const only = cards.some(card => card.key === picked) ? picked : '';
  const words = query.trim().toLowerCase();
  const shown = rates?.filter(r => (!only || r.card === only) && r.name.toLowerCase().includes(words));

  return (
    <PublicPage label="Rate card">
      <section className="public-side rate-hero">
        <h1>Rate card</h1>
        <p>{`Service charges for AC, AMC and water purifiers. Totals include ${RATE_GST}% GST.`}</p>
        {rates && !failed && <p className="live-tag">Always the latest rates</p>}
      </section>
      {failed && <p className="banner" role="alert">{rates ? 'The latest rates could not be loaded. These may be old.' : 'The rates could not be loaded. Check your internet. This page will try again by itself.'}</p>}
      {rates?.length > 0 && (
        <div className="rate-tools">
          <label className="rate-search"><Search size={20} aria-hidden="true" /><input type="search" aria-label="Search the work" placeholder="Search the work" value={query} onChange={e => setQuery(e.target.value)} /></label>
          {cards.length > 1 && <div className="chips" role="group" aria-label="Show">
            {[{ key: '', title: 'All' }, ...cards].map(({ key, title }) => <button key={key} type="button" aria-pressed={only === key} onClick={() => setPicked(key)}>{title}</button>)}
          </div>}
        </div>
      )}
      {rates ? <RateLists rates={shown} empty={rates.length ? 'No work matches your search.' : undefined} /> : !failed && <p className="card" role="status">Loading rates…</p>}
    </PublicPage>
  );
}
