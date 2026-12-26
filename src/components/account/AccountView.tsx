'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, refreshAuth, signOut, useAuth, importBrowserChecks } from './useAuth';
import { Avatar } from './AccountMenu';
import { ApiKeys } from './ApiKeys';

type Tab = 'watchlist' | 'checks' | 'settings' | 'api';

interface CheckItem {
  reportId: string;
  platform: string;
  handle: string;
  displayName: string | null;
  avatarUrl: string | null;
  score: number;
  fakePct: number;
  followers: number;
  updatedAt: number;
  savedAt?: number;
}

interface WatchItem extends CheckItem {
  addedAt: number;
  note: string | null;
  alerts: boolean;
  lastAlertAt: number | null;
  followersChange: number;
  followersChangePct: number;
  fakePctChange: number;
}

const nf = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const date = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function verdictTone(fakePct: number) {
  return fakePct >= 50 ? 'high' : fakePct >= 25 ? 'mid' : 'low';
}

function ProfileAvatar({ item }: { item: CheckItem }) {
  if (item.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.avatarUrl} alt="" width={44} height={44} className="ih-avatar" style={{ width: 44, height: 44 }} referrerPolicy="no-referrer" />;
  }
  return (
    <span className="ih-avatar ih-avatar--initial" style={{ width: 44, height: 44, fontSize: 18 }} aria-hidden="true">
      {(item.handle[0] || '?').toUpperCase()}
    </span>
  );
}

function BellIcon({ off }: { off?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      {off ? <path d="M3 3l18 18" /> : null}
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
    </svg>
  );
}

