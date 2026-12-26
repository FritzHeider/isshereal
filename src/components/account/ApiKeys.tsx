'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, useAuth } from './useAuth';

interface KeyRow {
  id: string;
  name: string;
  prefix: string;
  createdAt: number;
  lastUsedAt: number | null;
  usedToday: number;
  dailyLimit: number;
}

const date = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Account tab: create, copy (once) and revoke API keys. */
export function ApiKeys({ onFlash }: { onFlash: (f: { tone: 'ok' | 'error' | 'info'; text: string }) => void }) {
  const { user } = useAuth();
  const [keys, setKeys] = useState<KeyRow[] | null>(null);
  const [limits, setLimits] = useState({ perDay: 1000, perMinute: 120, keys: 3 });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState<{ key: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ keys: KeyRow[]; limits: { perDay: number; perMinute: number; keys: number } }>('/api/me/keys', 'GET');
      setKeys(r.keys);
      setLimits(r.limits);
    } catch (err) {
      onFlash({ tone: 'error', text: (err as Error).message });
    }
  }, [onFlash]);

  useEffect(() => {
    load();
  }, [load]);

  if (!user) return null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ key: { key: string; name: string } }>('/api/me/keys', 'POST', { name });
      setFresh({ key: r.key.key, name: r.key.name });
      setCopied(false);
      setName('');
      await load();
    } catch (err) {
      onFlash({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(k: KeyRow) {
    if (!window.confirm(`Revoke “${k.name}”? Anything using it stops working straight away.`)) return;
    try {
      await api('/api/me/keys', 'DELETE', { id: k.id });
      onFlash({ tone: 'ok', text: `Revoked “${k.name}”.` });
      await load();
    } catch (err) {
      onFlash({ tone: 'error', text: (err as Error).message });
    }
  }

  return (
    <section role="tabpanel" aria-label="API keys" className="ih-settings">
      <div className="ih-panel">
        <h2 className="ih-h2">API keys</h2>
        <p className="ih-small">
          The <Link className="ih-textlink" href="/api-docs">isshereal API</Link> works without a key at up to 60 requests a
          minute per network. A free key gives you {limits.perMinute} a minute and {limits.perDay.toLocaleString('en-US')} a
          day, wherever you call from. Send it as <code>Authorization: Bearer ih_live_…</code>.
        </p>

        {fresh ? (
          <div className="ih-alert ih-alert--ok" role="status" style={{ display: 'grid', gap: 10 }}>
            <strong>Copy “{fresh.name}” now. You won’t be able to see it again.</strong>
            <code style={{ overflowWrap: 'anywhere', fontSize: '.9375rem', color: '#0f172a' }}>{fresh.key}</code>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="ih-tool"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(fresh.key);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? 'Copied' : 'Copy key'}
              </button>
              <button type="button" className="ih-tool" onClick={() => setFresh(null)}>I’ve saved it</button>
            </div>
          </div>
        ) : null}

        {!user.emailVerified ? (
          <p className="ih-alert ih-alert--info">Confirm your email to create a key.</p>
        ) : (keys?.length ?? 0) < limits.keys ? (
          <form onSubmit={create} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="ih-field" style={{ flex: '1 1 220px' }}>
              <label htmlFor="key-name">Key name</label>
              <input id="key-name" className="ih-input" placeholder="e.g. Agency dashboard" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <button className="dh-btn dh-btn--dark" disabled={busy}>{busy ? 'Creating…' : 'Create key'}</button>
          </form>
        ) : (
          <p className="ih-small">You have {limits.keys} keys, the most allowed. Revoke one to make another.</p>
        )}
      </div>

      {keys === null ? (
        <p className="ih-muted" aria-busy="true">Loading…</p>
      ) : keys.length ? (
        <ul className="ih-list" role="list">
          {keys.map((k) => (
            <li key={k.id} className="ih-row" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <div className="ih-row__main">
                <span className="ih-row__title">{k.name}</span>
                <span className="ih-row__meta">
                  <code>{k.prefix}…</code>
                  <span>Made {date(k.createdAt)}</span>
                  <span>{k.lastUsedAt ? `Last used ${date(k.lastUsedAt)}` : 'Not used yet'}</span>
                  <span>
                    {k.usedToday.toLocaleString('en-US')} / {k.dailyLimit.toLocaleString('en-US')} today
                  </span>
                </span>
              </div>
              <div className="ih-row__side">
                <button type="button" className="ih-tool" onClick={() => revoke(k)}>Revoke</button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
