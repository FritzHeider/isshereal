import type { AuditResult } from '@/lib/audit-engine';
import { now, type D1Database } from './env';

const SNAPSHOT_GAP_MS = 6 * 60 * 60 * 1000; // at most one history point per 6 hours
const MIN_RANKED = 30; // don't show a percentile until enough profiles have been checked

export type ReportSource = 'live' | 'curated' | 'manual';

export interface Snapshot {
  followers: number;
  following: number | null;
  posts: number | null;
  score: number;
  fake_pct: number;
  taken_at: number;
}

/**
 * Store the latest report for a profile and add a history point when due.
 * Numbers a visitor typed in (manual) never overwrite live or curated data.
 */
export async function persistReport(d: D1Database, audit: AuditResult, source: ReportSource): Promise<void> {
  if (!audit?.id || !audit.followersCount) return; // never store empty placeholders
  const t = now();
  const handle = audit.handle.replace(/^@/, '').toLowerCase();
  await d
    .prepare(
      `INSERT INTO reports (id, platform, handle, data, score, fake_pct, followers, source, check_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, score = excluded.score, fake_pct = excluded.fake_pct,
         followers = excluded.followers, source = excluded.source, check_count = reports.check_count + 1, updated_at = excluded.updated_at
       WHERE excluded.source != 'manual' OR reports.source = 'manual'`,
    )
    .bind(audit.id.toLowerCase(), audit.platform, handle, JSON.stringify(audit), audit.score, audit.fakePct, audit.followersCount, source, t, t)
    .run();

  // Manual numbers are what a visitor typed in; keep them out of the time series.
  if (source === 'manual') return;
  const last = await d
    .prepare('SELECT taken_at FROM snapshots WHERE report_id = ? ORDER BY taken_at DESC LIMIT 1')
    .bind(audit.id.toLowerCase())
    .first<{ taken_at: number }>();
  if (last && t - last.taken_at < SNAPSHOT_GAP_MS) return;
  await d
    .prepare('INSERT INTO snapshots (report_id, followers, following, posts, score, fake_pct, taken_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(audit.id.toLowerCase(), audit.followersCount, audit.followingCount ?? null, audit.postsCount ?? null, audit.score, audit.fakePct, t)
    .run();
}

/** Latest stored live/curated report by id, or by bare handle (any platform, most recent first). */
export async function storedReport(d: D1Database, idOrHandle: string): Promise<AuditResult | null> {
  const key = idOrHandle.replace(/^@/, '').toLowerCase();
  const row = await d
    .prepare(
      `SELECT data FROM reports WHERE (id = ? OR handle = ?) AND source != 'manual'
       ORDER BY (id = ?) DESC, updated_at DESC LIMIT 1`,
    )
    .bind(key, key, key)
    .first<{ data: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.data) as AuditResult;
  } catch {
    return null;
  }
}

export async function history(d: D1Database, reportId: string, limit = 120): Promise<Snapshot[]> {
  const res = await d
    .prepare(
      `SELECT followers, following, posts, score, fake_pct, taken_at FROM
        (SELECT * FROM snapshots WHERE report_id = ? ORDER BY taken_at DESC LIMIT ?) ORDER BY taken_at ASC`,
    )
    .bind(reportId.toLowerCase(), limit)
    .all<Snapshot>();
  return res.results;
}

/**
 * Share of checked profiles with a higher fake share than this one
 * ("more real than X% of profiles checked"). Null until enough profiles exist.
 */
export async function percentile(d: D1Database, fakePct: number): Promise<{ pct: number; total: number } | null> {
  const row = await d
    .prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN fake_pct > ? THEN 1 ELSE 0 END) AS worse FROM reports')
    .bind(fakePct)
    .first<{ total: number; worse: number }>();
  if (!row || row.total < MIN_RANKED) return null;
  return { pct: Math.round(((row.worse ?? 0) / row.total) * 100), total: row.total };
}

export interface GrowthFinding {
  kind: 'jump' | 'drop' | 'steady' | 'new';
  text: string;
}

/**
 * Read the follower history for sudden jumps or drops. Only reports what
 * the stored numbers show; with one point there is nothing to compare yet.
 */
export function growthFinding(points: Snapshot[]): GrowthFinding {
  if (points.length < 2) return { kind: 'new', text: 'First check on file. Follower history builds from here.' };
  let worst: { change: number; from: Snapshot; to: Snapshot } | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a.followers) continue;
    const days = Math.max(1 / 4, (b.taken_at - a.taken_at) / 86_400_000);
    if (days > 14) continue; // only judge short gaps
    const change = (b.followers - a.followers) / a.followers;
    if (!worst || Math.abs(change) > Math.abs(worst.change)) worst = { change, from: a, to: b };
  }
  const span = Math.round((points[points.length - 1].taken_at - points[0].taken_at) / 86_400_000);
  const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (worst && worst.change >= 0.1) {
    return {
      kind: 'jump',
      text: `Followers jumped ${Math.round(worst.change * 100)}% between ${fmtDate(worst.from.taken_at)} and ${fmtDate(worst.to.taken_at)}. Sudden jumps often mean bought followers.`,
    };
  }
  if (worst && worst.change <= -0.1) {
    return {
      kind: 'drop',
      text: `Followers fell ${Math.round(-worst.change * 100)}% between ${fmtDate(worst.from.taken_at)} and ${fmtDate(worst.to.taken_at)}. Platforms purge fake accounts in waves.`,
    };
  }
  return { kind: 'steady', text: `No sudden jumps or drops across ${points.length} checks over ${Math.max(1, span)} day${span === 1 ? '' : 's'}.` };
}
