import { BUSINESS } from '../business';
import TreeLogo from './TreeLogo';

// The frame around the pages that are shared as a link: attendance and the rate card.
// "tabs" is a list of [key, name, icon]. They are at the top on a computer and at the bottom on a phone.
export default function PublicPage({ label, tabs, tab, onTab, locked, children }) {
  return (
    <div className={`public ${tabs ? 'has-tabs' : ''}`}>
      <header className="public-bar">
        <div className="brand"><TreeLogo />{BUSINESS.displayName}</div>
        <span className="public-label">{label}</span>
        {tabs && (
          <nav className="public-tabs" aria-label="Pages">
            {tabs.map(([key, name, icon]) => {
              const Icon = icon;
              return <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} disabled={locked && tab !== key} onClick={() => onTab(key)}><Icon size={20} aria-hidden="true" />{name}</button>;
            })}
          </nav>
        )}
      </header>
      <main>{children}</main>
      <footer>{BUSINESS.displayName} · AC and water purifier sales and service</footer>
    </div>
  );
}
