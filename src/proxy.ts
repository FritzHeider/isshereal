import { NextRequest, NextResponse } from 'next/server';

// ── Rate limiter (sliding window per IP, bounded memory) ──────────────────
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 60;        // requests per window
const RATE_WINDOW_MS = 60_000; // 1 minute
const MAX_RATE_ENTRIES = 5000;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (rateMap.size > MAX_RATE_ENTRIES) {
    for (const [k, v] of rateMap) {
      if (now > v.resetAt) rateMap.delete(k);
    }
    if (rateMap.size > MAX_RATE_ENTRIES) rateMap.clear();
  }
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT;
}

const ALLOWED_ORIGINS = [
  'https://isshereal.com',
  'https://www.isshereal.com',
  'https://isshereal.blueloke.workers.dev',
];

// ── Security headers applied to every response ───────────────────────────
const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://*.googletagmanager.com https://awebchatbot.blueloke.workers.dev",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://ui-avatars.com https://*.cdninstagram.com https://*.fbcdn.net https://*.ytimg.com https://*.ggpht.com https://*.googleusercontent.com https://*.tiktokcdn.com https://*.tiktokcdn-eu.com https://*.tiktokcdn-us.com https://pbs.twimg.com https://cdn.bsky.app https://*.redd.it https://*.redditstatic.com https://www.google-analytics.com https://*.googletagmanager.com",
    "font-src 'self'",
    "connect-src 'self' https://www.instagram.com https://www.tiktok.com https://www.youtube.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://awebchatbot.blueloke.workers.dev",
    "frame-src 'self' https://www.googletagmanager.com https://awebchatbot.blueloke.workers.dev",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join('; '),
};

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ── Rate-limit API routes ──────────────────────────────────────────────
  if (pathname.startsWith('/api/')) {
    const ip =
      request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';

    // Requests with an isshereal API key are limited per key in the route
    // (see src/lib/server/apikey.ts); invalid keys are refused there.
    const keyed = pathname === '/api/audit' && /^Bearer\s+ih_live_/.test(request.headers.get('authorization') || '');

    if (!keyed && isRateLimited(ip)) {
      return new NextResponse(
        JSON.stringify({ error: 'Too many requests. Please try again later.' }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': '60',
            ...SECURITY_HEADERS,
          },
        },
      );
    }

    // Cross-site request check for state-changing API calls. Browsers send
    // Origin on POST/PATCH/DELETE; a request from another site is refused.
    // Server-to-server calls (the scheduled job) send no Origin.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      const origin = request.headers.get('origin');
      if (origin && origin !== request.nextUrl.origin && !ALLOWED_ORIGINS.includes(origin)) {
        return new NextResponse(JSON.stringify({ error: 'Cross-site request refused' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS },
        });
      }
    }

    if (request.url.length > 2048) {
      return new NextResponse(
        JSON.stringify({ error: 'Request URI too long' }),
        { status: 414, headers: { 'Content-Type': 'application/json', ...SECURITY_HEADERS } },
      );
    }
  }

  // ── Apply security headers to all responses ────────────────────────────
  const response = NextResponse.next();
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  // ── CORS: restrict API to same-origin only ─────────────────────────────
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      if (!origin.startsWith('http://localhost:')) {
        response.headers.set('Access-Control-Allow-Origin', 'https://isshereal.com');
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|images/|fonts/|og/|favicon.ico).*)',
  ],
};
