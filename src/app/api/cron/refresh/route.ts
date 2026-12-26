import { NextRequest, NextResponse } from 'next/server';
import { appEnv, now, siteUrl } from '@/lib/server/env';
import { persistReport } from '@/lib/server/reports';
import { sendWatchlistAlert, type AlertItem } from '@/lib/server/email';
import { sha256 } from '@/lib/server/crypto';
import {
  calculateProfileScore,
  scrapeInstagramProfile,
  scrapeTikTokProfile,
  scrapeYouTubeProfile,
  scrapeXProfile,
  scrapeRedditProfile,
  scrapeBlueskyProfile,
  type AuditResult,
  type ScrapedProfile,
} from '@/lib/audit-engine';
import { formatPlatformName } from '@/lib/handle-parser';

/**
 * Daily refresh, called by the worker's scheduled() handler with the
 * x-cron-secret header. Re-checks every watched profile (oldest first,
 * capped per run), stores a new history point, and emails watchers when
 * followers jump or fall 10%+ or the fake share rises 10+ points.
 * At most one alert email per user per day.
 */
const MAX_PER_RUN = 40;
const DAY = 24 * 60 * 60 * 1000;

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function scrape(platform: string, handle: string): Promise<ScrapedProfile | null> {
  switch (platform.toLowerCase()) {
    case 'youtube':
      return scrapeYouTubeProfile(handle);
    case 'tiktok':
      return scrapeTikTokProfile(handle);
    case 'instagram':
      return scrapeInstagramProfile(handle);
    case 'x':
      return scrapeXProfile(handle);
    case 'reddit':
      return scrapeRedditProfile(handle);
    case 'bluesky':
      return scrapeBlueskyProfile(handle);
    default:
      return null;
  }
}

async function rescrape(platform: string, handle: string): Promise<AuditResult | null> {
  const data = await scrape(platform, handle);
  if (!data || !(data.followers > 0)) return null;
  return calculateProfileScore({
    platform: formatPlatformName(platform),
    handle: data.handle,
    name: data.name,
    followers: data.followers,
    following: data.following,
    posts: data.posts,
    likes: data.likes,
    accountAgeDays: data.accountAgeDays,
    avatarUrl: data.avatarUrl,
    isVerified: data.isVerifiedReal,
  });
}

export async function POST(req: NextRequest) {
  const env = await appEnv();
  const given = req.headers.get('x-cron-secret') || '';
  if (!env.CRON_SECRET || !given || !timingSafeEqual(await sha256(given), await sha256(env.CRON_SECRET))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (!env.DB) return NextResponse.json({ error: 'No database' }, { status: 503 });
  const d = env.DB;
  const t = now();

  // Housekeeping: expired sessions, tokens and rate-limit windows.
  await d.batch([
    d.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    d.prepare('DELETE FROM email_tokens WHERE expires_at < ?').bind(t - DAY),
    d.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(t),
  ]);

  const due = await d
    .prepare(
      `SELECT DISTINCT r.id, r.platform, r.handle, r.followers, r.fake_pct FROM reports r
       JOIN watchlist w ON w.report_id = r.id
       WHERE r.source != 'manual' AND r.updated_at < ?
       ORDER BY r.updated_at ASC LIMIT ?`,
    )
    .bind(t - 20 * 60 * 60 * 1000, MAX_PER_RUN)
    .all<{ id: string; platform: string; handle: string; followers: number; fake_pct: number }>();

  let refreshed = 0;
  let failed = 0;
  const changes = new Map<string, { before: { followers: number; fake_pct: number }; after: AuditResult }>();

  for (const r of due.results) {
    try {
      const audit = await rescrape(r.platform, r.handle);
      if (!audit || audit.id.toLowerCase() !== r.id) {
        failed++;
        continue;
      }
      await persistReport(d, audit, 'live');
      refreshed++;
      changes.set(r.id, { before: { followers: r.followers, fake_pct: r.fake_pct }, after: audit });
    } catch (err) {
      failed++;
      console.error('cron refresh failed', r.id, err);
    }
  }

  // Work out who to alert.
  const alerts = new Map<string, { email: string; items: AlertItem[] }>();
  const watchedIds = [...changes.keys()];
  if (watchedIds.length && env.EMAIL) {
    const placeholders = watchedIds.map(() => '?').join(',');
    const watchers = await d
      .prepare(
        `SELECT w.user_id, w.report_id, w.last_alert_at, u.email FROM watchlist w JOIN users u ON u.id = w.user_id
         WHERE w.report_id IN (${placeholders}) AND w.alerts = 1 AND u.alert_emails = 1 AND u.email_verified_at IS NOT NULL`,
      )
      .bind(...watchedIds)
      .all<{ user_id: string; report_id: string; last_alert_at: number | null; email: string }>();

    for (const w of watchers.results) {
      if (w.last_alert_at && t - w.last_alert_at < DAY) continue;
      const c = changes.get(w.report_id);
      if (!c) continue;
      const lines: string[] = [];
      const f0 = c.before.followers;
      const f1 = c.after.followersCount;
      if (f0 > 0) {
        const pct = ((f1 - f0) / f0) * 100;
        if (pct >= 10) lines.push(`Followers up ${Math.round(pct)}% (${f0.toLocaleString('en-US')} → ${f1.toLocaleString('en-US')}).`);
        if (pct <= -10) lines.push(`Followers down ${Math.round(-pct)}% (${f0.toLocaleString('en-US')} → ${f1.toLocaleString('en-US')}).`);
      }
      const fakeDelta = c.after.fakePct - c.before.fake_pct;
      if (fakeDelta >= 10) lines.push(`Estimated fake share up ${fakeDelta} points, now ${c.after.fakePct}%.`);
      if (!lines.length) continue;
      const entry = alerts.get(w.user_id) ?? { email: w.email, items: [] };
      entry.items.push({ handle: c.after.handle, platform: c.after.platform, reportId: c.after.id, lines });
      alerts.set(w.user_id, entry);
    }
  }

  let emailed = 0;
  const base = siteUrl(env, req.url);
  for (const [userId, a] of alerts) {
    try {
      await sendWatchlistAlert(env, a.email, a.items, base);
      const ids = a.items.map((i) => i.reportId.toLowerCase());
      await d
        .prepare(`UPDATE watchlist SET last_alert_at = ? WHERE user_id = ? AND report_id IN (${ids.map(() => '?').join(',')})`)
        .bind(t, userId, ...ids)
        .run();
      emailed++;
    } catch (err) {
      console.error('alert email failed', userId, err);
    }
  }

  return NextResponse.json({ ok: true, due: due.results.length, refreshed, failed, emailed });
}
