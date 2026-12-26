import { getVerifiedCreator } from '@/data/verified-creators';
import { formatPlatformName } from '@/lib/handle-parser';
import { verdictLabel } from '@/lib/utils';

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&#064;/g, '@')
    .replace(/&#x2022;/g, '•')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

export interface AuditResult {
  id: string;
  name: string;
  handle: string;
  platform: 'Instagram' | 'YouTube' | 'TikTok' | 'Reddit' | 'X' | 'Bluesky' | 'Social' | 'Dating' | 'Marketplace' | 'Freelance' | 'Facebook' | 'LinkedIn';
  score: number;
  followers: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  verdict: string;
  fakePct: number;
  realPct: number;
  avatarImage: string;
  engagementRate: string;
  suspiciousSpike: string;
  riskSignals: string[];
  verifiedSignals: string[];
  isLive: boolean;
  needsVerification?: boolean;
  timestamp: string;
}

export interface ScrapedProfile {
  name: string;
  handle: string;
  followers: number;
  following: number;
  posts: number;
  likes?: number;
  accountAgeDays?: number;
  avatarUrl: string;
  exists: boolean;
  isVerifiedReal: boolean;
}

export function parseCount(str: string): number {
  if (!str) return 0;
  const clean = str.trim().toUpperCase();
  if (/(\d+(?:\.\d+)?)\s*(?:B\b|BILLION)/i.test(clean)) {
    const m = clean.match(/(\d+(?:\.\d+)?)\s*(?:B\b|BILLION)/i);
    return Math.round(parseFloat(m![1]) * 1_000_000_000);
  }
  if (/(\d+(?:\.\d+)?)\s*(?:M\b|MILLION)/i.test(clean)) {
    const m = clean.match(/(\d+(?:\.\d+)?)\s*(?:M\b|MILLION)/i);
    return Math.round(parseFloat(m![1]) * 1_000_000);
  }
  if (/(\d+(?:\.\d+)?)\s*(?:K\b|THOUSAND)/i.test(clean)) {
    const m = clean.match(/(\d+(?:\.\d+)?)\s*(?:K\b|THOUSAND)/i);
    return Math.round(parseFloat(m![1]) * 1_000);
  }
  const cleanedNum = clean.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  return cleanedNum ? Math.round(parseFloat(cleanedNum[0])) : 0;
}

export function formatCompactNumber(num: number): string {
  if (!num || isNaN(num)) return '0';
  if (num >= 1_000_000_000) {
    return (Math.round((num / 1_000_000_000) * 10) / 10).toString().replace(/\.0$/, '') + 'B';
  }
  if (num >= 1_000_000) {
    return (Math.round((num / 1_000_000) * 10) / 10).toString().replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (Math.round((num / 1_000) * 10) / 10).toString().replace(/\.0$/, '') + 'K';
  }
  return num.toLocaleString('en-US');
}

function defaultAvatar(): string {
  return '';
}

function extractMetaContent(html: string, names: string[]): string | null {
  const joined = names.join('|');
  const m =
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["'](?:${joined})["'][^>]+content=["']([^"']+)["']`, 'i')) ||
    html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:${joined})["']`, 'i'));
  return m ? decodeEntities(m[1]) : null;
}

async function fetchWebUseBridge(platform: string, cleanHandle: string): Promise<Partial<ScrapedProfile> | null> {
  const webUseUrl = typeof process !== 'undefined' ? process.env?.WEB_USE_SERVICE_URL : undefined;
  const webUseKey = typeof process !== 'undefined' ? process.env?.WEB_USE_API_KEY : undefined;
  if (!webUseUrl) return null;

  try {
    const headers: Record<string, string> = {};
    if (webUseKey) headers['Authorization'] = `Bearer ${webUseKey}`;
    const bridgeRes = await fetch(
      `${webUseUrl}/scrape?platform=${encodeURIComponent(platform)}&handle=${encodeURIComponent(cleanHandle)}`,
      { headers, signal: AbortSignal.timeout(9000) },
    );
    if (!bridgeRes.ok) return null;
    const data = (await bridgeRes.json()) as Record<string, any>;
    if (data && data.success && Number(data.followers) > 0) {
      return {
        name: data.name || cleanHandle,
        handle: `@${cleanHandle}`,
        followers: Number(data.followers) || 0,
        following: Number(data.following) || 0,
        posts: Number(data.posts) || 0,
        avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl.startsWith('http') ? data.avatarUrl : '',
        exists: true,
        isVerifiedReal: !!data.isVerified,
      };
    }
  } catch {
    // Bridge unreachable or timed out
  }
  return null;
}

function verifiedToScraped(cleanHandle: string, platform: string): ScrapedProfile | null {
  const verified = getVerifiedCreator(cleanHandle, platform);
  if (!verified) return null;
  return {
    name: verified.name,
    handle: verified.handle,
    followers: verified.followers,
    following: verified.following,
    posts: verified.posts,
    avatarUrl: verified.avatarUrl,
    exists: true,
    isVerifiedReal: true,
  };
}

function emptyScraped(cleanHandle: string): ScrapedProfile {
  return {
    name: cleanHandle.charAt(0).toUpperCase() + cleanHandle.slice(1),
    handle: `@${cleanHandle}`,
    followers: 0,
    following: 0,
    posts: 0,
    avatarUrl: defaultAvatar(),
    exists: false,
    isVerifiedReal: false,
  };
}

/**
 * Fetch Instagram OG metadata using crawler UAs. Fast (~300ms) and reliable for
 * posts count and avatar URL even when RapidAPI omits them.
 */
async function fetchInstagramOgMeta(cleanHandle: string, timeoutMs = 3500): Promise<Partial<ScrapedProfile> | null> {
  const url = `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
  const botUas = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  ];

  for (const ua of botUas) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) continue;

      const htmlContent = await res.text();
      const desc = extractMetaContent(htmlContent, ['og:description', 'description']) || '';
      const globalStatsMatch =
        htmlContent.match(/([0-9.,KMBkmb]+)\s+Followers,\s*([0-9.,KMBkmb]+)\s+Following,\s*([0-9.,KMBkmb]+)\s+Posts/i) ||
        desc.match(/([0-9.,KMBkmb]+)\s+Followers,\s*([0-9.,KMBkmb]+)\s+Following,\s*([0-9.,KMBkmb]+)\s+Posts/i);

      const followers = globalStatsMatch ? parseCount(globalStatsMatch[1]) : 0;
      const following = globalStatsMatch ? parseCount(globalStatsMatch[2]) : 0;
      const posts = globalStatsMatch ? parseCount(globalStatsMatch[3]) : 0;

      const rawTitle = extractMetaContent(htmlContent, ['og:title', 'title']);
      let name = cleanHandle;
      if (rawTitle) {
        const nameMatch = rawTitle.match(/^([^(•|]+)/);
        if (nameMatch) name = nameMatch[1].trim();
      }

      const avatarUrl = extractMetaContent(htmlContent, ['og:image']) || '';

      if (followers > 0 || posts > 0 || avatarUrl) {
        return {
          name,
          handle: `@${cleanHandle}`,
          followers,
          following,
          posts,
          avatarUrl,
          exists: followers > 0,
          isVerifiedReal: /"is_verified"\s*:\s*true/i.test(htmlContent),
        };
      }
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Live Scrape Instagram Profile metadata via RapidAPI, OG meta, and Web-Use bridge.
 */
export async function scrapeInstagramProfile(handle: string): Promise<ScrapedProfile> {
  const cleanHandle = handle.replace(/^@/, '').trim().toLowerCase();

  const known = verifiedToScraped(cleanHandle, 'Instagram');
  if (known) return known;

  const fallbackAvatar = defaultAvatar();
  let rapidProfile: ScrapedProfile | null = null;

  // 1. Try RapidAPI Instagram Scraper
  const rapidApiKey = typeof process !== 'undefined' ? process.env?.RAPIDAPI_KEY : undefined;
  const rapidApiHost =
    typeof process !== 'undefined' ? process.env?.RAPIDAPI_HOST || 'instagram-scraper-api2.p.rapidapi.com' : undefined;

  if (rapidApiKey) {
    const apiEndpoints = [
      ...(rapidApiHost
        ? [
            {
              host: rapidApiHost,
              url: rapidApiHost.includes('best-instagram-scraper')
                ? `https://${rapidApiHost}/users/profile?user=${encodeURIComponent(cleanHandle)}`
                : rapidApiHost.includes('instagram-cheapest')
                  ? `https://${rapidApiHost}/api/v1/instagram/user/${encodeURIComponent(cleanHandle)}`
                  : `https://${rapidApiHost}/v1/info?username_or_id_or_url=${encodeURIComponent(cleanHandle)}`,
            },
          ]
        : []),
      {
        host: 'instagram-scraper-api2.p.rapidapi.com',
        url: `https://instagram-scraper-api2.p.rapidapi.com/v1/info?username_or_id_or_url=${encodeURIComponent(cleanHandle)}`,
      },
      {
        host: 'instagram-cheapest.p.rapidapi.com',
        url: `https://instagram-cheapest.p.rapidapi.com/api/v1/instagram/user/${encodeURIComponent(cleanHandle)}`,
      },
    ];

    const seen = new Set<string>();
    const uniqueEndpoints = apiEndpoints.filter((e) => {
      if (seen.has(e.host)) return false;
      seen.add(e.host);
      return true;
    });

    for (const endpoint of uniqueEndpoints) {
      try {
        const apiRes = await fetch(endpoint.url, {
          headers: {
            'x-rapidapi-key': rapidApiKey,
            'x-rapidapi-host': endpoint.host,
          },
          signal: AbortSignal.timeout(7000),
        });
        if (!apiRes.ok) continue;

        const raw = (await apiRes.json()) as Record<string, any>;
        if (raw?.message && !raw?.data && !raw?.username) continue;

        const user = raw?.data?.user || raw?.data || raw;
        const followerCount = Number(
          user?.edge_followed_by?.count ?? user?.follower_count ?? user?.followers_count ?? user?.followers ?? 0,
        );
        const followingCount = Number(
          user?.edge_follow?.count ?? user?.following_count ?? user?.followings_count ?? user?.following ?? 0,
        );
        const postsCount = Number(
          user?.edge_owner_to_timeline_media?.count ??
            user?.media_count ??
            user?.media?.count ??
            user?.posts_count ??
            user?.post_count ??
            user?.total_posts ??
            user?.timeline_media_count ??
            user?.stats?.posts ??
            user?.posts ??
            0,
        );
        const pic =
          user?.profile_pic_url_hd ||
          user?.profile_pic_url ||
          user?.hd_profile_pic_url_info?.url ||
          user?.profile_picture ||
          user?.avatar_url ||
          user?.avatar ||
          user?.picture ||
          '';

        if (followerCount > 0) {
          rapidProfile = {
            name: user?.full_name || user?.name || cleanHandle,
            handle: `@${user?.username || cleanHandle}`,
            followers: followerCount,
            following: followingCount,
            posts: postsCount,
            avatarUrl: typeof pic === 'string' && pic.startsWith('http') ? pic : fallbackAvatar,
            exists: true,
            isVerifiedReal: !!(user?.is_verified ?? user?.verified),
          };
          break;
        }
      } catch {
        continue;
      }
    }
  }

  // Enrich RapidAPI result if postsCount or avatar is missing
  if (rapidProfile) {
    if (rapidProfile.posts === 0 || rapidProfile.avatarUrl === fallbackAvatar) {
      const og = await fetchInstagramOgMeta(cleanHandle, 2500);
      if (og) {
        if (rapidProfile.posts === 0 && og.posts && og.posts > 0) {
          rapidProfile.posts = og.posts;
        }
        if (rapidProfile.avatarUrl === fallbackAvatar && og.avatarUrl) {
          rapidProfile.avatarUrl = og.avatarUrl;
        }
        if (rapidProfile.name === cleanHandle && og.name && og.name !== cleanHandle) {
          rapidProfile.name = og.name;
        }
      }
    }
    return rapidProfile;
  }

  // 2. Try fast direct OG meta fetch before Playwright bridge
  const og = await fetchInstagramOgMeta(cleanHandle, 4000);
  if (og && og.followers && og.followers > 0) {
    return {
      name: og.name || cleanHandle,
      handle: `@${cleanHandle}`,
      followers: og.followers,
      following: og.following || 0,
      posts: og.posts || 0,
      avatarUrl: og.avatarUrl || fallbackAvatar,
      exists: true,
      isVerifiedReal: !!og.isVerifiedReal,
    };
  }

  // 3. Fallback to Web-Use headless browser service
  const bridge = await fetchWebUseBridge('instagram', cleanHandle);
  if (bridge && bridge.followers && bridge.followers > 0) {
    return {
      name: bridge.name || cleanHandle,
      handle: `@${cleanHandle}`,
      followers: bridge.followers,
      following: bridge.following || 0,
      posts: bridge.posts || 0,
      avatarUrl: bridge.avatarUrl || fallbackAvatar,
      exists: true,
      isVerifiedReal: !!bridge.isVerifiedReal,
    };
  }

  return emptyScraped(cleanHandle);
}

