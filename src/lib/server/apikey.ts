import { NextResponse, type NextRequest } from 'next/server';
import { maybeDb, now, type D1Database } from './env';
import { randomToken, randomId, sha256 } from './crypto';
import { overLimit } from './ratelimit';

/** Free tier for keyed API use. */
export const API_DAILY_LIMIT = 1000;
export const API_MINUTE_LIMIT = 120;
export const API_KEYS_PER_USER = 3;
export const KEY_PREFIX = 'ih_live_';

const today = () => new Date().toISOString().slice(0, 10);

/** Create a key. Returns the raw key once; only its hash is stored. */
export async function createApiKey(d: D1Database, userId: string, name: string) {
  const raw = `${KEY_PREFIX}${randomToken(24)}`;
  const id = randomId();
  const t = now();
  await d
    .prepare('INSERT INTO api_keys (id, user_id, name, key_hash, prefix, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, userId, name, await sha256(raw), raw.slice(0, KEY_PREFIX.length + 4), t)
    .run();
  return { id, key: raw, name, prefix: raw.slice(0, KEY_PREFIX.length + 4), createdAt: t };
}

export async function listApiKeys(d: D1Database, userId: string) {
  const day = today();
  const res = await d
    .prepare(
      `SELECT k.id, k.name, k.prefix, k.created_at, k.last_used_at, COALESCE(u.count, 0) AS used_today
       FROM api_keys k LEFT JOIN api_usage u ON u.key_id = k.id AND u.day = ?
       WHERE k.user_id = ? AND k.revoked_at IS NULL ORDER BY k.created_at DESC`,
    )
    .bind(day, userId)
    .all<{ id: string; name: string; prefix: string; created_at: number; last_used_at: number | null; used_today: number }>();
  return res.results.map((k) => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    createdAt: k.created_at,
    lastUsedAt: k.last_used_at,
    usedToday: k.used_today,
    dailyLimit: API_DAILY_LIMIT,
  }));
}

function refuse(status: number, error: string, extra: Record<string, string> = {}) {
  return NextResponse.json({ success: false, error }, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
}

/**
 * Check an API key sent as `Authorization: Bearer ih_live_...`.
 * Returns null when no key was sent (anonymous use, limited per IP by the
 * proxy), or a response to send back when the key is invalid or over its
 * limits. A valid key under its limits also returns null after counting.
 */
export async function apiKeyGate(req: NextRequest): Promise<NextResponse | null> {
  try {
    return await checkKey(req);
  } catch (err) {
    console.error('api key check failed', err);
    return refuse(503, 'API keys are unavailable right now. Try again in a minute.');
  }
}

async function checkKey(req: NextRequest): Promise<NextResponse | null> {
  const auth = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(ih_live_[A-Za-z0-9_-]{8,80})\s*$/.exec(auth);
  if (!m) {
    if (/^Bearer\s+ih_/i.test(auth)) return refuse(401, 'That API key is not valid.');
    return null;
  }
  const d = await maybeDb();
  if (!d) return refuse(503, 'API keys are unavailable right now. Try again without a key.');
  const key = await d
    .prepare('SELECT id FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL')
    .bind(await sha256(m[1]))
    .first<{ id: string }>();
  if (!key) return refuse(401, 'That API key is not valid or was revoked.');

  if (await overLimit(d, `apikey-min:${key.id}`, API_MINUTE_LIMIT, 60_000)) {
    return refuse(429, `Over ${API_MINUTE_LIMIT} requests a minute for this key. Slow down and retry.`, { 'Retry-After': '60' });
  }
  const day = today();
  const used = await d
    .prepare(
      `INSERT INTO api_usage (key_id, day, count) VALUES (?, ?, 1)
       ON CONFLICT(key_id, day) DO UPDATE SET count = count + 1 RETURNING count`,
    )
    .bind(key.id, day)
    .first<{ count: number }>();
  if ((used?.count ?? 0) > API_DAILY_LIMIT) {
    return refuse(429, `This key has used its ${API_DAILY_LIMIT} requests for today (UTC). It resets at midnight UTC.`);
  }
  await d.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').bind(now(), key.id).run();
  return null;
}
