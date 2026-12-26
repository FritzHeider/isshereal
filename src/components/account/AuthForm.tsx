'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogoMark } from '@/components/brand/Logo';
import { api, refreshAuth, useAuth, importBrowserChecks } from './useAuth';

export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

const ERRORS: Record<string, string> = {
  expired: 'That link has expired or was already used. Ask for a new one below.',
  link: 'That link isn’t valid. Ask for a new one below.',
  google: 'Google sign-in didn’t finish. Please try again.',
  'google-cancel': 'Google sign-in was cancelled.',
  'google-off': 'Google sign-in isn’t switched on yet. Use your email instead.',
  'google-unverified': 'Your Google account’s email isn’t verified. Use your email instead.',
  server: 'Something went wrong on our side. Please try again.',
};

const PERKS = [
  'Watch up to 25 profiles and see follower changes over time',
  'Email alert when a watched profile’s followers suddenly jump or fall',
  'Your checks saved and synced across devices',
  'Still free. Checking a profile never needs an account.',
];

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function AuthForm({ mode, next, error, token }: { mode: AuthMode; next?: string; error?: string; token?: string }) {
  const router = useRouter();
  const { features } = useAuth();
  const [method, setMethod] = useState<'password' | 'link'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'ok' | 'info'; text: string } | null>(error && ERRORS[error] ? { tone: 'error', text: ERRORS[error] } : null);
  const [badField, setBadField] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const dest = next && next.startsWith('/') && !next.startsWith('//') ? next : '/account';

  async function finishSignIn() {
    await refreshAuth();
    await importBrowserChecks();
    router.push(dest);
    router.refresh();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setBadField(null);
    try {
      if (mode === 'signup') {
        const r = await api<{ verificationSent: boolean }>('/api/auth/signup', 'POST', { email, password, name });
        await refreshAuth();
        await importBrowserChecks();
        router.push(r.verificationSent ? '/account?welcome=1&confirm=1' : '/account?welcome=1');
        router.refresh();
      } else if (mode === 'login' && method === 'password') {
        await api('/api/auth/login', 'POST', { email, password });
        await finishSignIn();
      } else if (mode === 'login' && method === 'link') {
        await api('/api/auth/magic', 'POST', { email });
        setSent(true);
        setMessage({ tone: 'ok', text: `Check ${email}. We sent a sign-in link that works for 20 minutes.` });
      } else if (mode === 'forgot') {
        await api('/api/auth/forgot', 'POST', { email });
        setSent(true);
        setMessage({ tone: 'ok', text: `If ${email} has an account, a reset link is on its way. It works for 1 hour.` });
      } else if (mode === 'reset') {
        await api('/api/auth/reset', 'POST', { token, password });
        await finishSignIn();
      }
    } catch (err) {
      const e2 = err as Error & { field?: string };
      setMessage({ tone: 'error', text: e2.message });
      setBadField(e2.field ?? null);
    } finally {
      setBusy(false);
    }
  }

  const title =
    mode === 'signup' ? 'Create your free account' : mode === 'forgot' ? 'Reset your password' : mode === 'reset' ? 'Choose a new password' : 'Sign in to isshereal';
  const lede =
    mode === 'signup'
      ? 'Keep a watchlist, get alerts and keep your checks on every device.'
      : mode === 'forgot'
        ? 'Enter your account email and we’ll send you a reset link.'
        : mode === 'reset'
          ? 'Use at least 8 characters. You’ll be signed out everywhere else.'
          : 'Welcome back. Your watchlist and saved checks are waiting.';

  const showEmail = mode !== 'reset';
  const showPassword = mode === 'signup' || mode === 'reset' || (mode === 'login' && method === 'password');
  const showGoogle = features.google && (mode === 'login' || mode === 'signup');

  return (
    <div className="ih-auth">
      <div className="ih-auth__card">
        <div className="ih-auth__head">
          <LogoMark size={40} />
          <h1 className="ih-h1">{title}</h1>
          <p className="ih-muted">{lede}</p>
        </div>

        {showGoogle ? (
          <>
            <a className="ih-google" href={`/api/auth/google?next=${encodeURIComponent(dest)}`}>
              <GoogleG /> Continue with Google
            </a>
            <div className="ih-divider">or with email</div>
          </>
        ) : null}

        {mode === 'login' && features.email ? (
          <div className="ih-switch" role="group" aria-label="How to sign in">
            <button type="button" aria-pressed={method === 'password'} onClick={() => { setMethod('password'); setSent(false); setMessage(null); }}>
              Password
            </button>
            <button type="button" aria-pressed={method === 'link'} onClick={() => { setMethod('link'); setSent(false); setMessage(null); }}>
              Email me a link
            </button>
          </div>
        ) : null}

        {message ? (
          <p className={`ih-alert ih-alert--${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'} style={{ marginBottom: 16 }}>
            {message.text}
          </p>
        ) : null}

        {mode === 'reset' && !token ? (
          <p className="ih-alert ih-alert--error">This page needs the link from your reset email. <Link className="ih-textlink" href="/forgot">Ask for a new one</Link>.</p>
        ) : sent ? (
          <button type="button" className="dh-btn dh-btn--light ih-btn-block" style={{ border: '1.5px solid #cbd5e1' }} onClick={() => { setSent(false); setMessage(null); }}>
            Use a different email
          </button>
        ) : (
          <form className="ih-form" onSubmit={onSubmit} noValidate>
            {mode === 'signup' ? (
              <div className="ih-field">
                <label htmlFor="ih-name">Name <span className="ih-small">(optional)</span></label>
                <input id="ih-name" className="ih-input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </div>
            ) : null}
            {showEmail ? (
              <div className="ih-field">
                <label htmlFor="ih-email">Email</label>
                <input
                  id="ih-email"
                  className="ih-input"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={badField === 'email' || undefined}
                />
              </div>
            ) : null}
            {showPassword ? (
              <div className="ih-field">
                <div className="ih-field__row">
                  <label htmlFor="ih-password">{mode === 'reset' ? 'New password' : 'Password'}</label>
                  {mode === 'login' ? <Link className="ih-textlink ih-small" href="/forgot">Forgot password?</Link> : null}
                </div>
                <input
                  id="ih-password"
                  className="ih-input"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={badField === 'password' || undefined}
                  aria-describedby={mode !== 'login' ? 'ih-pw-hint' : undefined}
                />
                {mode !== 'login' ? <span id="ih-pw-hint" className="ih-hint">At least 8 characters.</span> : null}
              </div>
            ) : null}
            <button type="submit" className="dh-btn dh-btn--primary ih-btn-block" disabled={busy}>
              {busy
                ? 'One moment…'
                : mode === 'signup'
                  ? 'Create free account'
                  : mode === 'forgot'
                    ? 'Send reset link'
                    : mode === 'reset'
                      ? 'Save password and sign in'
                      : method === 'link'
                        ? 'Email me a sign-in link'
                        : 'Sign in'}
            </button>
            {mode === 'signup' ? (
              <p className="ih-small">
                By creating an account you agree to the <Link className="ih-textlink" href="/terms">terms</Link> and{' '}
                <Link className="ih-textlink" href="/privacy">privacy policy</Link>.
              </p>
            ) : null}
          </form>
        )}

        {mode === 'signup' ? (
          <ul className="ih-auth__perks" role="list">
            {PERKS.map((p) => (
              <li key={p}><Check /> {p}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <p className="ih-auth__foot">
        {mode === 'login' ? (
          <>New here? <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create a free account</Link></>
        ) : mode === 'signup' ? (
          <>Already have an account? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Sign in</Link></>
        ) : (
          <>Remembered it? <Link href="/login">Back to sign in</Link></>
        )}
      </p>
    </div>
  );
}