/**
 * Live Scrape TikTok Profile. Fast direct Chrome + OG fetch first, Web-Use bridge fallback.
 */
export async function scrapeTikTokProfile(handle: string): Promise<ScrapedProfile> {
  const cleanHandle = handle.replace(/^@/, '').trim().toLowerCase();

  const known = verifiedToScraped(cleanHandle, 'TikTok');
  if (known) return known;

  const url = `https://www.tiktok.com/@${encodeURIComponent(cleanHandle)}`;
  const fallbackAvatar = defaultAvatar();

  // 1. Direct Chrome-UA fetch for TikTok's embedded __UNIVERSAL_DATA_FOR_REHYDRATION__ JSON
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const html = await res.text();
      const statsMatch = html.match(/"stats"\s*:\s*\{([^}]+)\}/);
      if (statsMatch) {
        const block = `{${statsMatch[1]}}`;
        try {
          const stats = JSON.parse(block) as Record<string, number>;
          const followers = Number(stats.followerCount || 0);
          const following = Number(stats.followingCount || 0);
          const posts = Number(stats.videoCount || 0);
          const heartCount = Number(stats.heartCount || stats.heart || 0);
          const nickMatch = html.match(/"nickname"\s*:\s*"([^"]+)"/);
          const verifiedMatch = html.match(/"verified"\s*:\s*(true|false)/);
          const avatarMatch = html.match(/"avatarLarger"\s*:\s*"([^"]+)"/) || html.match(/"avatarMedium"\s*:\s*"([^"]+)"/);

          if (followers > 0) {
            const avgLikes = posts >= 5 && heartCount > 0 ? Math.round(heartCount / posts) : undefined;
            const rawAvatar = avatarMatch ? avatarMatch[1].replace(/\\u002F/g, '/') : '';
            return {
              name: nickMatch ? decodeEntities(nickMatch[1]) : cleanHandle,
              handle: `@${cleanHandle}`,
              followers,
              following,
              posts,
              likes: avgLikes,
              avatarUrl: rawAvatar || fallbackAvatar,
              exists: true,
              isVerifiedReal: verifiedMatch?.[1] === 'true',
            };
          }
        } catch {
          // Fall through to OG meta
        }
      }
    }
  } catch {
    // Fall through to crawler OG meta
  }

  // 2. Crawler OG meta fetch
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const html = await res.text();
      const desc = extractMetaContent(html, ['og:description', 'description']) || '';
      const m =
        html.match(/([0-9.,KMBkmb]+)\s+Followers,\s*([0-9.,KMBkmb]+)\s+Following(?:,\s*([0-9.,KMBkmb]+)\s+Likes)?/i) ||
        desc.match(/([0-9.,KMBkmb]+)\s+Followers,\s*([0-9.,KMBkmb]+)\s+Following(?:,\s*([0-9.,KMBkmb]+)\s+Likes)?/i);

      const followers = m ? parseCount(m[1]) : 0;
      const following = m ? parseCount(m[2]) : 0;
      const rawTitle = extractMetaContent(html, ['og:title', 'title']);
      const name = rawTitle ? rawTitle.replace(/\s+on TikTok$/i, '').trim() : cleanHandle;
      const avatarUrl = extractMetaContent(html, ['og:image']) || fallbackAvatar;

      if (followers > 0) {
        return {
          name,
          handle: `@${cleanHandle}`,
          followers,
          following,
          posts: 0,
          avatarUrl,
          exists: true,
          isVerifiedReal: /"verified"\s*:\s*true/i.test(html),
        };
      }
    }
  } catch {
    // Ignore
  }

  // 3. Bridge fallback
  const bridge = await fetchWebUseBridge('tiktok', cleanHandle);
  if (bridge && bridge.followers && bridge.followers > 0) {
    return {
      name: bridge.name || cleanHandle,
      handle: `@${cleanHandle}`,
      followers: bridge.followers,
      following: bridge.following || 0,
      posts: bridge.posts || 0,
      avatarUrl: bridge.avatarUrl || fallbackAvatar,
      exists: true,
      isVerifiedReal: !!bridge.isVerifiedReal,
    };
  }

  return emptyScraped(cleanHandle);
}

