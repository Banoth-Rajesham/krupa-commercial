import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { showDate, todayStr } from '../lib/gst';
import { Button } from './ui';

// This website shows the status only after its "I am not a robot" check, so a person looks it up and saves the answer here.
const CHECK_URL = 'https://finexo.in/gst-return-status';
const CHOICES = ['Active', 'Suspended', 'Cancelled'];
const RECHECK_DAYS = 30;

const daysSince = date => {
  const [d, m, y] = date.split('-').map(Number);
  return Math.floor((new Date() - new Date(y, m - 1, d)) / 86400000);
};

export default function GstStatus({ gstin, valid, notify }) {
  const [saved, setSaved] = useState(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let open = true;
    apiRequest('gst-status')
      .then(data => { if (open) { setSaved(data); setState('ready'); } })
      .catch(() => { if (open) setState('failed'); });
    return () => { open = false; };
  }, []);

  const save = async status => {
    setState('saving');
    try {
      setSaved(await apiRequest('gst-status', jsonRequest('PUT', { gstin, status, checked: todayStr() })));
      notify(`GST status saved: ${status}.`);
    } catch (error) {
      notify(`The GST status could not be saved. ${error.message}`, 'error');
    }
    setState('ready');
  };
  const copy = () => navigator.clipboard?.writeText(gstin)
    .then(() => notify('GSTIN copied. Paste it on the website that opened.'))
    .catch(() => notify('The GSTIN could not be copied. Type it on the website that opened.', 'error'));

  // A result belongs to one GSTIN. After the GSTIN is changed it must be checked again.
  const result = saved?.gstin === gstin ? saved : null;
  const old = result && daysSince(result.checked) > RECHECK_DAYS;
  const active = result?.status === 'Active';

  return (
    <section className="card">
      <div className="card-head">
        <h2>GST status</h2>
        {state !== 'loading' && state !== 'failed' && (
          <span className={`tag gst-tag ${!result ? 'tag-draft' : active ? 'tag-saved' : 'tag-bad'}`}>{result ? result.status : 'Not checked yet'}</span>
        )}
      </div>
      <p role="status">
        {state === 'loading' ? 'Loading…' : state === 'failed' ? 'The saved status could not be loaded. Refresh the page to try again.'
          : result ? <>{gstin} was <strong>{result.status}</strong> when you last checked, on {showDate(result.checked)}.{old && <strong className="note-error"> That is more than {RECHECK_DAYS} days ago. Check it again.</strong>}</>
          : 'Check your GSTIN once, then save what you see.'}
      </p>
      {valid ? (
        <ol className="gst-steps">
          <li>
            <p>Open the GST website. Your GSTIN is copied, so just paste it there and search.</p>
            <Button icon={ExternalLink} href={CHECK_URL} target="_blank" rel="noopener noreferrer" onClick={copy}>Copy GSTIN and check</Button>
          </li>
          <li>
            <p id="gst-answer">What does it show?</p>
            <div className="actions" role="group" aria-labelledby="gst-answer">
              {CHOICES.map(status => <Button key={status} disabled={state !== 'ready'} onClick={() => save(status)}>{status}</Button>)}
            </div>
          </li>
        </ol>
      ) : <p className="note-error">Correct your GSTIN below first.</p>}
    </section>
  );
}
