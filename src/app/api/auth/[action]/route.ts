import { NextRequest, NextResponse } from 'next/server';
import { appEnv, db, now, siteUrl } from '@/lib/server/env';
import { hashPassword, verifyPassword, passwordProblem, normalizeEmail, randomToken, b64url } from '@/lib/server/crypto';
import {
  startSession,
  clearSessionCookie,
  currentUser,
  endSession,
  endAllSessions,
  createUser,
  userByEmail,
  publicUser,
  type User,
} from '@/lib/server/session';
import { issueEmailToken, consumeEmailToken, sendTokenEmail, emailEnabled } from '@/lib/server/email';
import { overLimit } from '@/lib/server/ratelimit';

/**
 * Account sign-in endpoints.
 *   GET  /api/auth/me              current user + which sign-in methods are on
 *   GET  /api/auth/google          start Google sign-in
 *   GET  /api/auth/google-callback finish Google sign-in
 *   POST /api/auth/signup | login | logout | magic | forgot | reset | resend | verify
 *
 * Email links open the /verify page, which POSTs to /api/auth/verify when
 * the person presses the button, so mail scanners that prefetch links
 * can't use up a one-time sign-in link.
 */

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const GENERIC_LOGIN_ERROR = 'That email and password don’t match an account.';

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function ipOf(req: NextRequest) {
  return req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}

/** Only allow redirects back to this site's own paths. */
function safeNext(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '/account';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/account';
  return raw.slice(0, 300);
}

async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function features() {
  const env = await appEnv();
  return { email: !!env.EMAIL, google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  try {
    if (action === 'me') {
      const user = await currentUser(req);
      return json({ user: user ? publicUser(user) : null, features: await features() });
    }
    if (action === 'google') return googleStart(req);
    if (action === 'google-callback') return googleCallback(req);
    return json({ error: 'Not found' }, 404);
  } catch (err) {
    console.error('auth GET failed', action, err);
    if (action === 'me') return json({ user: null, features: { email: false, google: false } });
    return NextResponse.redirect(new URL('/login?error=server', req.url));
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  try {
    switch (action) {
      case 'signup':
        return await signup(req);
      case 'login':
        return await login(req);
      case 'logout': {
        await endSession(req);
        const res = json({ ok: true });
        clearSessionCookie(res);
        return res;
      }
      case 'magic':
        return await magic(req);
      case 'forgot':
        return await forgot(req);
      case 'reset':
        return await reset(req);
      case 'resend':
        return await resendVerify(req);
      case 'verify':
        return await verifyLink(req);
      default:
        return json({ error: 'Not found' }, 404);
    }
  } catch (err) {
    console.error('auth POST failed', action, err);
    return json({ error: 'Something went wrong on our side. Please try again.' }, 500);
  }
}

async function signup(req: NextRequest) {
  const d = await db();
  if (await overLimit(d, `signup:${ipOf(req)}`, 8, 60 * 60 * 1000)) {
    return json({ error: 'Too many sign-ups from this network. Try again in an hour.' }, 429);
  }
  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: 'Enter a valid email address.', field: 'email' }, 400);
  const problem = passwordProblem(body.password);
  if (problem) return json({ error: problem, field: 'password' }, 400);
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) || null : null;

  const existing = await userByEmail(d, email);
  if (existing) {
    return json({ error: 'An account with this email already exists. Sign in instead, or reset your password.', field: 'email' }, 409);
  }
  const user = await createUser(d, { email, name, passwordHash: await hashPassword(body.password as string) });

  let verificationSent = false;
  if (await emailEnabled()) {
    try {
      const token = await issueEmailToken('verify', email, user.id);
      await sendTokenEmail('verify', email, token, req.url);
      verificationSent = true;
    } catch (err) {
      console.error('verify email failed', err);
    }
  }
  const res = json({ ok: true, user: publicUser(user), verificationSent });
  await startSession(res, user.id, req, d);
  return res;
}