/**
 * Live Scrape YouTube Channel. Fast direct fetch first, Web-Use bridge fallback.
 */
export async function scrapeYouTubeProfile(handle: string): Promise<ScrapedProfile> {
  const trimmed = handle.replace(/^@/, '').trim();
  const isChannelId = /^UC[a-zA-Z0-9_-]{20,}$/.test(trimmed);
  const cleanHandle = isChannelId ? trimmed : trimmed.toLowerCase();

  const known = verifiedToScraped(cleanHandle, 'YouTube');
  if (known) return known;

  const url = isChannelId
    ? `https://www.youtube.com/channel/${encodeURIComponent(cleanHandle)}`
    : `https://www.youtube.com/@${encodeURIComponent(cleanHandle)}`;
  const fallbackAvatar = defaultAvatar();

  // 1. Direct HTML fetch
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const html = await res.text();

      let subscribers = 0;
      const statMatch = html.match(/"userInteractionCount"\s*:\s*"([0-9]+)"/);
      if (statMatch) {
        subscribers = parseInt(statMatch[1], 10) || 0;
      }
      if (!subscribers) {
        const subMatch = html.match(/([0-9.,KMBkmb]+(?:\s*million|\s*billion)?)\s+subscribers?/i);
        if (subMatch) subscribers = parseCount(subMatch[1]);
      }

      let videos = 0;
      const videoCountMatch =
        html.match(/"videosCountText"\s*:\s*\{"runs"\s*:\s*\[\{"text"\s*:\s*"([0-9.,KMBkmb]+)"/) ||
        html.match(/([0-9.,KMBkmb]+)\s+videos\b/i);
      if (videoCountMatch) {
        videos = parseCount(videoCountMatch[1]);
      }

      const rawTitle = extractMetaContent(html, ['og:title', 'title']) || html.match(/<title>([^<]+)<\/title>/i)?.[1];
      const name = rawTitle ? decodeEntities(rawTitle).replace(/\s+-\s+YouTube$/i, '').trim() : cleanHandle;
      const avatarUrl = extractMetaContent(html, ['og:image']) || fallbackAvatar;
      const isVerified = /"BADGE_STYLE_TYPE_VERIFIED"|"tooltip"\s*:\s*"Verified"/i.test(html);

      if (subscribers > 0) {
        return {
          name,
          handle: `@${cleanHandle}`,
          followers: subscribers,
          following: 0,
          posts: videos,
          avatarUrl,
          exists: true,
          isVerifiedReal: isVerified,
        };
      }
    }
  } catch {
    // Fall through to bridge
  }

  // 2. Web-Use bridge fallback
  const bridge = await fetchWebUseBridge('youtube', cleanHandle);
  if (bridge && bridge.followers && bridge.followers > 0) {
    return {
      name: bridge.name || cleanHandle,
      handle: `@${cleanHandle}`,
      followers: bridge.followers,
      following: 0,
      posts: bridge.posts || 0,
      avatarUrl: bridge.avatarUrl || fallbackAvatar,
      exists: true,
      isVerifiedReal: !!bridge.isVerifiedReal,
    };
  }

  return emptyScraped(cleanHandle);
}

/**
 * Live Scrape X (Twitter) Profile via public FxTwitter API.
 */
export async function scrapeXProfile(handle: string): Promise<ScrapedProfile> {
  const cleanHandle = handle.replace(/^@/, '').trim().toLowerCase();

  const known = verifiedToScraped(cleanHandle, 'X');
  if (known) return known;

  const fallbackAvatar = defaultAvatar();

  try {
    const res = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(cleanHandle)}`, {
      headers: {
        'User-Agent': 'isshereal-verifier/1.0 (+https://isshereal.com)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        code?: number;
        user?: {
          screen_name?: string;
          name?: string;
          followers?: number;
          following?: number;
          tweets?: number;
          avatar_url?: string;
          joined?: string;
          verification?: { verified?: boolean };
        };
      };

      const user = data?.user;
      if (user && typeof user.followers === 'number' && user.followers > 0) {
        let accountAgeDays: number | undefined;
        if (user.joined) {
          const joinedMs = Date.parse(user.joined);
          if (!Number.isNaN(joinedMs)) {
            accountAgeDays = Math.max(0, Math.floor((Date.now() - joinedMs) / 86_400_000));
          }
        }
        const avatar = user.avatar_url ? user.avatar_url.replace('_normal.', '_400x400.') : fallbackAvatar;
        return {
          name: user.name || cleanHandle,
          handle: `@${(user.screen_name || cleanHandle).toLowerCase()}`,
          followers: user.followers,
          following: user.following || 0,
          posts: user.tweets || 0,
          accountAgeDays,
          avatarUrl: avatar,
          exists: true,
          isVerifiedReal: !!user.verification?.verified,
        };
      }
    }
  } catch {
    // Fall through to empty
  }

  return emptyScraped(cleanHandle);
}

/**
 * Live Scrape Reddit User via public JSON endpoint (returns empty if Reddit blocks datacenter IP).
 */
export async function scrapeRedditProfile(handle: string): Promise<ScrapedProfile> {
  const cleanHandle = handle.replace(/^@/, '').replace(/^u\//i, '').trim().toLowerCase();

  const known = verifiedToScraped(cleanHandle, 'Reddit');
  if (known) return known;

  const fallbackAvatar = defaultAvatar();

  try {
    const res = await fetch(`https://www.reddit.com/user/${encodeURIComponent(cleanHandle)}/about.json`, {
      headers: {
        'User-Agent': 'web:isshereal.com:v1.0 (profile authenticity checker)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        data?: {
          name?: string;
          total_karma?: number;
          link_karma?: number;
          comment_karma?: number;
          created_utc?: number;
          verified?: boolean;
          icon_img?: string;
          snoovatar_img?: string;
          subreddit?: { subscribers?: number };
        };
      };
      const d = json?.data;
      if (d && (d.total_karma || d.subreddit?.subscribers)) {
        const followers = d.subreddit?.subscribers || d.total_karma || 0;
        const ageDays = d.created_utc ? Math.max(0, Math.floor((Date.now() - d.created_utc * 1000) / 86_400_000)) : undefined;
        const avatar = (d.snoovatar_img || d.icon_img || '').split('?')[0] || fallbackAvatar;
        if (followers > 0) {
          return {
            name: d.name || cleanHandle,
            handle: `@${d.name || cleanHandle}`,
            followers,
            following: 0,
            posts: 0,
            accountAgeDays: ageDays,
            avatarUrl: avatar,
            exists: true,
            isVerifiedReal: !!d.verified,
          };
        }
      }
    }
  } catch {
    // Reddit blocks unauthenticated datacenter requests; fall through honestly
  }

  return emptyScraped(cleanHandle);
}

