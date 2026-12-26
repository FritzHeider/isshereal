'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { AuditResult } from '@/lib/audit-engine';

interface Point {
  t: number;
  followers: number;
  fakePct: number;
}
interface Series {
  label: string;
  reportId: string;
  points: Point[];
  growth: { kind: string; text: string } | null;
  color: string;
}

async function loadSeries(r: AuditResult, color: string): Promise<Series> {
  try {
    const res = await fetch(`/api/reports/insights?id=${encodeURIComponent(r.id.toLowerCase())}`, { cache: 'no-store' });
    const d = (await res.json()) as { history?: Point[]; growth?: { kind: string; text: string } | null };
    return { label: r.handle, reportId: r.id, points: d.history ?? [], growth: d.growth ?? null, color };
  } catch {
    return { label: r.handle, reportId: r.id, points: [], growth: null, color };
  }
}

const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/**
 * Follower growth of both profiles on one chart, each indexed to 100 at its
 * own first stored check, so accounts of very different sizes compare fairly.
 */
function GrowthChart({ series }: { series: Series[] }) {
  const W = 720;
  const H = 240;
  const pad = { l: 48, r: 16, t: 14, b: 30 };
  const usable = series.filter((s) => s.points.length >= 2);
  const indexed = usable.map((s) => ({ ...s, idx: s.points.map((p) => ({ t: p.t, v: (p.followers / s.points[0].followers) * 100 })) }));
  const all = indexed.flatMap((s) => s.idx);
  const minX = Math.min(...all.map((p) => p.t));
  const maxX = Math.max(...all.map((p) => p.t));
  let minY = Math.min(100, ...all.map((p) => p.v));
  let maxY = Math.max(100, ...all.map((p) => p.v));
  const spread = Math.max(1, maxY - minY);
  minY -= spread * 0.1;
  maxY += spread * 0.1;
  const x = (t: number) => pad.l + ((t - minX) / (maxX - minX || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - minY) / (maxY - minY)) * (H - pad.t - pad.b);
  const ticks = [minY + spread * 0.1, 100, maxY - spread * 0.1].filter((v, i, a) => a.findIndex((w) => Math.abs(w - v) < spread * 0.05) === i);
  const summary = indexed
    .map((s) => {
      const last = s.idx[s.idx.length - 1].v;
      return `${s.label} ${last >= 100 ? 'up' : 'down'} ${Math.abs(last - 100).toFixed(1)}%`;
    })
    .join(', ');
  return (
    <svg className="ih-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Follower growth since first check: ${summary}.`}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke={Math.abs(v - 100) < 1e-9 ? '#94a3b8' : '#e5e7eb'} strokeDasharray={Math.abs(v - 100) < 1e-9 ? '4 4' : undefined} />
          <text x={pad.l - 8} y={y(v) + 4} textAnchor="end">{`${v >= 100 ? '+' : ''}${(v - 100).toFixed(Math.abs(v - 100) < 10 ? 1 : 0)}%`}</text>
        </g>
      ))}
      {indexed.map((s) => (
        <g key={s.reportId}>
          <path
            d={s.idx.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {s.idx.map((p, i) => (
            <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r="3.5" fill="#ffffff" stroke={s.color} strokeWidth="2">
              <title>{`${s.label}, ${fmtDate(p.t)}: ${s.points[i].followers.toLocaleString('en-US')} followers`}</title>
            </circle>
          ))}
        </g>
      ))}
      <text x={pad.l} y={H - 8} textAnchor="start">{fmtDate(minX)}</text>
      <text x={W - pad.r} y={H - 8} textAnchor="end">{fmtDate(maxX)}</text>
    </svg>
  );
}

export function CompareHistory({ a, b }: { a: AuditResult; b: AuditResult }) {
  const [series, setSeries] = useState<Series[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSeries(null);
    Promise.all([loadSeries(a, '#2457d6'), loadSeries(b, '#c2410c')]).then((s) => {
      if (!cancelled) setSeries(s);
    });
    return () => {
      cancelled = true;
    };
  }, [a, b]);

  if (!series) return null;
  const withHistory = series.filter((s) => s.points.length >= 2);

  return (
    <div className="dh-panel ih-card" style={{ gap: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}>
        <h3 className="ih-h2">Follower growth over time</h3>
        <span className="ih-small">Each line starts at its own first check, so different sizes compare fairly.</span>
      </div>
      {withHistory.length ? (
        <>
          <GrowthChart series={series} />
          <ul role="list" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', padding: 0, margin: 0, listStyle: 'none' }}>
            {series.map((s) => (
              <li key={s.reportId} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span aria-hidden="true" style={{ width: 14, height: 4, borderRadius: 2, background: s.color, display: 'inline-block' }} />
                <Link className="ih-textlink" href={`/report/${encodeURIComponent(s.reportId)}`}>{s.label}</Link>
                <span className="ih-small">
                  {s.points.length >= 2 ? `${s.points.length} checks since ${fmtDate(s.points[0].t)}` : 'not enough history yet'}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="ih-muted">
          No history for these profiles yet. Each check adds a point, and profiles on someone’s{' '}
          <Link className="ih-textlink" href="/account">watchlist</Link> get one every day.
        </p>
      )}
      {series.map((s) =>
        s.growth && s.growth.kind !== 'new' ? (
          <p key={`g-${s.reportId}`} className="ih-growth" data-kind={s.growth.kind}>
            <strong>{s.label}:</strong> {s.growth.text}
          </p>
        ) : null,
      )}
    </div>
  );
}
