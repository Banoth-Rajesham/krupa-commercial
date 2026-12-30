import { ChevronLeft, Plus, Settings } from 'lucide-react';
import { BUSINESS } from '../business';
import { TABS, isTab } from '../lib/nav';
import { Modal } from './ui';
import TreeLogo from './TreeLogo';

// Microsoft's free Fluent 3D pictures, one for each page. The file has the page's key from lib/nav.js as its name.
const PICTURES = import.meta.glob('../assets/icons/*.webp', { eager: true, import: 'default' });
const Picture = ({ name, size }) => <img src={PICTURES[`../assets/icons/${name}.webp`]} alt="" width={size} height={size} />;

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
      {items.map(({ key, label }) => <li key={key}><a href={`#${key}`}><span><Picture name={key} size={44} /></span>{label}</a></li>)}
    </ul>
  );
}

const CHOICES = [
  ['GST', 'Invoice', 'Bill a customer with GST', 'invoices'],
  ['Quotation', 'Quotation', 'Give a price before the work', 'quotations'],
  ['WorkOrder', 'Work order', 'Bill a work order you received', 'work-orders'],
];
export function NewSheet({ onPick, onClose }) {
  return (
    <Modal title="Create new" onClose={onClose}>
      <ul className="choices">
        {CHOICES.map(([type, name, detail, picture]) => (
          <li key={type}><button type="button" onClick={() => { onClose(); onPick(type); }}><Picture name={picture} size={40} /><span><strong>{name}</strong>{detail}</span></button></li>
        ))}
      </ul>
    </Modal>
  );
}