async function login(req: NextRequest) {
  const d = await db();
  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  if (!email || typeof body.password !== 'string') return json({ error: GENERIC_LOGIN_ERROR }, 400);
  if ((await overLimit(d, `login-ip:${ipOf(req)}`, 30, 15 * 60 * 1000)) || (await overLimit(d, `login:${email}`, 10, 15 * 60 * 1000))) {
    return json({ error: 'Too many attempts. Wait 15 minutes, or use “Email me a sign-in link”.' }, 429);
  }
  const user = await userByEmail(d, email);
  const ok = user ? await verifyPassword(body.password, user.password_hash) : await verifyPassword(body.password, 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  if (!user || !ok) {
    if (user && !user.password_hash) {
      return json({ error: 'This account signs in without a password. Use “Email me a sign-in link” or Google.' }, 401);
    }
    return json({ error: GENERIC_LOGIN_ERROR }, 401);
  }
  const res = json({ ok: true, user: publicUser(user) });
  await startSession(res, user.id, req, d);
  return res;
}

async function magic(req: NextRequest) {
  if (!(await emailEnabled())) return json({ error: 'Email sign-in isn’t available right now. Use your password.' }, 503);
  const d = await db();
  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: 'Enter a valid email address.', field: 'email' }, 400);
  if ((await overLimit(d, `mail-ip:${ipOf(req)}`, 10, 60 * 60 * 1000)) || (await overLimit(d, `mail:${email}`, 4, 60 * 60 * 1000))) {
    return json({ error: 'We’ve sent several emails already. Check your inbox and spam folder, or try again in an hour.' }, 429);
  }
  const user = await userByEmail(d, email);
  // Magic links also create accounts: the link proves the address.
  const token = await issueEmailToken('magic', email, user?.id ?? null);
  await sendTokenEmail('magic', email, token, req.url);
  return json({ ok: true });
}

async function forgot(req: NextRequest) {
  if (!(await emailEnabled())) return json({ error: 'Password reset by email isn’t available right now. Contact support@isshereal.com.' }, 503);
  const d = await db();
  const body = await readBody(req);
  const email = normalizeEmail(body.email);
  if (!email) return json({ error: 'Enter a valid email address.', field: 'email' }, 400);
  if ((await overLimit(d, `mail-ip:${ipOf(req)}`, 10, 60 * 60 * 1000)) || (await overLimit(d, `mail:${email}`, 4, 60 * 60 * 1000))) {
    return json({ ok: true }); // same answer either way; don't reveal anything
  }
  const user = await userByEmail(d, email);
  if (user) {
    const token = await issueEmailToken('reset', email, user.id);
    await sendTokenEmail('reset', email, token, req.url);
  }
  // Same response whether or not the account exists.
  return json({ ok: true });
}

async function reset(req: NextRequest) {
  const d = await db();
  const body = await readBody(req);
  const problem = passwordProblem(body.password);
  if (problem) return json({ error: problem, field: 'password' }, 400);
  const row = await consumeEmailToken('reset', typeof body.token === 'string' ? body.token : '');
  if (!row?.user_id) return json({ error: 'This reset link has expired or was already used. Ask for a new one.' }, 400);
  const t = now();
  await d
    .prepare('UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?')
    .bind(await hashPassword(body.password as string), t, t, row.user_id)
    .run();
  await endAllSessions(row.user_id); // sign out every device
  const res = json({ ok: true });
  await startSession(res, row.user_id, req, d);
  return res;
}

async function resendVerify(req: NextRequest) {
  const user = await currentUser(req);
  if (!user) return json({ error: 'Sign in first.' }, 401);
  if (user.email_verified_at) return json({ ok: true, alreadyVerified: true });
  if (!(await emailEnabled())) return json({ error: 'Email isn’t available right now.' }, 503);
  const d = await db();
  if (await overLimit(d, `mail:${user.email}`, 4, 60 * 60 * 1000)) {
    return json({ error: 'We’ve sent several emails already. Check your spam folder, or try again in an hour.' }, 429);
  }
  const token = await issueEmailToken('verify', user.email, user.id);
  await sendTokenEmail('verify', user.email, token, req.url);
  return json({ ok: true });
}

