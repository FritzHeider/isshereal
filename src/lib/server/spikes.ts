import type { D1Database } from './env';

export interface Spike {
  reportId: string;
  handle: string;
  platform: string;
  name: string | null;
  avatar: string | null;
  fakePct: number;
  score: number;
  from: number;
  to: number;
  fromAt: number;
  toAt: number;
  changePct: number;
}

const DAY = 86_400_000;

/**
 * Largest follower jumps and drops between two consecutive stored checks
 * of the same profile (checks at most 14 days apart, profiles with at least
 * 1,000 followers), over the last `days` days. One row per profile: its
 * biggest move. Only live and on-file numbers are used, never figures a
 * visitor typed in.
 */
export async function recentSpikes(d: D1Database, days = 30, minChange = 0.05): Promise<{ jumps: Spike[]; drops: Spike[]; tracked: number }> {
  const since = Date.now() - days * DAY;
  const res = await d
    .prepare(
      `WITH s AS (
         SELECT report_id, followers, taken_at,
                LAG(followers) OVER (PARTITION BY report_id ORDER BY taken_at) AS prev_f,
                LAG(taken_at)  OVER (PARTITION BY report_id ORDER BY taken_at) AS prev_t
         FROM snapshots WHERE taken_at > ?
       )
       SELECT s.report_id, r.handle, r.platform, r.data, r.fake_pct, r.score,
              s.prev_f, s.followers, s.prev_t, s.taken_at,
              (s.followers - s.prev_f) * 1.0 / s.prev_f AS change
       FROM s JOIN reports r ON r.id = s.report_id
       WHERE r.source != 'manual' AND s.prev_f >= 1000 AND s.taken_at - s.prev_t <= ?
         AND ABS((s.followers - s.prev_f) * 1.0 / s.prev_f) >= ?
       ORDER BY ABS(change) DESC LIMIT 200`,
    )
    .bind(since, 14 * DAY, minChange)
    .all<{
      report_id: string;
      handle: string;
      platform: string;
      data: string;
      fake_pct: number;
      score: number;
      prev_f: number;
      followers: number;
      prev_t: number;
      taken_at: number;
      change: number;
    }>();

  const tracked = await d
    .prepare('SELECT COUNT(DISTINCT report_id) AS n FROM snapshots WHERE taken_at > ?')
    .bind(since)
    .first<{ n: number }>();

  const seen = new Set<string>();
  const jumps: Spike[] = [];
  const drops: Spike[] = [];
  for (const r of res.results) {
    if (seen.has(r.report_id)) continue;
    seen.add(r.report_id);
    let name: string | null = null;
    let avatar: string | null = null;
    try {
      const data = JSON.parse(r.data) as { name?: string; avatarImage?: string };
      name = data.name ?? null;
      avatar = data.avatarImage ?? null;
    } catch {
      /* keep nulls */
    }
    const spike: Spike = {
      reportId: r.report_id,
      handle: r.handle,
      platform: r.platform,
      name,
      avatar,
      fakePct: r.fake_pct,
      score: r.score,
      from: r.prev_f,
      to: r.followers,
      fromAt: r.prev_t,
      toAt: r.taken_at,
      changePct: Math.round(r.change * 1000) / 10,
    };
    (spike.changePct > 0 ? jumps : drops).push(spike);
  }
  return { jumps: jumps.slice(0, 25), drops: drops.slice(0, 25), tracked: tracked?.n ?? 0 };
}
