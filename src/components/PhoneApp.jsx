import { ChevronLeft, ClipboardList, FileText, Plus, ScrollText, Settings } from 'lucide-react';
import { BUSINESS } from '../business';
import { TABS, isTab } from '../lib/nav';
import { Modal } from './ui';
import TreeLogo from './TreeLogo';

// The parts that make the website work like an app on a phone. index.css hides the bars on larger screens.
export function AppBar({ route, title, onBack }) {
  return (
    <header className="appbar">
      {route === 'home'
        ? <><a className="brand" href="#home"><TreeLogo />{BUSINESS.displayName}</a><a className="icon-btn" href="#business" aria-label="Settings"><Settings size={22} /></a></>
        : <>
            {!isTab(route) && <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}><ChevronLeft size={26} /></button>}
            <span className="appbar-title" aria-hidden="true">{title}</span>
          </>}
    </header>
  );
}

export function TabBar({ current, onNew }) {
  const selected = isTab(current) ? current : 'more';
  const tab = ({ key, label, icon }) => {
    const Icon = icon;
    return (
      <a key={key} href={`#${key}`} aria-current={selected === key ? (current === key ? 'page' : 'true') : undefined}
        onClick={() => { if (current === key) window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
        <span><Icon size={22} aria-hidden="true" /></span>{label}
      </a>
    );
  };
  return (
    <nav className="tabbar" aria-label="App">
      {TABS.slice(0, 2).map(tab)}
      <button type="button" aria-haspopup="dialog" onClick={onNew}><span className="tab-new"><Plus size={26} aria-hidden="true" /></span>New</button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}

export function AppGrid({ items }) {
  return (
    <ul className="app-grid">
      {items.map(({ key, label, icon }) => {
        const Icon = icon;
        return <li key={key}><a href={`#${key}`}><span><Icon size={24} aria-hidden="true" /></span>{label}</a></li>;
      })}
    </ul>
  );
}

const CHOICES = [
  ['GST', 'Invoice', 'Bill a customer with GST', <FileText size={24} aria-hidden="true" />],
  ['Quotation', 'Quotation', 'Give a price before the work', <ScrollText size={24} aria-hidden="true" />],
  ['WorkOrder', 'Work order', 'Bill a work order you received', <ClipboardList size={24} aria-hidden="true" />],
];
export function NewSheet({ onPick, onClose }) {
  return (
    <Modal title="Create new" onClose={onClose}>
      <ul className="choices">
        {CHOICES.map(([type, name, detail, icon]) => (
          <li key={type}><button type="button" onClick={() => { onClose(); onPick(type); }}>{icon}<span><strong>{name}</strong>{detail}</span></button></li>
        ))}
      </ul>
    </Modal>
  );
}
