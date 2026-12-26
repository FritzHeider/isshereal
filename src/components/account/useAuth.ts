'use client';

import { useEffect, useState } from 'react';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  emailVerified: boolean;
  avatarUrl: string | null;
  alertEmails: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  createdAt: number;
}

export interface AuthState {
  loading: boolean;
  user: PublicUser | null;
  features: { email: boolean; google: boolean };
}

const EMPTY: AuthState = { loading: true, user: null, features: { email: false, google: false } };

// One request per page load, shared by every component that asks.
let inflight: Promise<AuthState> | null = null;
let latest: AuthState = EMPTY;
const listeners = new Set<(s: AuthState) => void>();

function publish(s: AuthState) {
  latest = s;
  listeners.forEach((l) => l(s));
}

function load(force = false): Promise<AuthState> {
  if (inflight && !force) return inflight;
  inflight = fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : { user: null, features: { email: false, google: false } }))
    .then((d: { user: PublicUser | null; features?: { email: boolean; google: boolean } }) => {
      const s: AuthState = { loading: false, user: d.user ?? null, features: d.features ?? { email: false, google: false } };
      publish(s);
      return s;
    })
    .catch(() => {
      const s: AuthState = { loading: false, user: null, features: { email: false, google: false } };
      publish(s);
      return s;
    });
  return inflight;
}

/** Refetch the signed-in user (after sign-in, sign-out or settings changes). */
export function refreshAuth() {
  return load(true);
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(latest);
  useEffect(() => {
    listeners.add(setState);
    if (latest.loading) load();
    else setState(latest);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return state;
}

/** JSON request helper for the account APIs; throws Error(message) on failure. */
export async function api<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const err = new Error(typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.') as Error & { field?: string; status?: number };
    err.field = typeof data.field === 'string' ? data.field : undefined;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function signOut() {
  await api('/api/auth/logout', 'POST', {});
  await refreshAuth();
}

/** Push report ids from this browser's past checks into the account. */
export async function importBrowserChecks(): Promise<number> {
  try {
    const ids = new Set<string>();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('audit_')) continue;
      try {
        const r = JSON.parse(localStorage.getItem(key) || '{}') as { id?: string; followersCount?: number; needsVerification?: boolean };
        if (r.id && r.followersCount && !r.needsVerification) ids.add(r.id.toLowerCase());
      } catch {
        /* skip corrupt entries */
      }
    }
    if (!ids.size) return 0;
    const res = await api<{ imported: number }>('/api/me/checks', 'POST', { reportIds: [...ids].slice(0, 100) });
    return res.imported ?? 0;
  } catch {
    return 0;
  }
}
