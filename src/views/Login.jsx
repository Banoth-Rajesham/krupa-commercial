import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { apiRequest, jsonRequest } from '../api';
import { Button, Field } from '../components/ui';
import picture from '../assets/service.svg';
import TreeLogo from '../components/TreeLogo';

export default function Login() {
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('login', jsonRequest('POST', { password }));
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="login">
      <div className="login-card">
        <section className="login-side">
          <p className="login-title">Simplify your business with <span>one dashboard.<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9C60 2 140 2 197 7" /></svg></span></p>
          <p>Invoices, GST and service work for AC and water purifiers, all in one place.</p>
          <img src={picture} width="520" height="256" alt="" />
        </section>
        <form onSubmit={submit}>
          <TreeLogo full />
          <div>
            <h1>Welcome back</h1>
            <p className="muted">Enter your password to sign in</p>
          </div>
          <div className="password">
            <Field label="Password" type={shown ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false} required autoFocus value={password} onChange={e => setPassword(e.target.value)} error={error} />
            <button type="button" className="icon-btn" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={20} /> : <Eye size={20} />}</button>
          </div>
          <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </div>
    </main>
  );
}
