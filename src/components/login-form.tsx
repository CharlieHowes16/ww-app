'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function LoginForm({ demo, misconfigured, showDemoPassword, next }: { demo: boolean; misconfigured: string; showDemoPassword: boolean; next: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(misconfigured);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.ok === false) {
      setError(body.error || 'Could not sign in.');
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <main className="login">
      <form className="login-card" onSubmit={(event) => void submit(event)}>
        <div className="login-brand">
          <img src="/icons/icon-mark.png" alt="" width={48} height={48} />
          <div>
            <strong>Wearwhile</strong>
            <span>Private books</span>
          </div>
        </div>
        <h1>Sign in</h1>
        <p className="note">{demo ? 'Sample pairs are loaded until Google is connected.' : 'This opens the live books and photo uploader.'}</p>
        {showDemoPassword ? <p className="note">Demo password: wearwhile</p> : null}
        {error ? <p className="banner bad">{error}</p> : null}
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <button className="btn-primary" type="submit" disabled={Boolean(misconfigured)}>Continue</button>
      </form>
    </main>
  );
}
