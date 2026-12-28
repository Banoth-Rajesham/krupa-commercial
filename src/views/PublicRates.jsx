import { useEffect, useState } from 'react';
import { apiRequest } from '../api';
import { BUSINESS } from '../business';
import RateLists from '../components/RateLists';
import TreeLogo from '../components/TreeLogo';
import { PageHeader } from '../components/ui';

const CHECK_EVERY = 60 * 1000;

// What technicians see: read only, no sign-in. It gets the latest rates when opened, when they come back to it,
// and every minute while it is on screen.
export default function PublicRates() {
  const [rates, setRates] = useState(null);
  const [failed, setFailed] = useState(false);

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

  return (
    <main className="rates-page">
      <div className="container">
        <div className="brand"><TreeLogo />{BUSINESS.displayName}</div>
        <PageHeader title="Rate card" description="Charges for each work" />
        {failed && <p className="banner" role="alert">{rates ? 'The latest rates could not be loaded. These may be old.' : 'The rates could not be loaded. Check your internet. This page will try again by itself.'}</p>}
        {rates ? <RateLists rates={rates} /> : !failed && <p className="card">Loading rates…</p>}
      </div>
    </main>
  );
}
