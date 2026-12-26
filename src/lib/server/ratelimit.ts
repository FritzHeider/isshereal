import type { D1Database } from './env';
import { now } from './env';

/**
 * Fixed-window counter in D1. Returns true when the caller is over the limit.
 * Used for sign-in, sign-up and email sending, where per-isolate memory
 * counters are not enough.
 */
export async function overLimit(d: D1Database, key: string, limit: number, windowMs: number): Promise<boolean> {
  const t = now();
  const row = await d.prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?').bind(key).first<{ count: number; reset_at: number }>();
  if (!row || row.reset_at <= t) {
    await d
      .prepare('INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at')
      .bind(key, t + windowMs)
      .run();
    return false;
  }
  if (row.count >= limit) return true;
  await d.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
  return false;
}
