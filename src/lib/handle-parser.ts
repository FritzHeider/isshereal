/**
 * Shared profile input parser for both client forms and server API routes.
 * Recognizes handles, @handles, and full profile/post URLs across platforms
 * while preserving legitimate characters such as hyphens (YouTube, Reddit).
 */

export type SupportedPlatform =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'x'
  | 'reddit'
  | 'bluesky'
  | 'facebook'
  | 'linkedin'
  | 'dating'
  | 'marketplace'
  | 'freelance';

export const ALLOWED_PLATFORMS: readonly SupportedPlatform[] = [
  'instagram',
  'tiktok',
  'youtube',
  'x',
  'reddit',
  'bluesky',
  'facebook',
  'linkedin',
  'dating',
  'marketplace',
  'freelance',
];

const DISPLAY_NAME: Record<SupportedPlatform, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  x: 'X',
  reddit: 'Reddit',
  bluesky: 'Bluesky',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  dating: 'Dating',
  marketplace: 'Marketplace',
  freelance: 'Freelance',
};

const MAX_HANDLE_LENGTH = 64;

/** Canonical display name for a platform identifier. */
export function formatPlatformName(raw: string): string {
  const norm = raw.toLowerCase().trim() as SupportedPlatform;
  return DISPLAY_NAME[norm] ?? (raw.charAt(0).toUpperCase() + raw.slice(1));
}

/** Validate and normalize a platform string against the allowlist. */
export function normalizePlatform(raw?: string | null, fallback: SupportedPlatform = 'instagram'): SupportedPlatform {
  const lower = (raw || '').toLowerCase().trim();
  if (lower === 'twitter') return 'x';
  if (lower === 'bsky') return 'bluesky';
  if (lower === 'fiverr' || lower === 'upwork') return 'freelance';
  if (lower === 'tinder' || lower === 'bumble' || lower === 'hinge') return 'dating';
  return (ALLOWED_PLATFORMS as readonly string[]).includes(lower) ? (lower as SupportedPlatform) : fallback;
}

/** Infer platform from a pasted URL or domain-prefixed string. */
export function detectPlatformFromInput(raw: string): SupportedPlatform | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('instagram.com') || s.includes('instagr.am')) return 'instagram';
  if (s.includes('tiktok.com')) return 'tiktok';
  if (s.includes('youtube.com') || s.includes('youtu.be')) return 'youtube';
  if (/(^|[\s/\.])(x\.com|twitter\.com)\b/.test(s)) return 'x';
  if (s.includes('reddit.com') || s.includes('redd.it')) return 'reddit';
  if (s.includes('bsky.app') || s.includes('bsky.social')) return 'bluesky';
  if (s.includes('facebook.com') || s.includes('fb.com')) return 'facebook';
  if (s.includes('linkedin.com')) return 'linkedin';
  if (s.includes('tinder.com') || s.includes('hinge.co') || s.includes('bumble.com')) return 'dating';
  if (s.includes('ebay.com') || s.includes('etsy.com') || s.includes('depop.com') || s.includes('poshmark.com')) return 'marketplace';
  if (s.includes('fiverr.com') || s.includes('upwork.com')) return 'freelance';
  return null;
}

