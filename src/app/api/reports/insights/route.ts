import { NextRequest, NextResponse } from 'next/server';
import { maybeDb } from '@/lib/server/env';
import { history, percentile, growthFinding } from '@/lib/server/reports';
import { currentUser } from '@/lib/server/session';

/**
 * Extra facts for a report page that need stored data:
 * follower history, the growth reading, the percentile among checked
 * profiles, and (when signed in) whether it is saved or watched.
 *   GET /api/reports/insights?id=instagram_natgeo
 */
const ID_RE = /^[a-z0-9_.-]{1,120}$/;

export async function GET(req: NextRequest) {
  const id = (new URL(req.url).searchParams.get('id') || '').trim().toLowerCase();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!ID_RE.test(id)) return NextResponse.json({ error: 'Missing report id' }, { status: 400, headers });

  try {
    const d = await maybeDb();
    if (!d) return NextResponse.json({ available: false }, { headers });

    const row = await d
      .prepare(`SELECT fake_pct, check_count, created_at, source FROM reports WHERE id = ?`)
      .bind(id)
      .first<{ fake_pct: number; check_count: number; created_at: number; source: string }>();
    if (!row) return NextResponse.json({ available: true, stored: false, signedIn: !!(await currentUser(req)) }, { headers });

    const [points, rank, user] = await Promise.all([history(d, id), percentile(d, row.fake_pct), currentUser(req)]);
    let saved = false;
    let watching = false;
    if (user) {
      const [s, w] = await Promise.all([
        d.prepare('SELECT 1 AS x FROM saved_checks WHERE user_id = ? AND report_id = ?').bind(user.id, id).first(),
        d.prepare('SELECT 1 AS x FROM watchlist WHERE user_id = ? AND report_id = ?').bind(user.id, id).first(),
      ]);
      saved = !!s;
      watching = !!w;
    }

    return NextResponse.json(
      {
        available: true,
        stored: true,
        manual: row.source === 'manual',
        firstCheckedAt: row.created_at,
        checkCount: row.check_count,
        history: points.map((p) => ({ t: p.taken_at, followers: p.followers, fakePct: p.fake_pct, score: p.score })),
        growth: row.source === 'manual' ? null : growthFinding(points),
        percentile: rank, // { pct, total } or null when too few profiles
        signedIn: !!user,
        saved,
        watching,
      },
      { headers },
    );
  } catch (err) {
    console.error('insights failed', err);
    return NextResponse.json({ available: false }, { headers });
  }
}
