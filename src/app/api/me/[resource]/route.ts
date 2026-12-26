import { NextRequest, NextResponse } from 'next/server';
import { db, now } from '@/lib/server/env';
import { currentUser, publicUser, clearSessionCookie, endAllSessions, type User } from '@/lib/server/session';
import { hashPassword, verifyPassword, passwordProblem } from '@/lib/server/crypto';
import { createApiKey, listApiKeys, API_KEYS_PER_USER, API_DAILY_LIMIT, API_MINUTE_LIMIT } from '@/lib/server/apikey';

/**
 * Signed-in user's own data.
 *   GET    /api/me/checks      saved checks (newest first)
 *   POST   /api/me/checks      { reportIds: string[] }  import browser history
 *   DELETE /api/me/checks      { reportId } | { all: true }
 *   GET    /api/me/watchlist   watched profiles with change since added
 *   POST   /api/me/watchlist   { reportId, note? }
 *   DELETE /api/me/watchlist   { reportId }
 *   PATCH  /api/me/watchlist   { reportId, alerts?, note? }
 *   PATCH  /api/me/settings    { name?, alertEmails? }
 *   POST   /api/me/password    { current?, password }
 *   GET    /api/me/keys        API keys (no secrets) with today's usage
 *   POST   /api/me/keys        { name }  create; the key is returned once
 *   DELETE /api/me/keys        { id }    revoke
 *   GET    /api/me/export      all account data as JSON
 *   DELETE /api/me/account     { confirm: "delete" }
 */

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const WATCH_LIMIT = 25;
const ID_RE = /^[a-z0-9_.-]{1,120}$/;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

async function body(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function reportId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const id = raw.trim().toLowerCase();
  return ID_RE.test(id) ? id : null;
}

interface Row {
  id: string;
  platform: string;
  handle: string;
  score: number;
  fake_pct: number;
  followers: number;
  updated_at: number;
  data: string;
}

function summary(r: Row) {
  let displayName: string | null = null;
  let avatarUrl: string | null = null;
  try {
    const d = JSON.parse(r.data) as { name?: string; avatarImage?: string };
    displayName = d.name ?? null;
    avatarUrl = d.avatarImage ?? null;
  } catch {
    /* keep nulls */
  }
  return {
    reportId: r.id,
    platform: r.platform,
    handle: r.handle,
    displayName,
    avatarUrl,
    score: r.score,
    fakePct: r.fake_pct,
    followers: r.followers,
    updatedAt: r.updated_at,
  };
}

