import { SAMPLE_REPORTS } from '@/data/content';
import { getVerifiedCreator } from '@/data/verified-creators';
import { calculateProfileScore, parseCount, type AuditResult } from '@/lib/audit-engine';
import { getAuditFromEdgeCache } from '@/lib/audit-store';
import { formatPlatformName } from '@/lib/handle-parser';

/** Normalise a report id or handle the way every report route does. */
export function cleanReportHandle(raw: string): string {
  return (raw || '')
    .replace(/^(ig|instagram|youtube|tiktok|x|twitter|reddit|bluesky|bsky|facebook|linkedin|dating|marketplace|freelance)_/i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .toLowerCase()
    .trim();
}

/**
 * Resolve a profile we already hold (a verified creator on file, or one of
 * the fictional examples) without any network call. Returns null for
 * anything that has to be examined live.
 */
export function resolveKnownReport(cleanHandle: string, platformHint?: string | null): AuditResult | null {
  const platformName = platformHint ? formatPlatformName(platformHint) : undefined;

  // Prefer SAMPLE_REPORTS when the requested platform explicitly matches a sample (e.g. youtube_mrbeast)
  const sample = SAMPLE_REPORTS.find(
    (r) =>
      r.id.toLowerCase() === cleanHandle &&
      (!platformName || r.platform.toLowerCase() === platformName.toLowerCase()),
  );
  if (sample && platformName && !getVerifiedCreator(cleanHandle, platformName)) {
    const followers = parseCount(sample.followers) || 10000;
    const base = calculateProfileScore({
      platform: (sample.platform || 'Instagram') as AuditResult['platform'],
      handle: sample.handle,
      name: sample.name,
      followers,
      following: 450,
      posts: 120,
      avatarUrl: sample.avatarImage,
      isVerified: sample.score > 80,
    });
    return {
      ...base,
      ...sample,
      platform: (sample.platform || 'Instagram') as AuditResult['platform'],
      followersCount: followers,
      followingCount: 450,
      postsCount: 120,
      realPct: 100 - sample.fakePct,
    };
  }

  const verified = getVerifiedCreator(cleanHandle, platformName);
  if (verified) {
    return calculateProfileScore({
      platform: verified.platform as AuditResult['platform'],
      handle: verified.handle,
      name: verified.name,
      followers: verified.followers,
      following: verified.following,
      posts: verified.posts,
      avatarUrl: verified.avatarUrl,
      isVerified: true,
    });
  }

  const fallbackSample = SAMPLE_REPORTS.find((r) => r.id.toLowerCase() === cleanHandle);
  if (fallbackSample && (!platformName || fallbackSample.platform.toLowerCase() === platformName.toLowerCase())) {
    const followers = parseCount(fallbackSample.followers) || 10000;
    const base = calculateProfileScore({
      platform: (fallbackSample.platform || 'Instagram') as AuditResult['platform'],
      handle: fallbackSample.handle,
      name: fallbackSample.name,
      followers,
      following: 450,
      posts: 120,
      avatarUrl: fallbackSample.avatarImage,
      isVerified: fallbackSample.score > 80,
    });
    return {
      ...base,
      ...fallbackSample,
      platform: (fallbackSample.platform || 'Instagram') as AuditResult['platform'],
      followersCount: followers,
      followingCount: 450,
      postsCount: 120,
      realPct: 100 - fallbackSample.fakePct,
    };
  }

  return null;
}

/**
 * Resolve a report for SSR / metadata: checks known profiles first, then
 * Cloudflare edge cache for recently checked live profiles.
 */
export async function resolveReportWithCache(
  cleanHandle: string,
  platformHint?: string | null,
): Promise<AuditResult | null> {
  const known = resolveKnownReport(cleanHandle, platformHint);
  if (known) return known;
  if (!cleanHandle) return null;
  const platformName = formatPlatformName(platformHint || 'instagram');
  return getAuditFromEdgeCache(cleanHandle, platformName);
}
