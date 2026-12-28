import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, Moon, Search, Sun } from 'lucide-react';
import { BUSINESS } from '../business';
import { MENU, NAV } from '../lib/nav';

const GROUPS = [...new Set(MENU.map(item => item.group))];

// The menu itself. The side bar shows it on computers and the drawer shows it on tablets.
// "badges" holds how many things wait on a page, for example { home: 2 }.
export function SideMenu({ current, badges, connection, openMenus, setOpenMenus, compact, onExpand, dark, onDark, onGo, onSignOut }) {
  const [query, setQuery] = useState('');
  const input = useRef(null);
  const needle = query.trim().toLowerCase();
  const found = needle ? NAV.filter(item => item.label.toLowerCase().includes(needle)) : [];

  // A closed menu shows its own name as selected when the open page is inside it.
  const link = ({ key, label, icon, sub }, selected = false, onOpen) => {
    const Icon = icon;
    const count = badges[key];
    return (
      <a key={key} className={sub && !needle ? 'nav-sub' : undefined} href={`#${key}`} data-tip={label} aria-current={current === key ? 'page' : selected || undefined}
        onClick={() => { onOpen?.(); setQuery(''); onGo?.(); }}>
        <Icon size={20} aria-hidden="true" /><span className="side-label">{label}</span>
        {count > 0 && <span className="badge">{count}<span className="sr-only"> to check</span></span>}
      </a>
    );
  };
  const entry = ({ subs, ...item }) => {
    if (!subs.length) return link(item);
    const inside = subs.some(s => s.key === current);
    const open = openMenus[item.key] ?? (inside || current === item.key);
    return (
      <div className="nav-group" key={item.key}>
        <div className="nav-parent">
          {link(item, inside && !open, () => setOpenMenus(m => ({ ...m, [item.key]: true })))}
          {!compact && <button type="button" className="nav-toggle" aria-expanded={open} aria-label={`${item.label} options`} onClick={() => setOpenMenus(m => ({ ...m, [item.key]: !open }))}><ChevronDown size={18} aria-hidden="true" /></button>}
        </div>
        {open && subs.map(s => link(s))}
      </div>
    );
  };

  const openFirst = e => {
    e.preventDefault();
    if (!found.length) return;
    window.location.hash = found[0].key;
    setQuery('');
    onGo?.();
  };

  return (
    <>
      {compact
        ? <button type="button" className="side-search" aria-label="Search pages" data-tip="Search" onClick={() => { onExpand(); setTimeout(() => input.current?.focus()); }}><Search size={20} aria-hidden="true" /></button>
        : <form className="side-search" role="search" onSubmit={openFirst}>
            <Search size={20} aria-hidden="true" />
            <input ref={input} type="search" aria-label="Search pages" placeholder="Search..." value={query} onChange={e => setQuery(e.target.value)} />
          </form>}

      <nav aria-label="Main">
        {needle
          ? found.length ? found.map(item => link(item)) : <p className="side-title" role="status">No page found</p>
          : GROUPS.map(group => (
              <div className="side-group" key={group || 'home'}>
                {group && <p className="side-title">{group}</p>}
                {MENU.filter(item => item.group === group).map(entry)}
              </div>
            ))}
      </nav>

      {compact
        ? <button type="button" className="side-theme" aria-label={`Use the ${dark ? 'light' : 'dark'} side bar`} data-tip={dark ? 'Light' : 'Dark'} onClick={() => onDark(!dark)}>{dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}</button>
        : <div className="side-theme" role="group" aria-label="Side bar colour">
            <button type="button" aria-pressed={!dark} onClick={() => onDark(false)}><Sun size={18} aria-hidden="true" />Light</button>
            <button type="button" aria-pressed={dark} onClick={() => onDark(true)}><Moon size={18} aria-hidden="true" />Dark</button>
          </div>}

      <div className="side-foot">
        <span className="side-avatar" aria-hidden="true">{BUSINESS.displayName[0]}</span>
        <div className="side-label"><strong>{BUSINESS.displayName}</strong>{connection}</div>
        {onSignOut && <button type="button" className="icon-btn" aria-label="Sign out" data-tip="Sign out" onClick={onSignOut}><LogOut size={20} /></button>}
      </div>
    </>
  );
}

export default function SideBar({ brand, onCompact, ...menu }) {
  const { compact, dark } = menu;
  const [tip, setTip] = useState(null);

  // The small side bar has no names, so the name shows beside the icon under the mouse or the keyboard focus.
  const showTip = e => {
    const item = compact && e.target.closest('[data-tip]');
    if (!item) { setTip(null); return; }
    const [bar, box] = [e.currentTarget.getBoundingClientRect(), item.getBoundingClientRect()];
    const scale = bar.height / e.currentTarget.offsetHeight; // the page can be made smaller in lib/screen.js
    setTip({ text: item.dataset.tip, top: (box.top + box.height / 2 - bar.top) / scale });
  };

  return (
    <aside className={`sidebar side ${compact ? 'is-compact' : ''} ${dark ? 'is-dark' : ''}`} onMouseOver={showTip} onFocus={showTip} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)} onClick={() => setTip(null)}>
      {brand}
      <button type="button" className="side-toggle" aria-expanded={!compact} aria-label="Full side bar" onClick={() => onCompact(!compact)}>{compact ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}</button>
      <SideMenu {...menu} onExpand={() => onCompact(false)} />
      {compact && tip && <span className="side-tip" style={{ top: tip.top }} aria-hidden="true">{tip.text}</span>}
    </aside>
  );
}
