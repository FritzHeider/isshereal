'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/components/account/useAuth';

export interface Insights {
  available: boolean;
  stored?: boolean;
  manual?: boolean;
  firstCheckedAt?: number;
  checkCount?: number;
  history?: { t: number; followers: number; fakePct: number; score: number }[];
  growth?: { kind: 'jump' | 'drop' | 'steady' | 'new'; text: string } | null;
  percentile?: { pct: number; total: number } | null;
  signedIn?: boolean;
  saved?: boolean;
  watching?: boolean;
}

/** Stored facts for one report (history, percentile, saved/watching). */
export function useReportInsights(reportId: string | undefined) {
  const [data, setData] = useState<Insights | null>(null);
  const load = useCallback(async () => {
    if (!reportId) return;
    try {
      const res = await fetch(`/api/reports/insights?id=${encodeURIComponent(reportId.toLowerCase())}`, { cache: 'no-store', credentials: 'same-origin' });
      setData(res.ok ? ((await res.json()) as Insights) : { available: false });
    } catch {
      setData({ available: false });
    }
  }, [reportId]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);
  return { data, reload: load };
}

/** Make sure the report exists on the server (needed before saving or watching). */
async function ensureStored(handle: string, platform: string) {
  await fetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ handle: handle.replace(/^@/, ''), platform: platform.toLowerCase() }),
  });
}

function EyeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function BookmarkIcon({ filled }: { filled?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
    </svg>
  );
}
function PdfIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M14 3v6h6M12 18v-6M9 15l3 3 3-3" />
    </svg>
  );
}

