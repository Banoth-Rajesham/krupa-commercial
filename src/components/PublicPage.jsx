import { BUSINESS } from '../business';
import TreeLogo from './TreeLogo';

// The frame around the pages that are shared as a link: attendance and the rate card.
export default function PublicPage({ label, children }) {
  return (
    <div className="public">
      <header className="public-bar">
        <div className="brand"><TreeLogo />{BUSINESS.displayName}</div>
        <span className="public-label">{label}</span>
      </header>
      <main>{children}</main>
      <footer>{BUSINESS.displayName} · AC and water purifier sales and service</footer>
    </div>
  );
}