function cleanSegment(seg: string, preserveCase = false): string {
  const stripped = seg
    .replace(/^@/, '')
    .split(/[?#\s]/)[0]
    .replace(/[^a-zA-Z0-9_.:-]/g, '')
    .slice(0, MAX_HANDLE_LENGTH);
  return preserveCase ? stripped : stripped.toLowerCase();
}

/**
 * Parse a handle or profile URL into a clean handle + inferred platform.
 * Handles URLs with or without protocol, /@handle, /c/name, /user/name,
 * /channel/id, /u/name, /in/name, /freelancers/id, and post URLs like
 * x.com/handle/status/123 or tiktok.com/@handle/video/123.
 */
export function parseProfileInput(
  raw: string,
  fallbackPlatform: SupportedPlatform = 'instagram',
): { handle: string; platform: SupportedPlatform; detectedPlatform: SupportedPlatform | null } {
  const trimmed = (raw || '').trim();
  const detectedPlatform = detectPlatformFromInput(trimmed);
  const platform = detectedPlatform ?? fallbackPlatform;

  if (!trimmed) {
    return { handle: '', platform, detectedPlatform };
  }

  // Strip protocol and common mobile/www subdomains
  const withoutProto = trimmed.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.|mobile\.|old\.)+/i, '');

  // Check if input looks like a domain/path
  const slashIdx = withoutProto.indexOf('/');
  const firstPart = slashIdx === -1 ? withoutProto : withoutProto.slice(0, slashIdx);
  const looksLikeDomain =
    slashIdx !== -1 &&
    detectedPlatform !== null &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(firstPart.split(':')[0]);

  if (!looksLikeDomain) {
    // Plain handle or @handle (or domain without path, though we avoid returning bare domains)
    if (looksLikeDomainOnly(withoutProto)) {
      return { handle: '', platform, detectedPlatform };
    }
    return { handle: cleanSegment(trimmed), platform, detectedPlatform };
  }

  const domain = firstPart.toLowerCase();
  const path = withoutProto.slice(slashIdx + 1).replace(/^\/+/, '');
  const segments = path.split('/').filter(Boolean);

  if (segments.length === 0) {
    return { handle: '', platform, detectedPlatform };
  }

  // Platform-specific path extraction
  if (domain.includes('youtube.com')) {
    const first = segments[0].toLowerCase();
    if (first === 'channel' && segments[1]) {
      // YouTube UC... channel IDs are case-sensitive
      return { handle: cleanSegment(segments[1], true), platform: 'youtube', detectedPlatform };
    }
    if ((first === 'c' || first === 'user') && segments[1]) {
      return { handle: cleanSegment(segments[1]), platform: 'youtube', detectedPlatform };
    }
    if (first.startsWith('@')) {
      return { handle: cleanSegment(segments[0]), platform: 'youtube', detectedPlatform };
    }
    if (first === 'watch' || first === 'shorts' || first === 'results' || first === 'feed') {
      return { handle: '', platform: 'youtube', detectedPlatform };
    }
    return { handle: cleanSegment(segments[0]), platform: 'youtube', detectedPlatform };
  }

  if (domain.includes('bsky.app')) {
    const first = segments[0].toLowerCase();
    if (first === 'profile' && segments[1]) {
      return { handle: cleanSegment(segments[1]), platform: 'bluesky', detectedPlatform };
    }
  }

  if (domain.includes('reddit.com')) {
    const first = segments[0].toLowerCase();
    if ((first === 'user' || first === 'u') && segments[1]) {
      return { handle: cleanSegment(segments[1]), platform: 'reddit', detectedPlatform };
    }
    if (first === 'r' && segments[1]) {
      return { handle: cleanSegment(segments[1]), platform: 'reddit', detectedPlatform };
    }
  }

  if (domain.includes('linkedin.com')) {
    const first = segments[0].toLowerCase();
    if ((first === 'in' || first === 'company') && segments[1]) {
      return { handle: cleanSegment(segments[1]), platform: 'linkedin', detectedPlatform };
    }
  }

  if (domain.includes('upwork.com')) {
    const first = segments[0].toLowerCase();
    if (first === 'freelancers' && segments[1]) {
      return { handle: cleanSegment(segments[1].replace(/^~/, '')), platform: 'freelance', detectedPlatform };
    }
  }

  if (domain.includes('instagram.com') || domain.includes('instagr.am')) {
    const first = segments[0].toLowerCase();
    if (['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'direct'].includes(first)) {
      // /stories/<username>/<id> carries the username in segments[1]
      if (first === 'stories' && segments[1]) {
        return { handle: cleanSegment(segments[1]), platform: 'instagram', detectedPlatform };
      }
      return { handle: '', platform: 'instagram', detectedPlatform };
    }
  }

  if (domain.includes('x.com') || domain.includes('twitter.com')) {
    const first = segments[0].toLowerCase();
    if (['home', 'explore', 'search', 'i', 'intent', 'hashtag', 'settings'].includes(first)) {
      return { handle: '', platform: 'x', detectedPlatform };
    }
  }

  return { handle: cleanSegment(segments[0]), platform, detectedPlatform };
}

function looksLikeDomainOnly(s: string): boolean {
  return /^(https?:\/\/)?(www\.|m\.|old\.)?(instagram\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|reddit\.com|facebook\.com|linkedin\.com|fiverr\.com|upwork\.com)\/?$/i.test(
    s.trim(),
  );
}

/** Extract platform from a report ID prefix like `tiktok_duolingo` or `ig_nike`. */
export function platformFromReportId(id: string): SupportedPlatform | null {
  const m = (id || '').toLowerCase().match(/^(ig|instagram|tiktok|youtube|x|twitter|reddit|bluesky|bsky|facebook|linkedin|dating|marketplace|freelance)_/);
  if (!m) return null;
  if (m[1] === 'ig') return 'instagram';
  return normalizePlatform(m[1]);
}
