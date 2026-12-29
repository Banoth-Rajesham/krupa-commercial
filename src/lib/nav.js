import { BadgeIndianRupee, BookOpenText, ClipboardList, FileText, House, LayoutGrid, NotebookPen, PackageCheck, ScanFace, ScrollText, Settings as SettingsIcon, ShoppingBag, Stamp, Tag } from 'lucide-react';
import { RATE_CARDS } from './rates';

// "group" is the heading on the phone's More screen.
export const NAV = [
  { key: 'home', label: 'Home', icon: House },
  { key: 'quotations', label: 'Quotations', icon: ScrollText, group: 'Documents' },
  { key: 'invoices', label: 'Invoices', icon: FileText, group: 'Documents' },
  { key: 'work-orders', label: 'Work orders', icon: ClipboardList, group: 'Documents' },
  { key: 'ledger', label: 'CA ledger', icon: BookOpenText, group: 'Accounts' },
  { key: 'online-sales', label: 'Online sales', icon: ShoppingBag, group: 'Accounts' },
  { key: 'letter-pad', label: 'Letter pad', icon: Stamp, group: 'Documents' },
  { key: 'defective-tags', label: 'Defective tags', icon: Tag, group: 'Service' },
  { key: 'store-letter', label: 'Store letter', icon: PackageCheck, group: 'Service', sub: true },
  { key: 'rate-card', label: 'Rate card', icon: BadgeIndianRupee, group: 'Service' },
  ...RATE_CARDS.map(card => ({ key: card.route, label: card.title, icon: card.icon, group: 'Service', sub: true })),
  { key: 'attendance', label: 'Attendance', icon: ScanFace, group: 'Business' },
  { key: 'notes', label: 'Notes', icon: NotebookPen, group: 'Business' },
  { key: 'business', label: 'Settings', icon: SettingsIcon, group: 'Business' },
];

// Each "sub" item belongs to the nearest main item above it.
export const MENU = NAV.reduce((menu, item) => {
  if (item.sub) menu.at(-1).subs.push(item);
  else menu.push({ ...item, subs: [] });
  return menu;
}, []);

// The tabs at the bottom of the phone screen, and the shortcuts on its Home page.
export const TABS = [
  { key: 'home', label: 'Home', icon: House },
  { key: 'invoices', label: 'Invoices', icon: FileText },
  { key: 'ledger', label: 'Ledger', icon: BookOpenText },
  { key: 'more', label: 'More', icon: LayoutGrid },
];
export const isTab = route => TABS.some(tab => tab.key === route);
export const SHORTCUTS = ['quotations', 'work-orders', 'attendance', 'rate-card'].map(key => NAV.find(item => item.key === key));
