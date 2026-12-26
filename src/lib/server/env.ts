import { getCloudflareContext } from '@opennextjs/cloudflare';

/** Minimal D1 typings used by the app (avoids a dependency on workers-types). */
export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; last_row_id?: number };
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface SendEmailBinding {
  send(message: {
    from: string | { email: string; name?: string };
    to: string | string[];
    subject: string;
    html?: string;
    text?: string;
    replyTo?: string;
  }): Promise<{ messageId?: string }>;
}

export interface AppEnv {
  DB?: D1Database;
  EMAIL?: SendEmailBinding;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  CRON_SECRET?: string;
  SITE_URL?: string;
}

/** Cloudflare bindings for the current request (DB, EMAIL, secrets). */
export async function appEnv(): Promise<AppEnv> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    return ctx.env as unknown as AppEnv;
  } catch {
    return {};
  }
}

/** The database, or a clear error when the binding is missing. */
export async function db(): Promise<D1Database> {
  const env = await appEnv();
  if (!env.DB) throw new Error('Database binding DB is not configured');
  return env.DB;
}

/** The database when configured, else null (features degrade gracefully). */
export async function maybeDb(): Promise<D1Database | null> {
  const env = await appEnv();
  return env.DB ?? null;
}

export const now = () => Date.now();

export function siteUrl(env: AppEnv, reqUrl?: string): string {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/$/, '');
  if (reqUrl) {
    const u = new URL(reqUrl);
    return `${u.protocol}//${u.host}`;
  }
  return 'https://isshereal.com';
}
