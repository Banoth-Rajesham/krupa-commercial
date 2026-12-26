import { useState } from 'react';
import { Copy, ExternalLink, Eye, EyeOff, Pencil, Plus } from 'lucide-react';
import { Button, Confirm, Empty, Field, Modal } from './ui';

// Only real web addresses are accepted, so a link can never run code on this page.
function webAddress(value) {
  const text = value.trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : '';
  } catch { return ''; }
}

function LinkPanel({ link, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({ name: '', detail: '', url: '', username: '', password: '', ...link });
  const [problems, setProblems] = useState({});
  const [saving, setSaving] = useState(false);
  const bind = field => ({ value: form[field] || '', error: problems[field], onChange: e => { setForm({ ...form, [field]: e.target.value }); setProblems({ ...problems, [field]: '' }); } });

  const submit = async e => {
    e.preventDefault();
    const url = webAddress(form.url);
    const found = { name: form.name.trim() ? '' : 'Enter a name.', url: url ? '' : 'Enter a website address, for example https://www.gst.gov.in' };
    setProblems(found);
    if (found.name || found.url) return;
    setSaving(true);
    const saved = await onSave({ id: link?.id || crypto.randomUUID(), name: form.name.trim(), detail: form.detail.trim(), url, username: form.username.trim(), password: form.password });
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Modal kind="panel" title={link ? `Edit ${link.name}` : 'Add a link'} onClose={onClose}
      footer={<>
        {link && <Button variant="danger" onClick={onDelete}>Delete</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit" form="link-form" disabled={saving}>{saving ? 'Saving…' : 'Save link'}</Button>
      </>}>
      <form id="link-form" className="link-form" onSubmit={submit} noValidate autoComplete="off">
        <Field label="Name" {...bind('name')} />
        <Field label="Website address" inputMode="url" {...bind('url')} />
        <Field label="What it is for" {...bind('detail')} />
        <Field label="User name" autoComplete="off" hint="Leave empty if the website needs no login" {...bind('username')} />
        <Field label="Password" autoComplete="off" hint="Everyone who can sign in to this billing website can see it" {...bind('password')} />
      </form>
    </Modal>
  );
}

function Login({ link, notify }) {
  const [shown, setShown] = useState(false);
  const copy = async (what, value) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(`${what} copied.`);
    } catch {
      notify(`${what} could not be copied. Select it and copy it yourself.`, 'error');
    }
  };
  return (
    <dl className="link-login">
      {link.username && <div>
        <span><dt>User</dt><dd>{link.username}</dd></span>
        <button type="button" className="icon-btn" aria-label={`Copy user name for ${link.name}`} onClick={() => copy('User name', link.username)}><Copy size={18} /></button>
      </div>}
      {link.password && <div>
        <span><dt>Password</dt><dd>{shown ? link.password : '••••••••'}</dd></span>
        <button type="button" className="icon-btn" aria-label={`${shown ? 'Hide' : 'Show'} password for ${link.name}`} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        <button type="button" className="icon-btn" aria-label={`Copy password for ${link.name}`} onClick={() => copy('Password', link.password)}><Copy size={18} /></button>
      </div>}
    </dl>
  );
}

// links is null when they could not be loaded.
export default function QuickLinks({ links, loading, onSave, onDelete, notify }) {
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  return (
    <section className="card home-links">
      <div className="card-head">
        <h2>Quick links</h2>
        {links && <Button variant="quiet" icon={Plus} onClick={() => setEditing({})}>Add link</Button>}
      </div>
      {links?.length ? (
        <ul className="links">
          {links.map(link => (
            <li key={link.id}>
              <div className="link-head">
                <a href={webAddress(link.url || '') || undefined} target="_blank" rel="noopener noreferrer">
                  <span><strong>{link.name}</strong>{link.detail}</span><ExternalLink size={18} aria-label="Opens in a new tab" />
                </a>
                <button type="button" className="icon-btn" aria-label={`Edit ${link.name}`} onClick={() => setEditing(link)}><Pencil size={18} /></button>
              </div>
              {link.username || link.password
                ? <Login link={link} notify={notify} />
                : <div className="link-login no-login">No login saved<Button variant="quiet" aria-label={`Add login for ${link.name}`} onClick={() => setEditing(link)}>Add login</Button></div>}
            </li>
          ))}
        </ul>
      ) : <Empty title={loading ? 'Loading your links…' : links ? 'No links yet' : 'Links could not be loaded'}>
        {!loading && <p>{links ? 'Add the websites you open often.' : 'Refresh the page to try again.'}</p>}
      </Empty>}

      {editing && <LinkPanel link={editing.id ? editing : null} onSave={onSave} onDelete={() => { setDeleting(editing); setEditing(null); }} onClose={() => setEditing(null)} />}
      {deleting && <Confirm danger title={`Delete ${deleting.name}?`} action="Delete link" message="The link and its saved user name and password will be removed for everyone." onConfirm={() => onDelete(deleting.id)} onClose={() => setDeleting(null)} />}
    </section>
  );
}
