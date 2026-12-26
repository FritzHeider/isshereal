'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Avatar, Badge, PageHead, Section, scoreTone } from '@/components/direct/Kit';
import { Glyph, platformGlyph } from '@/components/Glyph';
import { verdictLabel } from '@/lib/utils';
import { HistorySync } from '@/components/account/HistorySync';

/**
 * A saved check as it sits in localStorage under `audit_<id>`.
 * Written by the analyze page, the home hero and the report page, so the
 * shape is an AuditResult; older entries may carry `avatarUrl` and a
 * numeric timestamp instead.
 */
interface StoredAudit {
  id?: string;
  handle: string;
  platform?: string;
  score?: number;
  followersCount?: number;
  needsVerification?: boolean;
  name?: string;
  avatarUrl?: string;
  avatarImage?: string;
  realPct?: number;
  fakePct?: number;
  timestamp?: number | string;
}

interface PastCheck {
  key: string;
  identity: string;
  href: string;
  handle: string;
  name?: string;
  platform: string;
  score: number | null;
  realPct: number | null;
  fakePct: number | null;
  avatar?: string;
  time: number | null;
}

type Status = 'loading' | 'ready' | 'error';

const PREFIX = 'audit_';

function toTime(t: StoredAudit['timestamp']): number | null {
  if (typeof t === 'number' && Number.isFinite(t)) return t;
  if (typeof t === 'string') {
    const n = Date.parse(t);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null;
}

/** The report page saves the same check under its id and its handle; both share this identity. */
function identityOf(data: StoredAudit): string {
  return (data.id || data.handle).toLowerCase();
}

function readHistory(): PastCheck[] {
  const seen = new Set<string>();
  const items: PastCheck[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(PREFIX)) continue;
    let data: StoredAudit | null = null;
    try {
      data = JSON.parse(localStorage.getItem(key) || '{}');
    } catch {
      continue; // one unreadable entry should not hide the rest
    }
    if (!data || !data.handle || data.needsVerification || data.followersCount === 0) continue;
    const identity = identityOf(data);
    if (seen.has(identity)) continue;
    seen.add(identity);
    const platform = data.platform || 'Instagram';
    items.push({
      key,
      identity,
      href: `/report/${data.id || encodeURIComponent(data.handle)}?platform=${platform}`,
      handle: data.handle.startsWith('@') ? data.handle : `@${data.handle}`,
      name: data.name,
      platform,
      score: num(data.score),
      realPct: num(data.realPct),
      fakePct: num(data.fakePct),
      avatar: data.avatarUrl || data.avatarImage,
      time: toTime(data.timestamp),
    });
  }
  items.sort((a, b) => (b.time ?? 0) - (a.time ?? 0));
  return items;
}

function clearHistory(): number {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(PREFIX)) keys.push(key);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  return keys.length;
}

