'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogoMark } from '@/components/brand/Logo';
import { api, refreshAuth, importBrowserChecks } from './useAuth';

/**
 * Landing page for emailed links. The one-time token is only used when the
 * person presses the button, so link scanners in mail apps can't spend it.
 */
export function VerifyLink({ purpose, token }: { purpose: 'verify' | 'magic'; token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : 'This page needs the link from your email.');

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ redirect: string }>('/api/auth/verify', 'POST', { purpose, token });
      await refreshAuth();
      await importBrowserChecks();
      router.push(r.redirect || '/account');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="ih-auth">
      <div className="ih-auth__card">
        <div className="ih-auth__head">
          <LogoMark size={40} />
          <h1 className="ih-h1">{purpose === 'verify' ? 'Confirm your email' : 'Sign in to isshereal'}</h1>
          <p className="ih-muted">
            {purpose === 'verify' ? 'One click and watchlist alerts are on.' : 'Press the button to finish signing in on this device.'}
          </p>
        </div>
        {error ? (
          <p className="ih-alert ih-alert--error" role="alert" style={{ marginBottom: 16 }}>
            {error}{' '}
            <Link className="ih-textlink" href="/login">Get a new link</Link>
          </p>
        ) : null}
        {token ? (
          <button type="button" className="dh-btn dh-btn--primary ih-btn-block" onClick={go} disabled={busy}>
            {busy ? 'One moment…' : purpose === 'verify' ? 'Confirm email' : 'Sign in'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