async function verifyLink(req: NextRequest) {
  const body = await readBody(req);
  const purpose = body.purpose;
  const token = typeof body.token === 'string' ? body.token : '';
  if (purpose !== 'verify' && purpose !== 'magic') return json({ error: 'That link isn’t valid.', code: 'link' }, 400);

  const row = await consumeEmailToken(purpose, token);
  if (!row) return json({ error: 'That link has expired or was already used.', code: 'expired' }, 400);
  const d = await db();
  const t = now();
  let user: User | null = row.user_id
    ? await d.prepare('SELECT * FROM users WHERE id = ?').bind(row.user_id).first<User>()
    : await userByEmail(d, row.email);
  if (!user) user = await createUser(d, { email: row.email, verified: true });
  await d.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?').bind(t, t, user.id).run();

  const res = json({ ok: true, redirect: purpose === 'verify' ? '/account?verified=1' : '/account?welcome=1' });
  await startSession(res, user.id, req, d);
  return res;
}

/* ------------------------------------------------------------ Google */

async function googleStart(req: NextRequest) {
  const env = await appEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return NextResponse.redirect(new URL('/login?error=google-off', req.url));
  const state = randomToken(16);
  const verifier = randomToken(32);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const next = safeNext(new URL(req.url).searchParams.get('next'));
  const redirectUri = `${siteUrl(env, req.url)}/api/auth/google-callback`;
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  const res = NextResponse.redirect(auth.toString());
  const cookie = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/api/auth', maxAge: 600 };
  res.cookies.set('ih_oauth', `${state}.${verifier}.${encodeURIComponent(next)}`, cookie);
  return res;
}

async function googleCallback(req: NextRequest) {
  const env = await appEnv();
  const url = new URL(req.url);
  const fail = (code: string) => {
    const r = NextResponse.redirect(new URL(`/login?error=${code}`, req.url));
    r.cookies.set('ih_oauth', '', { path: '/api/auth', maxAge: 0 });
    return r;
  };
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail('google-off');
  const [state, verifier, nextEnc] = (req.cookies.get('ih_oauth')?.value || '').split('.');
  if (!state || state !== url.searchParams.get('state') || !verifier) return fail('google');
  const code = url.searchParams.get('code');
  if (!code) return fail('google-cancel');

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${siteUrl(env, req.url)}/api/auth/google-callback`,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) return fail('google');
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) return fail('google');
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!infoRes.ok) return fail('google');
  const info = (await infoRes.json()) as { sub?: string; email?: string; email_verified?: boolean; name?: string; picture?: string };
  const email = normalizeEmail(info.email);
  if (!info.sub || !email || !info.email_verified) return fail('google-unverified');

  const d = await db();
  const t = now();
  let user = await d.prepare('SELECT * FROM users WHERE google_sub = ?').bind(info.sub).first<User>();
  if (!user) {
    user = await userByEmail(d, email);
    if (user) {
      // Google has verified this address, so link it to the existing account.
      await d
        .prepare('UPDATE users SET google_sub = ?, avatar_url = COALESCE(avatar_url, ?), name = COALESCE(name, ?), email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?')
        .bind(info.sub, info.picture ?? null, info.name ?? null, t, t, user.id)
        .run();
    } else {
      user = await createUser(d, { email, name: info.name ?? null, verified: true, googleSub: info.sub, avatarUrl: info.picture ?? null });
    }
  }
  const res = NextResponse.redirect(new URL(safeNext(decodeURIComponent(nextEnc || '')), req.url));
  res.cookies.set('ih_oauth', '', { path: '/api/auth', maxAge: 0 });
  await startSession(res, user.id, req, d);
  return res;
}

