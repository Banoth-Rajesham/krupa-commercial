import { createElement } from 'react';
import { RATE_CARDS, RATE_GST, showRate, withGst } from '../lib/rates';

// The rate card as technicians see it. Lists with no rates yet are left out.
export default function RateLists({ rates, empty = 'No rates have been added yet.' }) {
  const lists = RATE_CARDS.map(card => ({ ...card, rows: rates.filter(r => r.card === card.key) })).filter(card => card.rows.length);
  if (!lists.length) return <p className="card" role="status">{empty}</p>;
  return (
    <div className="rate-lists">
      {lists.map(({ key, title, icon, rows }) => (
        <section className="card rate-list" key={key}>
          <header><span>{createElement(icon, { size: 22, 'aria-hidden': true })}</span><h2>{title}</h2><small>{`${rows.length} ${rows.length === 1 ? 'service' : 'services'}`}</small></header>
          <div className="table-wrap">
            <table className="stack rates">
              <thead><tr><th>Work</th><th className="num">Charge</th><th className="num">GST {RATE_GST}%</th><th className="num">Total</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id}>
                    <td className="wide">{r.name}</td>
                    <td data-label="Charge" className="num">{showRate(r.city)}</td>
                    <td data-label={`GST ${RATE_GST}%`} className="num">{showRate(withGst(r.city).gst)}</td>
                    <td data-label="Total" className="num"><strong>{showRate(withGst(r.city).total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