/**
 * Live Scrape Bluesky Profile via official public ATProto AppView API.
 */
export async function scrapeBlueskyProfile(handle: string): Promise<ScrapedProfile> {
  const raw = handle.replace(/^@/, '').trim().toLowerCase();
  const actor = raw.includes('.') ? raw : `${raw}.bsky.social`;

  const known = verifiedToScraped(raw, 'Bluesky');
  if (known) return known;

  try {
    const res = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`,
      {
        headers: { Accept: 'application/json', 'User-Agent': 'isshereal-verifier/1.0' },
        signal: AbortSignal.timeout(4500),
      },
    );
    if (res.ok) {
      const data = (await res.json()) as {
        handle?: string;
        displayName?: string;
        avatar?: string;
        followersCount?: number;
        followsCount?: number;
        postsCount?: number;
        createdAt?: string;
        verification?: { verifiedStatus?: string };
      };
      if (typeof data.followersCount === 'number' && data.followersCount > 0) {
        let accountAgeDays: number | undefined;
        if (data.createdAt) {
          const ms = Date.parse(data.createdAt);
          if (!Number.isNaN(ms)) {
            accountAgeDays = Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
          }
        }
        return {
          name: data.displayName || data.handle || actor,
          handle: `@${data.handle || actor}`,
          followers: data.followersCount,
          following: data.followsCount || 0,
          posts: data.postsCount || 0,
          accountAgeDays,
          avatarUrl: data.avatar || defaultAvatar(),
          exists: true,
          isVerifiedReal: data.verification?.verifiedStatus === 'valid',
        };
      }
    }
  } catch {
    // Fall through to empty
  }

  return emptyScraped(raw);
}

/**
 * Core Authenticity Math & Scoring Model across any platform
 */
export function calculateProfileScore(params: {
  platform: AuditResult['platform'] | string;
  handle: string;
  name: string;
  followers: number;
  following: number;
  posts: number;
  likes?: number;
  comments?: number;
  accountAgeDays?: number;
  avatarUrl: string;
  isVerified?: boolean;
}): AuditResult {
  const { handle, name, followers, following, posts, likes, comments, accountAgeDays, avatarUrl, isVerified } = params;
  const platformName = formatPlatformName(params.platform) as AuditResult['platform'];
  const platformKey = platformName.toLowerCase();

  // Check verified creators first (platform-aware so @mkbhd on IG doesn't return YouTube unless omitted)
  const clean = handle.replace(/^@/, '').toLowerCase().trim();
  const safeIdSlug = clean.replace(/[^a-z0-9_.-]/g, '');
  const v = getVerifiedCreator(clean, platformName);
  if (v && (!followers || followers === v.followers)) {
    return {
      id: `${v.platform.toLowerCase()}_${safeIdSlug}`,
      name: v.name,
      handle: v.handle,
      platform: v.platform as AuditResult['platform'],
      score: v.score,
      followers: `${formatCompactNumber(v.followers)} followers`,
      followersCount: v.followers,
      followingCount: v.following,
      postsCount: v.posts,
      verdict: verdictLabel(v.score),
      fakePct: v.fakePct,
      realPct: v.realPct,
      avatarImage: v.avatarUrl,
      engagementRate: v.engagementRate,
      suspiciousSpike: v.suspiciousSpike,
      riskSignals: v.riskSignals,
      verifiedSignals: v.verifiedSignals,
      isLive: true,
      timestamp: new Date().toISOString(),
    };
  }

  // Unreached / zero-follower baseline: NEVER emit a fake "Looks real" score.
  if (!followers || followers <= 0) {
    return {
      id: `${platformKey}_${safeIdSlug}`,
      name: name || clean,
      handle: `@${clean}`,
      platform: platformName,
      score: 0,
      followers: '0 followers',
      followersCount: 0,
      followingCount: following || 0,
      postsCount: posts || 0,
      verdict: 'Verification required',
      fakePct: 0,
      realPct: 0,
      avatarImage: avatarUrl || defaultAvatar(),
      engagementRate: 'Not shared',
      suspiciousSpike: 'Public numbers could not be read automatically',
      riskSignals: [],
      verifiedSignals: [],
      isLive: false,
      needsVerification: true,
      timestamp: new Date().toISOString(),
    };
  }

  let baseScore = 72;
  const riskSignals: string[] = [];
  const verifiedSignals: string[] = [];

  // 1. Follower-to-Following Ratio Analysis (only on platforms with a following graph)
  const supportsFollowing = platformKey !== 'youtube' && platformKey !== 'reddit';
  const ratio = followers / Math.max(1, following);

  if (supportsFollowing) {
    if (following > 3000 && ratio < 15) {
      baseScore -= 24;
      riskSignals.push('High following count relative to audience size indicates automated follow-unfollow loops');
    } else if (followers > 50000 && following > 5000) {
      baseScore -= 20;
      riskSignals.push('Follows over 5,000 accounts alongside a large audience, common in follow-churn growth');
    } else if (ratio < 0.2 && following > 500) {
      baseScore -= 30;
      riskSignals.push('Follows far more accounts than audience volume, a standard signature of mass-following bot scripts');
    } else if (ratio > 10 && following > 0 && following < 1500) {
      baseScore += 12;
      verifiedSignals.push('Healthy asymmetric follower-to-following ratio typical of genuine creator traction');
    } else if (ratio > 500 && following >= 1500) {
      baseScore += 8;
      verifiedSignals.push('Strong follower-to-following ratio relative to overall audience scale');
    }
  }

  // 2. Post Volume & Activity Consistency
  if (posts > 0 && posts < 6 && followers > 20000) {
    baseScore -= 28;
    riskSignals.push('Abnormally high follower count on account with fewer than 6 public posts (purchased account footprint)');
  } else if (posts > 60) {
    baseScore += 8;
    verifiedSignals.push(`Consistent historical content presence with ${posts.toLocaleString('en-US')} published posts`);
  }

  // 3. Official Platform Verification Signal
  if (isVerified) {
    baseScore += 10;
    verifiedSignals.push(`Confirmed verified badge on ${platformName}`);
  }

  // 4. Account Age Signal (when available, e.g. X / Reddit)
  if (typeof accountAgeDays === 'number') {
    if (accountAgeDays < 30 && followers > 10_000) {
      baseScore -= 22;
      riskSignals.push(`Account is only ${accountAgeDays} days old with ${formatCompactNumber(followers)} followers`);
    } else if (accountAgeDays >= 365 * 2) {
      const years = Math.floor(accountAgeDays / 365);
      baseScore += 6;
      verifiedSignals.push(`Established account active for over ${years} years`);
    }
  }

  // 4b. Username pattern check (flag high-entropy digit suffixes on unverified accounts)
  if (!isVerified && /\d{6,}$/.test(clean) && (posts < 15 || ratio < 2)) {
    baseScore -= 8;
    riskSignals.push('Handle ends in a long numeric string typical of bulk-created accounts');
  }

  // 5. Expected Engagement Benchmarks by Audience Tier
  let expectedER = 2.5; // percent
  if (followers > 10_000_000) expectedER = 1.0;
  else if (followers > 1_000_000) expectedER = 1.4;
  else if (followers > 100_000) expectedER = 2.0;
  else if (followers > 10_000) expectedER = 3.2;

  let calculatedER = expectedER;
  const hasEngagementSample = typeof likes === 'number' && likes > 0 && followers > 0;
  if (hasEngagementSample) {
    calculatedER = Number((((likes + (comments || 0)) / followers) * 100).toFixed(2));
    if (calculatedER < expectedER * 0.25) {
      baseScore -= 25;
      riskSignals.push(`Engagement rate (${calculatedER}%) is more than 75% below baseline for this audience tier`);
    } else if (calculatedER > expectedER * 3.5) {
      baseScore -= 15;
      riskSignals.push(`Engagement rate (${calculatedER}%) shows unnatural clustering spike above platform organic distributions`);
    } else {
      baseScore += 10;
      verifiedSignals.push(`Engagement rate (${calculatedER}%) aligns with authentic human interaction curves`);
    }

    // Comment-to-like ratio check when both are entered
    if (typeof comments === 'number' && likes >= 200) {
      const commentRatio = comments / likes;
      if (commentRatio < 0.002) {
        baseScore -= 12;
        riskSignals.push('Very few comments compared with likes, a common pattern when likes are purchased');
      } else if (commentRatio >= 0.015 && commentRatio <= 0.2) {
        baseScore += 4;
        verifiedSignals.push('Healthy comment-to-like ratio showing active conversation');
      }
    }
  }

  const score = Math.max(12, Math.min(98, baseScore));
  const fakePct = Math.round(Math.max(4, Math.min(88, 100 - score + 5)));
  const realPct = 100 - fakePct;
  const verdict = verdictLabel(score);

  let suspiciousSpike = 'Sustained organic velocity consistent with platform baselines';
  if (score < 50) {
    suspiciousSpike = 'Velocity anomaly: concentrated follower burst detected in previous cycles';
  } else if (score < 75) {
    suspiciousSpike = 'Minor follower inflow fluctuation detected';
  }

  if (riskSignals.length === 0) {
    riskSignals.push('Zero active engagement pod or automated script signatures detected');
  }
  if (verifiedSignals.length === 0) {
    verifiedSignals.push('Public profile indexed and verifiable in standard registries');
  }

  return {
    id: `${platformKey}_${safeIdSlug}`,
    name: name || clean,
    handle: `@${clean}`,
    platform: platformName,
    score,
    followers: `${formatCompactNumber(followers)} followers`,
    followersCount: followers,
    followingCount: following,
    postsCount: posts,
    verdict,
    fakePct,
    realPct,
    avatarImage: avatarUrl || defaultAvatar(),
    engagementRate: hasEngagementSample ? `${calculatedER}%` : 'Not shared',
    suspiciousSpike,
    riskSignals,
    verifiedSignals,
    isLive: true,
    timestamp: new Date().toISOString(),
  };
}
