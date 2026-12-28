import { LogOut } from 'lucide-react';
import { Button, PageHeader } from '../components/ui';
import { AppGrid } from '../components/PhoneApp';
import { NAV } from '../lib/nav';

const GROUPS = [...new Set(NAV.map(item => item.group).filter(Boolean))];

export default function More({ status, onSignOut }) {
  return (
    <>
      <PageHeader title="More" />
      {GROUPS.map(group => (
        <section className="card" key={group}>
          <h2>{group}</h2>
          <AppGrid items={NAV.filter(item => item.group === group)} />
        </section>
      ))}
      {onSignOut && <Button icon={LogOut} onClick={onSignOut}>Sign out</Button>}
      {status}
    </>
  );
}