export function AccountView({ initialTab, welcome, verified, confirm }: { initialTab: Tab; welcome: boolean; verified: boolean; confirm: boolean }) {
  const router = useRouter();
  const { loading, user } = useAuth();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [watch, setWatch] = useState<WatchItem[] | null>(null);
  const [checks, setChecks] = useState<CheckItem[] | null>(null);
  const [limit, setLimit] = useState(25);
  const [flash, setFlash] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(
    verified ? { tone: 'ok', text: 'Email confirmed. Watchlist alerts are on.' } : welcome ? { tone: 'ok', text: confirm ? 'Account created. Check your inbox to confirm your email so we can send alerts.' : 'You’re signed in.' } : null,
  );

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/account');
  }, [loading, user, router]);

  const loadAll = useCallback(async () => {
    try {
      const [w, c] = await Promise.all([
        api<{ watchlist: WatchItem[]; limit: number }>('/api/me/watchlist', 'GET'),
        api<{ checks: CheckItem[] }>('/api/me/checks', 'GET'),
      ]);
      setWatch(w.watchlist);
      setLimit(w.limit);
      setChecks(c.checks);
    } catch (err) {
      setFlash({ tone: 'error', text: (err as Error).message });
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    importBrowserChecks().finally(loadAll);
  }, [user, loadAll]);

  const selectTab = (t: Tab) => {
    setTab(t);
    const url = t === 'watchlist' ? '/account' : `/account?tab=${t}`;
    window.history.replaceState(null, '', url);
  };

  if (loading || !user) {
    return <p className="ih-muted" aria-busy="true">Loading your account…</p>;
  }

  async function unwatch(id: string) {
    setWatch((w) => w?.filter((x) => x.reportId !== id) ?? null);
    try {
      await api('/api/me/watchlist', 'DELETE', { reportId: id });
    } catch (err) {
      setFlash({ tone: 'error', text: (err as Error).message });
      loadAll();
    }
  }

  async function toggleAlerts(item: WatchItem) {
    setWatch((w) => w?.map((x) => (x.reportId === item.reportId ? { ...x, alerts: !x.alerts } : x)) ?? null);
    try {
      await api('/api/me/watchlist', 'PATCH', { reportId: item.reportId, alerts: !item.alerts });
    } catch (err) {
      setFlash({ tone: 'error', text: (err as Error).message });
      loadAll();
    }
  }

  async function watchCheck(id: string) {
    try {
      await api('/api/me/watchlist', 'POST', { reportId: id });
      setFlash({ tone: 'ok', text: 'Added to your watchlist. We re-check it daily.' });
      loadAll();
    } catch (err) {
      setFlash({ tone: 'error', text: (err as Error).message });
    }
  }

  async function removeCheck(id: string) {
    setChecks((c) => c?.filter((x) => x.reportId !== id) ?? null);
    try {
      await api('/api/me/checks', 'DELETE', { reportId: id });
    } catch (err) {
      setFlash({ tone: 'error', text: (err as Error).message });
      loadAll();
    }
  }

  const watchedIds = new Set((watch ?? []).map((w) => w.reportId));

  return (
    <div>
      <div className="ih-acct__head">
        <div className="ih-acct__id">
          <Avatar name={user.name} email={user.email} url={user.avatarUrl} size={52} />
          <div>
            <h1 className="ih-h1">{user.name ? `Hi, ${user.name.split(' ')[0]}` : 'Your account'}</h1>
            <p className="ih-small">{user.email}</p>
          </div>
        </div>
        <Link href="/#check" className="dh-btn dh-btn--primary">Check a profile</Link>
      </div>

      {flash ? (
        <p className={`ih-alert ih-alert--${flash.tone}`} role="status" style={{ marginBottom: 20 }}>
          {flash.text}
        </p>
      ) : null}

      {!user.emailVerified ? <VerifyBanner onDone={(t) => setFlash(t)} /> : null}

      <div className="ih-tabs" role="tablist" aria-label="Account sections">
        <button role="tab" aria-selected={tab === 'watchlist'} onClick={() => selectTab('watchlist')}>
          Watchlist<span className="ih-count">{watch ? `${watch.length}/${limit}` : '…'}</span>
        </button>
        <button role="tab" aria-selected={tab === 'checks'} onClick={() => selectTab('checks')}>
          Saved checks<span className="ih-count">{checks ? checks.length : '…'}</span>
        </button>
        <button role="tab" aria-selected={tab === 'api'} onClick={() => selectTab('api')}>
          API keys
        </button>
        <button role="tab" aria-selected={tab === 'settings'} onClick={() => selectTab('settings')}>
          Settings
        </button>
      </div>

      {tab === 'watchlist' ? (
        <section role="tabpanel" aria-label="Watchlist">
          <p className="ih-muted" style={{ marginBottom: 16 }}>
            We re-check watched profiles once a day and email you if followers jump or fall 10% or more, or the fake share rises 10 points.
          </p>
          {watch === null ? (
            <p className="ih-muted" aria-busy="true">Loading…</p>
          ) : watch.length === 0 ? (
            <div className="ih-empty">
              <strong>No profiles watched yet</strong>
              <span>Open any report and press “Watch” to follow its numbers over time.</span>
              <Link href="/#check" className="dh-btn dh-btn--primary">Check a profile</Link>
            </div>
          ) : (
            <ul className="ih-list" role="list">
              {watch.map((w) => {
                const tone = w.followersChangePct >= 10 ? 'up' : w.followersChangePct <= -10 ? 'down' : undefined;
                return (
                  <li key={w.reportId} className="ih-row">
                    <ProfileAvatar item={w} />
                    <div className="ih-row__main">
                      <Link className="ih-row__title" href={`/report/${encodeURIComponent(w.reportId)}`}>
                        @{w.handle} <span className="ih-small">· {w.platform}</span>
                      </Link>
                      <span className="ih-row__meta">
                        <span>{compact.format(w.followers)} followers</span>
                        <span>Watching since {date(w.addedAt)}</span>
                        <span>Updated {date(w.updatedAt)}</span>
                      </span>
                    </div>
                    <div className="ih-row__side">
                      <span className="ih-delta" data-tone={tone} title="Follower change since you started watching">
                        {w.followersChange === 0 ? 'No change' : `${w.followersChange > 0 ? '+' : ''}${nf.format(w.followersChange)} (${w.followersChangePct > 0 ? '+' : ''}${w.followersChangePct}%)`}
                      </span>
                      <span className="ih-score">
                        <strong>{w.fakePct}% fake</strong>
                        <span className={`dh-badge`} data-tone={verdictTone(w.fakePct)}>
                          {w.fakePctChange === 0 ? 'steady' : `${w.fakePctChange > 0 ? '+' : ''}${w.fakePctChange} pts`}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="ih-iconbtn"
                        aria-pressed={w.alerts}
                        aria-label={w.alerts ? `Turn off alerts for @${w.handle}` : `Turn on alerts for @${w.handle}`}
                        title={w.alerts ? 'Alerts on' : 'Alerts off'}
                        onClick={() => toggleAlerts(w)}
                      >
                        <BellIcon off={!w.alerts} />
                      </button>
                      <button type="button" className="ih-iconbtn" aria-label={`Stop watching @${w.handle}`} title="Stop watching" onClick={() => unwatch(w.reportId)}>
                        <TrashIcon />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'checks' ? (
        <section role="tabpanel" aria-label="Saved checks">
          <p className="ih-muted" style={{ marginBottom: 16 }}>
            Every profile you check while signed in is saved here, on every device.
          </p>
          {checks === null ? (
            <p className="ih-muted" aria-busy="true">Loading…</p>
          ) : checks.length === 0 ? (
            <div className="ih-empty">
              <strong>No saved checks yet</strong>
              <span>Checks you run while signed in appear here.</span>
              <Link href="/#check" className="dh-btn dh-btn--primary">Check a profile</Link>
            </div>
          ) : (
            <ul className="ih-list" role="list">
              {checks.map((c) => (
                <li key={c.reportId} className="ih-row">
                  <ProfileAvatar item={c} />
                  <div className="ih-row__main">
                    <Link className="ih-row__title" href={`/report/${encodeURIComponent(c.reportId)}`}>
                      @{c.handle} <span className="ih-small">· {c.platform}</span>
                    </Link>
                    <span className="ih-row__meta">
                      <span>{compact.format(c.followers)} followers</span>
                      {c.savedAt ? <span>Checked {date(c.savedAt)}</span> : null}
                    </span>
                  </div>
                  <div className="ih-row__side">
                    <span className="ih-score">
                      <strong>{c.fakePct}% fake</strong>
                      <span className="dh-badge" data-tone={verdictTone(c.fakePct)}>Score {c.score}/100</span>
                    </span>
                    {watchedIds.has(c.reportId) ? (
                      <span className="ih-small">Watching</span>
                    ) : (
                      <button type="button" className="ih-tool" onClick={() => watchCheck(c.reportId)}>Watch</button>
                    )}
                    <button type="button" className="ih-iconbtn" aria-label={`Remove @${c.handle} from saved checks`} title="Remove" onClick={() => removeCheck(c.reportId)}>
                      <TrashIcon />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'api' ? <ApiKeys onFlash={setFlash} /> : null}
      {tab === 'settings' ? <Settings onFlash={setFlash} /> : null}
    </div>
  );
}

function VerifyBanner({ onDone }: { onDone: (f: { tone: 'ok' | 'error'; text: string }) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <p className="ih-alert ih-alert--info" style={{ marginBottom: 20, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
      <span>Confirm your email to get watchlist alerts.</span>
      <button
        type="button"
        className="ih-tool"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api('/api/auth/resend', 'POST', {});
            onDone({ tone: 'ok', text: 'Confirmation email sent. Check your inbox and spam folder.' });
          } catch (err) {
            onDone({ tone: 'error', text: (err as Error).message });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Sending…' : 'Resend email'}
      </button>
    </p>
  );
}

function Settings({ onFlash }: { onFlash: (f: { tone: 'ok' | 'error' | 'info'; text: string }) => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  if (!user) return null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      onFlash({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section role="tabpanel" aria-label="Settings" className="ih-settings">
      <form
        className="ih-panel"
        onSubmit={(e) => {
          e.preventDefault();
          run('name', async () => {
            await api('/api/me/settings', 'PATCH', { name });
            await refreshAuth();
            onFlash({ tone: 'ok', text: 'Name saved.' });
          });
        }}
      >
        <h2 className="ih-h2">Profile</h2>
        <div className="ih-field">
          <label htmlFor="set-name">Name</label>
          <input id="set-name" className="ih-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div className="ih-field">
          <label htmlFor="set-email">Email</label>
          <input id="set-email" className="ih-input" value={user.email} readOnly aria-describedby="set-email-hint" />
          <span id="set-email-hint" className="ih-hint">
            {user.emailVerified ? 'Confirmed.' : 'Not confirmed yet.'} {user.hasGoogle ? 'Linked to Google.' : ''}
          </span>
        </div>
        <div>
          <button className="dh-btn dh-btn--dark" disabled={busy === 'name'}>{busy === 'name' ? 'Saving…' : 'Save'}</button>
        </div>
      </form>

      <div className="ih-panel">
        <h2 className="ih-h2">Email alerts</h2>
        <label className="ih-toggle">
          <input
            type="checkbox"
            checked={user.alertEmails}
            disabled={busy === 'alerts'}
            onChange={(e) =>
              run('alerts', async () => {
                await api('/api/me/settings', 'PATCH', { alertEmails: e.target.checked });
                await refreshAuth();
                onFlash({ tone: 'ok', text: e.target.checked ? 'Alerts on.' : 'Alerts off. Your watchlist still updates daily.' });
              })
            }
          />
          <span>
            <strong>Watchlist alerts</strong>
            <br />
            <span className="ih-small">At most one email a day, only when a watched profile changes sharply.</span>
          </span>
        </label>
      </div>

      <form
        className="ih-panel"
        onSubmit={(e) => {
          e.preventDefault();
          run('password', async () => {
            await api('/api/me/password', 'POST', { current, password });
            setCurrent('');
            setPassword('');
            await refreshAuth();
            onFlash({ tone: 'ok', text: 'Password saved. Other devices were signed out.' });
          });
        }}
      >
        <h2 className="ih-h2">{user.hasPassword ? 'Change password' : 'Add a password'}</h2>
        {user.hasPassword ? (
          <div className="ih-field">
            <label htmlFor="set-current">Current password</label>
            <input id="set-current" className="ih-input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
        ) : (
          <p className="ih-small">You sign in with an email link or Google. Add a password to sign in with it too.</p>
        )}
        <div className="ih-field">
          <label htmlFor="set-new">New password</label>
          <input id="set-new" className="ih-input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="ih-hint">At least 8 characters.</span>
        </div>
        <div>
          <button className="dh-btn dh-btn--dark" disabled={busy === 'password'}>{busy === 'password' ? 'Saving…' : 'Save password'}</button>
        </div>
      </form>

      <div className="ih-panel">
        <h2 className="ih-h2">Your data</h2>
        <p className="ih-small">Download everything tied to your account as a JSON file.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <a className="ih-tool" href="/api/me/export" download>Download my data</a>
          <button
            type="button"
            className="ih-tool"
            onClick={async () => {
              await signOut();
              router.push('/');
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      </div>

      <form
        className="ih-panel ih-panel--danger"
        onSubmit={(e) => {
          e.preventDefault();
          run('delete', async () => {
            await api('/api/me/account', 'DELETE', { confirm: confirmText.trim().toLowerCase() });
            await refreshAuth();
            router.push('/?deleted=1');
            router.refresh();
          });
        }}
      >
        <h2 className="ih-h2">Delete account</h2>
        <p className="ih-small">
          This removes your account, watchlist and saved checks for good. Public reports stay, since anyone can check a public profile.
        </p>
        <div className="ih-field">
          <label htmlFor="set-delete">Type <strong>delete</strong> to confirm</label>
          <input id="set-delete" className="ih-input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
        </div>
        <div>
          <button className="dh-btn" style={{ background: '#b91c1c', color: '#ffffff' }} disabled={confirmText.trim().toLowerCase() !== 'delete' || busy === 'delete'}>
            {busy === 'delete' ? 'Deleting…' : 'Delete my account'}
          </button>
        </div>
      </form>
    </section>
  );
}
