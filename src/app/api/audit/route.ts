import { NextRequest, NextResponse } from 'next/server';
import {
  scrapeInstagramProfile,
  scrapeYouTubeProfile,
  scrapeTikTokProfile,
  scrapeXProfile,
  scrapeRedditProfile,
  scrapeBlueskyProfile,
  calculateProfileScore,
  type ScrapedProfile,
} from '@/lib/audit-engine';
import { saveAuditToEdgeCache, getAuditFromEdgeCache } from '@/lib/audit-store';
import { getVerifiedCreator } from '@/data/verified-creators';
import {
  formatPlatformName,
  normalizePlatform,
  parseProfileInput,
  type SupportedPlatform,
} from '@/lib/handle-parser';
import type { AuditResult } from '@/lib/audit-engine';
import { maybeDb, now } from '@/lib/server/env';
import { persistReport, storedReport, history, growthFinding, type ReportSource } from '@/lib/server/reports';
import { currentUser } from '@/lib/server/session';
import { apiKeyGate } from '@/lib/server/apikey';

/**
 * Store a finished report (permanent links, history), describe growth from
 * the stored history instead of guessing, and file it in the signed-in
 * user's saved checks. Storage problems never block the report itself.
 */
async function finalize(audit: AuditResult, source: ReportSource, req: NextRequest): Promise<AuditResult> {
  try {
    const d = await maybeDb();
    if (!d || !audit.followersCount) return audit;
    await persistReport(d, audit, source);
    if (source !== 'manual') {
      const points = await history(d, audit.id);
      audit.suspiciousSpike = growthFinding(points).text;
    }
    const user = await currentUser(req);
    if (user) {
      await d
        .prepare('INSERT INTO saved_checks (user_id, report_id, saved_at) VALUES (?, ?, ?) ON CONFLICT(user_id, report_id) DO UPDATE SET saved_at = excluded.saved_at')
        .bind(user.id, audit.id.toLowerCase(), now())
        .run();
    }
  } catch (err) {
    console.error('report storage failed', err);
  }
  return audit;
}

/** Signed-in requests must not be cached by shared caches. */
function cacheFor(req: NextRequest, headers: Record<string, string>): Record<string, string> {
  return req.cookies.get('ih_session') ? { 'Cache-Control': 'private, no-store' } : headers;
}

// ── Security & caching constants ─────────────────────────────────────────
const MAX_NUMERIC_VALUE = 100_000_000_000; // 100B cap
const MAX_BODY_SIZE_FIELDS = 12;

const SHORTLINK_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com', 'instagr.am', 'youtu.be']);

const liveCacheHeaders = {
  'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=1800',
};

const noCacheHeaders = {
  'Cache-Control': 'no-store',
};

/** Clamp a numeric input to safe bounds */
function safeNum(val: unknown, fallback: number = 0): number {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (isNaN(n) || !isFinite(n)) return fallback;
  return Math.max(0, Math.min(n, MAX_NUMERIC_VALUE));
}

/** Resolve known social short-links safely before extracting handle. */
async function resolveShortLink(raw: string): Promise<string> {
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return trimmed;
  try {
    const parsedUrl = new URL(trimmed);
    const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
    if (!SHORTLINK_HOSTS.has(host)) return trimmed;

    const res = await fetch(parsedUrl.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(2500),
    });
    const loc = res.headers.get('location');
    if (loc && loc.startsWith('https://')) {
      return loc;
    }
  } catch {
    // Ignore short-link resolution failure
  }
  return trimmed;
}

async function runLiveScrape(platform: SupportedPlatform, cleanHandle: string): Promise<ScrapedProfile | null> {
  switch (platform) {
    case 'youtube':
      return scrapeYouTubeProfile(cleanHandle);
    case 'tiktok':
      return scrapeTikTokProfile(cleanHandle);
    case 'instagram':
      return scrapeInstagramProfile(cleanHandle);
    case 'x':
      return scrapeXProfile(cleanHandle);
    case 'reddit':
      return scrapeRedditProfile(cleanHandle);
    case 'bluesky':
      return scrapeBlueskyProfile(cleanHandle);
    default:
      return null;
  }
}