async function handle(req: NextRequest, resource: string, method: string) {
  const user = await currentUser(req);
  if (!user) return json({ error: 'Sign in to use this.' }, 401);
  const d = await db();

  switch (`${method} ${resource}`) {
    case 'GET checks': {
      const res = await d
        .prepare(
          `SELECT r.*, s.saved_at FROM saved_checks s JOIN reports r ON r.id = s.report_id
           WHERE s.user_id = ? ORDER BY s.saved_at DESC LIMIT 200`,
        )
        .bind(user.id)
        .all<Row & { saved_at: number }>();
      return json({ checks: res.results.map((r) => ({ ...summary(r), savedAt: r.saved_at })) });
    }
    case 'POST checks': {
      const b = await body(req);
      const ids = Array.isArray(b.reportIds) ? b.reportIds.map(reportId).filter((x): x is string => !!x).slice(0, 100) : [];
      if (!ids.length) return json({ ok: true, imported: 0 });
      const t = now();
      // Only ids that exist as stored reports can be saved.
      const stmts = ids.map((id, i) =>
        d
          .prepare('INSERT OR IGNORE INTO saved_checks (user_id, report_id, saved_at) SELECT ?, id, ? FROM reports WHERE id = ?')
          .bind(user.id, t - i, id),
      );
      const results = await d.batch(stmts);
      const imported = results.reduce((n, r) => n + (r.meta.changes ?? 0), 0);
      return json({ ok: true, imported });
    }
    case 'DELETE checks': {
      const b = await body(req);
      if (b.all === true) {
        await d.prepare('DELETE FROM saved_checks WHERE user_id = ?').bind(user.id).run();
        return json({ ok: true });
      }
      const id = reportId(b.reportId);
      if (!id) return json({ error: 'Missing report.' }, 400);
      await d.prepare('DELETE FROM saved_checks WHERE user_id = ? AND report_id = ?').bind(user.id, id).run();
      return json({ ok: true });
    }

    case 'GET watchlist': {
      const res = await d
        .prepare(
          `SELECT r.*, w.added_at, w.baseline_followers, w.baseline_fake_pct, w.note, w.alerts, w.last_alert_at
           FROM watchlist w JOIN reports r ON r.id = w.report_id WHERE w.user_id = ? ORDER BY w.added_at DESC`,
        )
        .bind(user.id)
        .all<Row & { added_at: number; baseline_followers: number; baseline_fake_pct: number; note: string | null; alerts: number; last_alert_at: number | null }>();
      return json({
        limit: WATCH_LIMIT,
        watchlist: res.results.map((r) => ({
          ...summary(r),
          addedAt: r.added_at,
          note: r.note,
          alerts: !!r.alerts,
          lastAlertAt: r.last_alert_at,
          followersChange: r.followers - r.baseline_followers,
          followersChangePct: r.baseline_followers ? Math.round(((r.followers - r.baseline_followers) / r.baseline_followers) * 1000) / 10 : 0,
          fakePctChange: r.fake_pct - r.baseline_fake_pct,
        })),
      });
    }
    case 'POST watchlist': {
      const b = await body(req);
      const id = reportId(b.reportId);
      if (!id) return json({ error: 'Missing report.' }, 400);
      const rep = await d.prepare('SELECT followers, fake_pct FROM reports WHERE id = ?').bind(id).first<{ followers: number; fake_pct: number }>();
      if (!rep) return json({ error: 'Check this profile first, then watch it.' }, 404);
      const count = await d.prepare('SELECT COUNT(*) AS n FROM watchlist WHERE user_id = ?').bind(user.id).first<{ n: number }>();
      const already = await d.prepare('SELECT 1 AS x FROM watchlist WHERE user_id = ? AND report_id = ?').bind(user.id, id).first();
      if (!already && (count?.n ?? 0) >= WATCH_LIMIT) {
        return json({ error: `You can watch up to ${WATCH_LIMIT} profiles. Remove one to add another.` }, 409);
      }
      const note = typeof b.note === 'string' ? b.note.trim().slice(0, 140) || null : null;
      const t = now();
      await d.batch([
        d
          .prepare(
            `INSERT INTO watchlist (user_id, report_id, added_at, baseline_followers, baseline_fake_pct, note, alerts)
             VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT(user_id, report_id) DO NOTHING`,
          )
          .bind(user.id, id, t, rep.followers, rep.fake_pct, note),
        d.prepare('INSERT OR IGNORE INTO saved_checks (user_id, report_id, saved_at) VALUES (?, ?, ?)').bind(user.id, id, t),
      ]);
      return json({ ok: true, watching: true });
    }
    case 'PATCH watchlist': {
      const b = await body(req);
      const id = reportId(b.reportId);
      if (!id) return json({ error: 'Missing report.' }, 400);
      if (typeof b.alerts === 'boolean') {
        await d.prepare('UPDATE watchlist SET alerts = ? WHERE user_id = ? AND report_id = ?').bind(b.alerts ? 1 : 0, user.id, id).run();
      }
      if (typeof b.note === 'string') {
        await d.prepare('UPDATE watchlist SET note = ? WHERE user_id = ? AND report_id = ?').bind(b.note.trim().slice(0, 140) || null, user.id, id).run();
      }
      return json({ ok: true });
    }
    case 'DELETE watchlist': {
      const b = await body(req);
      const id = reportId(b.reportId);
      if (!id) return json({ error: 'Missing report.' }, 400);
      await d.prepare('DELETE FROM watchlist WHERE user_id = ? AND report_id = ?').bind(user.id, id).run();
      return json({ ok: true, watching: false });
    }

    case 'PATCH settings': {
      const b = await body(req);
      const t = now();
      if (typeof b.name === 'string') {
        await d.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').bind(b.name.trim().slice(0, 80) || null, t, user.id).run();
      }
      if (typeof b.alertEmails === 'boolean') {
        await d.prepare('UPDATE users SET alert_emails = ?, updated_at = ? WHERE id = ?').bind(b.alertEmails ? 1 : 0, t, user.id).run();
      }
      const fresh = (await d.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<User>())!;
      return json({ ok: true, user: publicUser(fresh) });
    }
    case 'POST password': {
      const b = await body(req);
      const problem = passwordProblem(b.password);
      if (problem) return json({ error: problem, field: 'password' }, 400);
      if (user.password_hash) {
        const ok = typeof b.current === 'string' && (await verifyPassword(b.current, user.password_hash));
        if (!ok) return json({ error: 'Your current password is not right.', field: 'current' }, 400);
      }
      await d.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(await hashPassword(b.password as string), now(), user.id).run();
      await endAllSessions(user.id, req); // sign out other devices, keep this one
      return json({ ok: true });
    }

    case 'GET keys': {
      return json({ keys: await listApiKeys(d, user.id), limits: { perDay: API_DAILY_LIMIT, perMinute: API_MINUTE_LIMIT, keys: API_KEYS_PER_USER } });
    }
    case 'POST keys': {
      if (!user.email_verified_at) return json({ error: 'Confirm your email first, then create a key.' }, 403);
      const b = await body(req);
      const name = (typeof b.name === 'string' ? b.name.trim().slice(0, 60) : '') || 'My key';
      const n = await d.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL').bind(user.id).first<{ n: number }>();
      if ((n?.n ?? 0) >= API_KEYS_PER_USER) return json({ error: `You can have ${API_KEYS_PER_USER} keys. Revoke one to make another.` }, 409);
      const created = await createApiKey(d, user.id, name);
      return json({ ok: true, key: created });
    }
    case 'DELETE keys': {
      const b = await body(req);
      if (typeof b.id !== 'string') return json({ error: 'Missing key.' }, 400);
      await d.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL').bind(now(), b.id, user.id).run();
      return json({ ok: true });
    }

    case 'GET export': {
      const [checks, watch] = await Promise.all([
        d.prepare('SELECT report_id, saved_at FROM saved_checks WHERE user_id = ? ORDER BY saved_at DESC').bind(user.id).all(),
        d.prepare('SELECT report_id, added_at, baseline_followers, baseline_fake_pct, note, alerts FROM watchlist WHERE user_id = ?').bind(user.id).all(),
      ]);
      const keys = await listApiKeys(d, user.id);
      const payload = {
        exportedAt: new Date().toISOString(),
        account: publicUser(user),
        savedChecks: checks.results,
        watchlist: watch.results,
        apiKeys: keys.map(({ name, prefix, createdAt, lastUsedAt }) => ({ name, prefix, createdAt, lastUsedAt })),
      };
      return new NextResponse(JSON.stringify(payload, null, 2), {
        headers: {
          ...NO_STORE,
          'Content-Type': 'application/json',
          'Content-Disposition': 'attachment; filename="isshereal-account.json"',
        },
      });
    }
    case 'DELETE account': {
      const b = await body(req);
      if (b.confirm !== 'delete') return json({ error: 'Type delete to confirm.' }, 400);
      // Rows in sessions, tokens, saved checks and watchlist go with the user.
      await d.batch([
        d.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
        d.prepare('DELETE FROM email_tokens WHERE user_id = ? OR email = ?').bind(user.id, user.email),
        d.prepare('DELETE FROM saved_checks WHERE user_id = ?').bind(user.id),
        d.prepare('DELETE FROM watchlist WHERE user_id = ?').bind(user.id),
        d.prepare('DELETE FROM api_usage WHERE key_id IN (SELECT id FROM api_keys WHERE user_id = ?)').bind(user.id),
        d.prepare('DELETE FROM api_keys WHERE user_id = ?').bind(user.id),
        d.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
      ]);
      const res = json({ ok: true });
      clearSessionCookie(res);
      return res;
    }
    default:
      return json({ error: 'Not found' }, 404);
  }
}

type Ctx = { params: Promise<{ resource: string }> };

async function run(req: NextRequest, ctx: Ctx, method: string) {
  const { resource } = await ctx.params;
  try {
    return await handle(req, resource, method);
  } catch (err) {
    console.error('me route failed', method, resource, err);
    return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  }
}

export const GET = (req: NextRequest, ctx: Ctx) => run(req, ctx, 'GET');
export const POST = (req: NextRequest, ctx: Ctx) => run(req, ctx, 'POST');
export const PATCH = (req: NextRequest, ctx: Ctx) => run(req, ctx, 'PATCH');
export const DELETE = (req: NextRequest, ctx: Ctx) => run(req, ctx, 'DELETE');
