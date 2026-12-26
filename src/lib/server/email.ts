import { appEnv, db, now, siteUrl, type AppEnv } from './env';
import { randomToken, sha256 } from './crypto';

const FROM = { email: 'noreply@isshereal.com', name: 'isshereal' };
const REPLY_TO = 'support@isshereal.com';

export type TokenPurpose = 'verify' | 'reset' | 'magic';
const TTL: Record<TokenPurpose, number> = {
  verify: 48 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000,
  magic: 20 * 60 * 1000,
};

export async function emailEnabled(): Promise<boolean> {
  return !!(await appEnv()).EMAIL;
}

/** Create a one-time token row and return the raw token for the emailed link. */
export async function issueEmailToken(purpose: TokenPurpose, email: string, userId: string | null): Promise<string> {
  const d = await db();
  const token = randomToken();
  const t = now();
  // Older unused tokens for the same purpose stop working.
  await d.prepare('UPDATE email_tokens SET used_at = ? WHERE email = ? AND purpose = ? AND used_at IS NULL').bind(t, email, purpose).run();
  await d
    .prepare('INSERT INTO email_tokens (id, user_id, email, purpose, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, email, purpose, t, t + TTL[purpose])
    .run();
  return token;
}

/** Consume a token: returns its row once, then it can never be used again. */
export async function consumeEmailToken(purpose: TokenPurpose, token: string) {
  if (!token || token.length > 100) return null;
  const d = await db();
  const id = await sha256(token);
  const row = await d
    .prepare('SELECT * FROM email_tokens WHERE id = ? AND purpose = ? AND used_at IS NULL AND expires_at > ?')
    .bind(id, purpose, now())
    .first<{ id: string; user_id: string | null; email: string }>();
  if (!row) return null;
  const res = await d.prepare('UPDATE email_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now(), id).run();
  if (!res.meta.changes) return null;
  return row;
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 32px 8px"><span style="font-size:20px;font-weight:800;letter-spacing:-0.02em">isshe<span style="color:#2457d6">real</span></span></td></tr>
<tr><td style="padding:8px 32px 28px">
<h1 style="font-size:22px;line-height:1.25;margin:0 0 12px">${title}</h1>
${bodyHtml}
</td></tr></table>
<p style="font-size:12px;color:#64748b;margin:16px 0 0">isshereal.com · Free fake follower and fake profile checker</p>
</td></tr></table></body></html>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:20px 0"><a href="${href}" style="display:inline-block;background:#2457d6;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px">${label}</a></p>
<p style="font-size:13px;color:#64748b;margin:0">Or paste this link into your browser:<br><span style="word-break:break-all">${href}</span></p>`;
}

async function send(env: AppEnv, to: string, subject: string, html: string, text: string) {
  if (!env.EMAIL) throw new Error('Email sending is not configured');
  await env.EMAIL.send({ from: FROM, to, subject, html, text, replyTo: REPLY_TO });
}

export async function sendTokenEmail(purpose: TokenPurpose, email: string, token: string, reqUrl: string) {
  const env = await appEnv();
  const base = siteUrl(env, reqUrl);
  const link = `${base}/verify?purpose=${purpose}&token=${encodeURIComponent(token)}`;
  if (purpose === 'verify') {
    await send(
      env,
      email,
      'Confirm your email for isshereal',
      layout('Confirm your email', `<p style="margin:0;line-height:1.55">Confirm this address so we can send you watchlist alerts and help you get back into your account.</p>${button(link, 'Confirm email')}<p style="font-size:13px;color:#64748b">The link works for 48 hours. If you didn’t create an account, ignore this email.</p>`),
      `Confirm your email for isshereal: ${link}\nThe link works for 48 hours.`,
    );
  } else if (purpose === 'magic') {
    await send(
      env,
      email,
      'Your isshereal sign-in link',
      layout('Sign in to isshereal', `<p style="margin:0;line-height:1.55">Use this button to sign in. No password needed.</p>${button(link, 'Sign in')}<p style="font-size:13px;color:#64748b">The link works once, for 20 minutes. If you didn’t ask for it, ignore this email.</p>`),
      `Sign in to isshereal: ${link}\nThe link works once, for 20 minutes.`,
    );
  } else {
    const resetLink = `${base}/reset?token=${encodeURIComponent(token)}`;
    await send(
      env,
      email,
      'Reset your isshereal password',
      layout('Reset your password', `<p style="margin:0;line-height:1.55">Someone (hopefully you) asked to reset the password for this account.</p>${button(resetLink, 'Choose a new password')}<p style="font-size:13px;color:#64748b">The link works for 1 hour. If you didn’t ask, you can ignore this email and nothing changes.</p>`),
      `Reset your isshereal password: ${resetLink}\nThe link works for 1 hour.`,
    );
  }
}

export interface AlertItem {
  handle: string;
  platform: string;
  reportId: string;
  lines: string[];
}

export async function sendWatchlistAlert(env: AppEnv, to: string, items: AlertItem[], base: string) {
  const list = items
    .map(
      (i) =>
        `<li style="margin:0 0 12px"><a href="${base}/report/${encodeURIComponent(i.reportId)}" style="color:#2457d6;font-weight:700;text-decoration:none">${i.handle}</a> <span style="color:#64748b">· ${i.platform}</span><br>${i.lines.join('<br>')}</li>`,
    )
    .join('');
  const text = items.map((i) => `${i.handle} (${i.platform}): ${i.lines.join('; ')} ${base}/report/${i.reportId}`).join('\n');
  await send(
    env,
    to,
    items.length === 1 ? `Change on ${items[0].handle}` : `Changes on ${items.length} profiles you watch`,
    layout('Your watchlist changed', `<ul style="padding-left:18px;line-height:1.5">${list}</ul><p style="margin:16px 0 0"><a href="${base}/account" style="color:#2457d6">Open your watchlist</a> · <a href="${base}/account?tab=settings" style="color:#64748b">Turn off alerts</a></p>`),
    `${text}\n\nOpen your watchlist: ${base}/account`,
  );
}