/** Remove one check: every stored copy of it (it can be saved under its id and its handle). */
function removeCheck(item: PastCheck): void {
  const keys: string[] = [item.key];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(PREFIX) || key === item.key) continue;
    try {
      const data: StoredAudit | null = JSON.parse(localStorage.getItem(key) || '{}');
      if (data && data.handle && identityOf(data) === item.identity) keys.push(key);
    } catch {
      /* unreadable entry: leave it alone */
    }
  }
  keys.forEach((k) => localStorage.removeItem(k));
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function HistoryPage() {
  const [status, setStatus] = useState<Status>('loading');
  const [checks, setChecks] = useState<PastCheck[]>([]);
  const [query, setQuery] = useState('');
  const [platFilter, setPlatFilter] = useState('All');
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState('');
  const confirmRef = useRef<HTMLHeadingElement>(null);
  const clearBtnRef = useRef<HTMLButtonElement>(null);
  const emptyRef = useRef<HTMLParagraphElement>(null);
  const listTitleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    try {
      setChecks(readHistory());
      setStatus('ready');
    } catch (error) {
      console.error('Error loading history:', error);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const cancel = () => {
    setConfirming(false);
    requestAnimationFrame(() => clearBtnRef.current?.focus());
  };

  const confirmClear = () => {
    try {
      const removed = clearHistory();
      setChecks([]);
      setConfirming(false);
      setNotice(`History cleared. ${removed} ${removed === 1 ? 'entry' : 'entries'} removed from this browser.`);
      requestAnimationFrame(() => emptyRef.current?.focus());
    } catch (error) {
      console.error('Error clearing history:', error);
      setConfirming(false);
      setStatus('error');
    }
  };

  const removeOne = (item: PastCheck) => {
    try {
      removeCheck(item);
      const next = checks.filter((c) => c.identity !== item.identity);
      setChecks(next);
      setConfirming(false);
      setNotice(`${item.handle} removed from your history.`);
      requestAnimationFrame(() => (next.length ? listTitleRef.current : emptyRef.current)?.focus());
    } catch (error) {
      console.error('Error removing a check:', error);
      setStatus('error');
    }
  };

  const count = checks.length;
  const oldest = checks.reduce<number | null>((m, n) => (n.time !== null && (m === null || n.time < m) ? n.time : m), null);
  const platforms = ['All', ...Array.from(new Set(checks.map((c) => c.platform)))];
  const filtered = checks.filter((c) => {
    if (platFilter !== 'All' && c.platform !== platFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return c.handle.toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q) || c.platform.toLowerCase().includes(q);
  });

  const exportCsv = () => {
    const csvCell = (v: string | number | null | undefined) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['handle', 'name', 'platform', 'score', 'real_pct', 'fake_pct', 'checked_at'];
    const lines = filtered.map((c) => [
      c.handle,
      c.name || '',
      c.platform,
      c.score,
      c.realPct,
      c.fakePct,
      c.time ? new Date(c.time).toISOString() : '',
    ]);
    const csv = [header, ...lines].map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'isshereal-history.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${filtered.length} ${filtered.length === 1 ? 'check' : 'checks'} as CSV.`);
  };

  return (
    <>
      <PageHead
        id="history-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Your past checks' }]}
        pill="Saved in this browser only"
        title="Your past checks"
        lede="Every check you run is saved here automatically, newest first. This list lives in this browser; with a free account your checks are also kept on every device."
      />

      <Section labelledBy="history-list-title">
        <div style={{ marginBottom: 20 }}>
          <HistorySync />
        </div>
        <div className="hx-bar">
          <div className="hx-bar__text">
            <h2 id="history-list-title" className="hx-bar__title" ref={listTitleRef} tabIndex={-1}>
              {status === 'ready' ? `${count} saved ${count === 1 ? 'check' : 'checks'}` : 'Saved checks'}
            </h2>
            {status === 'ready' && oldest !== null ? (
              <p className="dh-subtle">
                Oldest from <time dateTime={new Date(oldest).toISOString()}>{dateFmt.format(oldest)}</time>. Stored in this
                browser’s local storage.
              </p>
            ) : null}
          </div>
          {status === 'ready' && count > 0 && !confirming ? (
            <div className="dh-row">
              <button type="button" className="dh-btn dh-btn--ghost" onClick={exportCsv}>
                <Glyph name="export" size={18} />
                Export CSV
              </button>
              <button ref={clearBtnRef} type="button" className="dh-btn dh-btn--danger" onClick={() => setConfirming(true)}>
                Clear history
              </button>
            </div>
          ) : null}
        </div>

        {status === 'ready' && count > 1 ? (
          <div className="hx-filters">
            <label htmlFor="hx-search" className="sr-only">
              Filter saved checks
            </label>
            <input
              id="hx-search"
              type="search"
              className="dh-input hx-search"
              placeholder="Filter by @handle or name…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {platforms.length > 2 ? (
              <div className="dh-chips" role="group" aria-label="Filter by platform">
                {platforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="dh-chip"
                    aria-pressed={platFilter === p}
                    onClick={() => setPlatFilter(p)}
                  >
                    {p}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="hx-notice" role="status">
          {notice}
        </p>

        {confirming ? (
          <div className="dh-callout hx-confirm" data-tone="high" role="group" aria-labelledby="history-confirm-title">
            <h3 id="history-confirm-title" ref={confirmRef} tabIndex={-1}>
              Remove all {count} {count === 1 ? 'check' : 'checks'}?
            </h3>
            <p>
              This clears your history from this browser and can’t be undone. You can check any of these profiles again
              whenever you like.
            </p>
            <div className="dh-row">
              <button type="button" className="dh-btn dh-btn--danger" onClick={confirmClear}>
                Remove {count === 1 ? 'it' : `all ${count}`}
              </button>
              <button type="button" className="dh-btn dh-btn--ghost" onClick={cancel}>
                Keep them
              </button>
            </div>
          </div>
        ) : null}

        {status === 'loading' ? (
          <div className="hx-list" aria-busy="true" aria-label="Loading your past checks">
            {[0, 1, 2].map((i) => (
              <div key={i} className="hx-row hx-row--loading" aria-hidden="true">
                <span className="dh-skeleton hx-skeleton--avatar" />
                <span className="dh-skeleton hx-skeleton--line" />
              </div>
            ))}
          </div>
        ) : null}

        {status === 'error' ? (
          <div className="dh-callout hx-error" data-tone="high" role="alert">
            <p>
              <strong>Your history couldn’t be read.</strong>
            </p>
            <p>
              This browser blocked local storage, so nothing could be opened and nothing was deleted. Private windows and
              strict privacy settings often do this.
            </p>
            <div>
              <button type="button" className="dh-btn dh-btn--ghost" onClick={() => window.location.reload()}>
                <Glyph name="refresh" size={18} />
                Try again
              </button>
            </div>
          </div>
        ) : null}

        {status === 'ready' && count === 0 ? (
          <div className="dh-empty">
            <p className="dh-empty__title" ref={emptyRef} tabIndex={-1}>
              No checks yet
            </p>
            <p>Check a profile and it will be saved here automatically.</p>
            <Link href="/analyze" className="dh-btn dh-btn--primary">
              Check a profile
            </Link>
          </div>
        ) : null}

        {status === 'ready' && count > 0 ? (
          filtered.length > 0 ? (
            <ul className="hx-list" role="list">
              {filtered.map((n) => {
              const showName = !!n.name && n.name.replace(/^@/, '').toLowerCase() !== n.handle.replace(/^@/, '').toLowerCase();
              return (
                <li key={n.key} className="hx-row">
                  <div className="hx-who">
                    <Avatar src={n.avatar && !n.avatar.includes('ui-avatars.com') ? n.avatar : undefined} name={n.name || n.handle} />
                    <div className="hx-who__text">
                      <Link href={n.href} className="hx-handle">
                        {n.handle}
                      </Link>
                      <span className="hx-meta">
                        <Glyph name={platformGlyph(n.platform)} size={14} />
                        <span>
                          {n.platform}
                          {showName ? ` · ${n.name}` : ''}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="hx-date">
                    <span className="hx-label">Checked</span>
                    {n.time !== null ? (
                      <time dateTime={new Date(n.time).toISOString()}>
                        {dateFmt.format(n.time)}, {timeFmt.format(n.time)}
                      </time>
                    ) : (
                      <span>No date saved</span>
                    )}
                  </div>

                  <div className="hx-pct">
                    {n.realPct !== null && n.fakePct !== null ? (
                      <>
                        <span className="hx-pct__text">
                          <span className="dh-good">{n.realPct}% real</span>
                          <span className="dh-bad">{n.fakePct}% fake</span>
                        </span>
                        <span className="hx-split" aria-hidden="true">
                          <span className="hx-split__real" style={{ width: `${n.realPct}%` }} />
                          <span className="hx-split__fake" style={{ width: `${n.fakePct}%` }} />
                        </span>
                      </>
                    ) : (
                      <span className="dh-subtle">Real and fake shares not saved</span>
                    )}
                  </div>

                  <div className="hx-verdict">
                    {n.score !== null ? (
                      <>
                        <Badge tone={scoreTone(n.score)} small>
                          {verdictLabel(n.score)}
                        </Badge>
                        <span className="hx-score">Score {n.score}/100</span>
                      </>
                    ) : (
                      <Badge tone="neutral" small>
                        No score
                      </Badge>
                    )}
                  </div>

                  <div className="hx-actions">
                    <Link href={n.href} className="dh-btn dh-btn--ghost hx-btn" aria-label={`Open the report for ${n.handle}`}>
                      Open
                    </Link>
                    <button
                      type="button"
                      className="dh-btn dh-btn--danger hx-btn"
                      aria-label={`Remove ${n.handle} from your history`}
                      onClick={() => removeOne(n)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          ) : (
            <div className="dh-empty" style={{ marginTop: 20 }}>
              <p className="dh-empty__title">No matching checks</p>
              <p>Try a different handle or platform filter.</p>
            </div>
          )
        ) : null}
      </Section>
    </>
  );
}
