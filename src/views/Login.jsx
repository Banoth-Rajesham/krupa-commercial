import { useState } from 'react';
import { BUSINESS } from '../business';
import logo from '../assets/logo.webp';
import { apiRequest, jsonRequest } from '../api';
import { Button, Field } from '../components/ui';

export default function Login() {
  const [password, setPassword] = useState('');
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
      <form className="card" onSubmit={submit}>
        <img src={logo} alt={BUSINESS.displayName} width="308" height="280" />
        <h1>Sign in</h1>
        <Field label="Password" type="password" autoComplete="current-password" required autoFocus value={password} onChange={e => setPassword(e.target.value)} error={error} />
        <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </main>
  );
}