export async function POST(req: NextRequest) {
  const gate = await apiKeyGate(req);
  if (gate) return gate;
  try {
    const body = (await req.json()) as Record<string, unknown>;

    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > MAX_BODY_SIZE_FIELDS) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { handle = '', followers, following, posts, likes, comments, name, avatarUrl } = body;
    const requestedPlatform = normalizePlatform(typeof body.platform === 'string' ? body.platform : 'instagram');

    if (!handle || typeof handle !== 'string') {
      return NextResponse.json({ error: 'Profile handle is required' }, { status: 400 });
    }

    const resolvedInput = await resolveShortLink(handle);
    const parsed = parseProfileInput(resolvedInput, requestedPlatform);
    const cleanHandle = parsed.handle;
    const platform = parsed.detectedPlatform ?? requestedPlatform;
    const platformDisplay = formatPlatformName(platform);

    if (!cleanHandle) {
      return NextResponse.json({ error: 'Invalid handle format' }, { status: 400 });
    }

    // 1. Check verified real profiles first (platform-scoped)
    const verified = getVerifiedCreator(cleanHandle, platformDisplay);
    if (verified && (!followers || safeNum(followers) === verified.followers)) {
      const audit = calculateProfileScore({
        platform: verified.platform,
        handle: verified.handle,
        name: verified.name,
        followers: verified.followers,
        following: verified.following,
        posts: verified.posts,
        avatarUrl: verified.avatarUrl,
        isVerified: true,
      });
      await saveAuditToEdgeCache(audit);
      await finalize(audit, 'curated', req);
      return NextResponse.json({ success: true, report: audit }, { headers: noCacheHeaders });
    }

    // 2. If user provides explicit numbers from form/verification modal
    if (followers !== undefined && safeNum(followers) > 0) {
      const numFollowers = safeNum(followers);
      const numFollowing = safeNum(following);
      const numPosts = safeNum(posts);
      const sanitizedName = typeof name === 'string' ? name.slice(0, 100).replace(/[<>"'&]/g, '') : cleanHandle;
      const customAvatar =
        typeof avatarUrl === 'string' && avatarUrl.startsWith('https://') && !avatarUrl.includes('ui-avatars.com')
          ? avatarUrl.slice(0, 500)
          : '';

      const audit = calculateProfileScore({
        platform: platformDisplay,
        handle: `@${cleanHandle}`,
        name: sanitizedName,
        followers: numFollowers,
        following: numFollowing,
        posts: numPosts,
        likes: likes ? safeNum(likes) : undefined,
        comments: comments ? safeNum(comments) : undefined,
        avatarUrl: customAvatar,
      });

      await saveAuditToEdgeCache(audit);
      await finalize(audit, 'manual', req);
      return NextResponse.json({ success: true, report: audit }, { headers: noCacheHeaders });
    }

    // 3. Check edge cache before hitting live scrapers
    const cached = await getAuditFromEdgeCache(cleanHandle, platformDisplay);
    if (cached) {
      await finalize(cached, 'live', req);
      return NextResponse.json({ success: true, report: cached }, { headers: noCacheHeaders });
    }

    // 4. Try live scraping based on platform
    const scrapedData = await runLiveScrape(platform, cleanHandle);

    if (scrapedData && scrapedData.followers > 0) {
      const audit = calculateProfileScore({
        platform: platformDisplay,
        handle: scrapedData.handle,
        name: scrapedData.name,
        followers: scrapedData.followers,
        following: scrapedData.following,
        posts: scrapedData.posts,
        likes: scrapedData.likes,
        accountAgeDays: scrapedData.accountAgeDays,
        avatarUrl: scrapedData.avatarUrl,
        isVerified: scrapedData.isVerifiedReal,
      });

      await saveAuditToEdgeCache(audit);
      await finalize(audit, 'live', req);
      return NextResponse.json({ success: true, report: audit }, { headers: noCacheHeaders });
    }

    // 5. Return unverified baseline — NEVER show fake numbers or cache failures
    const baseline = calculateProfileScore({
      platform: platformDisplay,
      handle: `@${cleanHandle}`,
      name: cleanHandle.charAt(0).toUpperCase() + cleanHandle.slice(1),
      followers: 0,
      following: 0,
      posts: 0,
      avatarUrl: '',
    });

    return NextResponse.json(
      {
        success: true,
        report: baseline,
        needsInput: true,
        handle: `@${cleanHandle}`,
        platform,
        message: "We couldn't access this profile automatically. Please enter the real stats below for an accurate audit.",
      },
      { headers: noCacheHeaders },
    );
  } catch (error: unknown) {
    console.error('Audit API error:', error);
    return NextResponse.json({ error: 'An internal error occurred. Please try again.' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const gate = await apiKeyGate(req);
  if (gate) return gate;
  const { searchParams } = new URL(req.url);
  const handleParam = searchParams.get('handle') || searchParams.get('id');
  const requestedPlatform = normalizePlatform(searchParams.get('platform') || 'instagram');

  if (!handleParam) {
    return NextResponse.json({ error: 'Handle or ID is required' }, { status: 400 });
  }

  const resolvedInput = await resolveShortLink(handleParam);
  const parsed = parseProfileInput(resolvedInput, requestedPlatform);
  const cleanHandle = parsed.handle;
  const platform = parsed.detectedPlatform ?? requestedPlatform;
  const platformDisplay = formatPlatformName(platform);

  if (!cleanHandle) {
    return NextResponse.json({ error: 'Invalid handle format' }, { status: 400 });
  }

  // 1. Check in-memory + Cloudflare Edge Cache (platform-scoped), then the
  //    database, which keeps report links working permanently.
  const cached = await getAuditFromEdgeCache(cleanHandle, platformDisplay);
  if (cached) {
    return NextResponse.json({ success: true, report: cached }, { headers: cacheFor(req, liveCacheHeaders) });
  }
  try {
    const d = await maybeDb();
    const stored = d ? await storedReport(d, `${platform}_${cleanHandle}`) : null;
    if (stored && stored.followersCount > 0) {
      return NextResponse.json({ success: true, report: stored }, { headers: cacheFor(req, liveCacheHeaders) });
    }
  } catch (err) {
    console.error('stored report lookup failed', err);
  }

  // 2. Check verified real profiles (platform-scoped)
  const verified = getVerifiedCreator(cleanHandle, platformDisplay);
  if (verified) {
    const audit = calculateProfileScore({
      platform: verified.platform,
      handle: verified.handle,
      name: verified.name,
      followers: verified.followers,
      following: verified.following,
      posts: verified.posts,
      avatarUrl: verified.avatarUrl,
      isVerified: true,
    });
    await saveAuditToEdgeCache(audit);
    await finalize(audit, 'curated', req);
    return NextResponse.json({ success: true, report: audit }, { headers: cacheFor(req, liveCacheHeaders) });
  }

  // 3. Try live scraping
  const scrapedData = await runLiveScrape(platform, cleanHandle);

  if (scrapedData && scrapedData.followers > 0) {
    const audit = calculateProfileScore({
      platform: platformDisplay,
      handle: scrapedData.handle,
      name: scrapedData.name,
      followers: scrapedData.followers,
      following: scrapedData.following,
      posts: scrapedData.posts,
      likes: scrapedData.likes,
      accountAgeDays: scrapedData.accountAgeDays,
      avatarUrl: scrapedData.avatarUrl,
      isVerified: scrapedData.isVerifiedReal,
    });

    await saveAuditToEdgeCache(audit);
    await finalize(audit, 'live', req);
    return NextResponse.json({ success: true, report: audit }, { headers: cacheFor(req, liveCacheHeaders) });
  }

  // 4. Return unverified baseline — NEVER show fake data or cache failure
  const baseline = calculateProfileScore({
    platform: platformDisplay,
    handle: `@${cleanHandle}`,
    name: cleanHandle.charAt(0).toUpperCase() + cleanHandle.slice(1),
    followers: 0,
    following: 0,
    posts: 0,
    avatarUrl: '',
  });

  return NextResponse.json(
    {
      success: true,
      report: baseline,
      needsInput: true,
      handle: `@${cleanHandle}`,
      platform,
    },
    { headers: noCacheHeaders },
  );
}