/** Watch, save and download-PDF buttons for a report. */
export function ReportTools({
  reportId,
  handle,
  platform,
  insights,
  reload,
}: {
  reportId: string;
  handle: string;
  platform: string;
  insights: Insights | null;
  reload: () => Promise<void>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState<'watch' | 'save' | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const signedIn = !!insights?.signedIn;
  const id = reportId.toLowerCase();

  const needAccount = () => router.push(`/signup?next=${encodeURIComponent(pathname || `/report/${id}`)}`);

  async function withStored<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if ((err as Error & { status?: number }).status === 404) {
        await ensureStored(handle, platform);
        return fn();
      }
      throw err;
    }
  }

  async function toggleWatch() {
    if (!signedIn) return needAccount();
    setBusy('watch');
    setNote(null);
    try {
      if (insights?.watching) {
        await api('/api/me/watchlist', 'DELETE', { reportId: id });
        setNote('Removed from your watchlist.');
      } else {
        await withStored(() => api('/api/me/watchlist', 'POST', { reportId: id }));
        setNote('Watching. We re-check it daily and email you about sharp changes.');
      }
      await reload();
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function toggleSave() {
    if (!signedIn) return needAccount();
    setBusy('save');
    setNote(null);
    try {
      if (insights?.saved) {
        await api('/api/me/checks', 'DELETE', { reportId: id });
      } else {
        const r = await withStored(() => api<{ imported: number }>('/api/me/checks', 'POST', { reportIds: [id] }));
        if (!r.imported) {
          await ensureStored(handle, platform);
          await api('/api/me/checks', 'POST', { reportIds: [id] });
        }
      }
      await reload();
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="ih-report-tools-wrap" style={{ display: 'grid', gap: 8, width: '100%' }}>
      <div className="ih-report-tools">
        <button type="button" className="ih-tool" aria-pressed={!!insights?.watching} disabled={busy === 'watch'} onClick={toggleWatch}>
          <EyeIcon /> {insights?.watching ? 'Watching' : 'Watch'}
        </button>
        <button type="button" className="ih-tool" aria-pressed={!!insights?.saved} disabled={busy === 'save'} onClick={toggleSave}>
          <BookmarkIcon filled={!!insights?.saved} /> {insights?.saved ? 'Saved' : 'Save'}
        </button>
        <button type="button" className="ih-tool" onClick={() => window.print()}>
          <PdfIcon /> Download PDF
        </button>
      </div>
      {note ? (
        <p className="ih-toast" role="status">
          {note} {insights?.watching || note.startsWith('Watching') ? <Link className="ih-textlink" href="/account">Open watchlist</Link> : null}
        </p>
      ) : !signedIn && insights ? (
        <p className="ih-toast">Free account needed to watch or save. Checking stays free without one.</p>
      ) : null}
    </div>
  );
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function FollowerChart({ points }: { points: { t: number; followers: number; fakePct: number }[] }) {
  const W = 600;
  const H = 180;
  const pad = { l: 48, r: 12, t: 12, b: 28 };
  const xs = points.map((p) => p.t);
  const ys = points.map((p) => p.followers);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  if (minY === maxY) {
    minY = minY * 0.98;
    maxY = maxY * 1.02 || 1;
  }
  const spanX = maxX - minX || 1;
  const x = (t: number) => pad.l + ((t - minX) / spanX) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - minY) / (maxY - minY)) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.followers).toFixed(1)}`).join(' ');
  const area = `${line} L${x(maxX).toFixed(1)},${H - pad.b} L${x(minX).toFixed(1)},${H - pad.b} Z`;
  const ticks = [minY, (minY + maxY) / 2, maxY];
  const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const label = `Followers from ${compact.format(points[0].followers)} on ${fmtDate(points[0].t)} to ${compact.format(points[points.length - 1].followers)} on ${fmtDate(points[points.length - 1].t)}, ${points.length} checks.`;
  return (
    <svg className="ih-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {ticks.map((v, i) => (
        <g key={i}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#e5e7eb" strokeWidth="1" />
          <text x={pad.l - 8} y={y(v) + 4} textAnchor="end">{compact.format(v)}</text>
        </g>
      ))}
      <path d={area} fill="#e8efff" />
      <path d={line} fill="none" stroke="#2457d6" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p) => (
        <circle key={p.t} cx={x(p.t)} cy={y(p.followers)} r="3.5" fill="#ffffff" stroke="#2457d6" strokeWidth="2">
          <title>{`${fmtDate(p.t)}: ${p.followers.toLocaleString('en-US')} followers, ${p.fakePct}% fake`}</title>
        </circle>
      ))}
      <text x={pad.l} y={H - 8} textAnchor="start">{fmtDate(minX)}</text>
      <text x={W - pad.r} y={H - 8} textAnchor="end">{fmtDate(maxX)}</text>
    </svg>
  );
}

/** Follower history and where this profile ranks among everything checked. */
export function ReportInsights({ insights, fakePct }: { insights: Insights | null; fakePct: number }) {
  if (!insights || !insights.available || !insights.stored || insights.manual) return null;
  const history = insights.history ?? [];
  const rank = insights.percentile;
  return (
    <section className="band" aria-labelledby="insights-title">
      <div className="dh dh-wrap" style={{ background: 'transparent' }}>
        <h2 id="insights-title" className="ih-h2" style={{ marginBottom: 12 }}>History and ranking</h2>
        <div className="ih-insights">
          <div className="ih-card">
            <span className="ih-card__label">Followers over time</span>
            {history.length >= 2 ? (
              <FollowerChart points={history} />
            ) : (
              <p className="ih-muted">
                This is the first check on file. Each new check adds a point here, and watched profiles get one every day.
              </p>
            )}
            {insights.growth ? (
              <p className="ih-growth" data-kind={insights.growth.kind}>{insights.growth.text}</p>
            ) : null}
            <p className="ih-small">
              Checked {insights.checkCount ?? 1} time{insights.checkCount === 1 ? '' : 's'} since{' '}
              {insights.firstCheckedAt ? new Date(insights.firstCheckedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'today'}.
            </p>
          </div>
          <div className="ih-card">
            <span className="ih-card__label">Compared with other profiles</span>
            {rank ? (
              <>
                <span className="ih-big">{rank.pct}%</span>
                <p>
                  More real than <strong>{rank.pct}%</strong> of the {rank.total.toLocaleString('en-US')} profiles checked on isshereal.
                </p>
                <div className="ih-bar" aria-hidden="true"><span style={{ width: `${Math.max(2, rank.pct)}%` }} /></div>
              </>
            ) : (
              <p className="ih-muted">
                Ranking appears once enough profiles have been checked. Estimated fake share here: {fakePct}%.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
