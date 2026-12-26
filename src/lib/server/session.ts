import type { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { db, now, type D1Database } from './env';
import { randomToken, sha256, randomId } from './crypto';

export const SESSION_COOKIE = 'ih_session';
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

export interface User {
  id: string;
  email: string;
  name: string | null;
  email_verified_at: number | null;
  avatar_url: string | null;
  alert_emails: number;
  password_hash?: string | null;
  google_sub?: string | null;
  created_at: number;
}

/** Public shape of a user, safe to send to the browser. */
export function publicUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    emailVerified: !!u.email_verified_at,
    avatarUrl: u.avatar_url,
    alertEmails: !!u.alert_emails,
    hasPassword: !!u.password_hash,
    hasGoogle: !!u.google_sub,
    createdAt: u.created_at,
  };
}

function clientIp(req: NextRequest | Request): string {
  return req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
}

/** Create a session row and set the cookie on the response. */
export async function startSession(res: NextResponse, userId: string, req: NextRequest | Request, database?: D1Database) {
  const d = database ?? (await db());
  const token = randomToken();
  const id = await sha256(token);
  const t = now();
  await d
    .prepare('INSERT INTO sessions (id, user_id, created_at, expires_at, user_agent, ip) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, userId, t, t + SESSION_MS, (req.headers.get('user-agent') || '').slice(0, 200), clientIp(req))
    .run();
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

async function tokenFromRequest(req?: NextRequest | Request): Promise<string | null> {
  if (req && 'cookies' in req && typeof (req as NextRequest).cookies?.get === 'function') {
    return (req as NextRequest).cookies.get(SESSION_COOKIE)?.value ?? null;
  }
  try {
    return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

/** The signed-in user for this request, or null. Extends sessions close to expiry. */
export async function currentUser(req?: NextRequest | Request): Promise<User | null> {
  const token = await tokenFromRequest(req);
  if (!token || token.length < 20 || token.length > 100) return null;
  const d = await db();
  const id = await sha256(token);
  const row = await d
    .prepare(
      `SELECT u.*, s.expires_at AS s_expires FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ? AND s.expires_at > ?`,
    )
    .bind(id, now())
    .first<User & { s_expires: number }>();
  if (!row) return null;
  // Sliding expiry: renew when under half the lifetime remains.
  if (row.s_expires - now() < SESSION_MS / 2) {
    await d.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').bind(now() + SESSION_MS, id).run();
  }
  return row;
}

export async function endSession(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const d = await db();
  await d.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256(token)).run();
}

export async function endAllSessions(userId: string, exceptReq?: NextRequest) {
  const d = await db();
  const keep = exceptReq?.cookies.get(SESSION_COOKIE)?.value;
  if (keep) {
    await d.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(userId, await sha256(keep)).run();
  } else {
    await d.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  }
}

export async function createUser(
  d: D1Database,
  fields: { email: string; name?: string | null; passwordHash?: string | null; verified?: boolean; googleSub?: string | null; avatarUrl?: string | null },
): Promise<User> {
  const id = randomId();
  const t = now();
  await d
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, email_verified_at, google_sub, avatar_url, alert_emails, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
    .bind(id, fields.email, fields.name ?? null, fields.passwordHash ?? null, fields.verified ? t : null, fields.googleSub ?? null, fields.avatarUrl ?? null, t, t)
    .run();
  return (await d.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>())!;
}

export async function userByEmail(d: D1Database, email: string): Promise<User | null> {
  return d.prepare('SELECT * FROM users WHERE email = ?').bind(email).first<User>();
}
