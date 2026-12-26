import { AuditResult } from './audit-engine';

// ── Bounded LRU + TTL cache + Cloudflare Edge Cache API ──────────────────
const MAX_CACHE_ENTRIES = 500;
const CACHE_TTL_SECONDS = 3600; // 1 hour
const CACHE_TTL_MS = CACHE_TTL_SECONDS * 1000;

interface CacheEntry {
  audit: AuditResult;
  storedAt: number;
}

const auditCache = new Map<string, CacheEntry>();

function evictIfNeeded(): void {
  if (auditCache.size <= MAX_CACHE_ENTRIES) return;
  const excess = auditCache.size - MAX_CACHE_ENTRIES;
  const iterator = auditCache.keys();
  for (let i = 0; i < excess; i++) {
    const key = iterator.next().value;
    if (key) auditCache.delete(key);
  }
}

function getEdgeCache(): Cache | null {
  try {
    const c = (globalThis as { caches?: { default?: Cache } }).caches;
    return c?.default ?? null;
  } catch {
    return null;
  }
}

function edgeCacheUrl(platformKey: string, cleanHandle: string): string {
  return `https://cache.isshereal.com/v1/audit/${encodeURIComponent(platformKey)}/${encodeURIComponent(cleanHandle)}`;
}

export function saveAuditToStore(audit: AuditResult): void {
  if (audit.needsVerification || audit.followersCount <= 0) return;

  const cleanHandle = audit.handle.replace(/^@/, '').toLowerCase().trim();
  const platformKey = audit.platform.toLowerCase().trim();
  const entry: CacheEntry = { audit, storedAt: Date.now() };

  auditCache.set(audit.id.toLowerCase(), entry);
  auditCache.set(`${platformKey}:${cleanHandle}`, entry);
  if (platformKey === 'instagram') {
    auditCache.set(`ig_${cleanHandle}`, entry);
  }

  evictIfNeeded();
}

export function getAuditFromStore(idOrHandle: string, platform?: string): AuditResult | null {
  const clean = idOrHandle.replace(/^@/, '').toLowerCase().trim();
  const now = Date.now();

  const keysToTry: string[] = [];
  if (platform) {
    keysToTry.push(`${platform.toLowerCase().trim()}:${clean}`);
  }
  keysToTry.push(clean);

  for (const key of keysToTry) {
    const entry = auditCache.get(key);
    if (!entry) continue;
    if (now - entry.storedAt > CACHE_TTL_MS) {
      auditCache.delete(key);
      continue;
    }
    return entry.audit;
  }

  return null;
}

export async function saveAuditToEdgeCache(audit: AuditResult): Promise<void> {
  saveAuditToStore(audit);
  if (audit.needsVerification || audit.followersCount <= 0) return;

  const cache = getEdgeCache();
  if (!cache) return;

  const cleanHandle = audit.handle.replace(/^@/, '').toLowerCase().trim();
  const platformKey = audit.platform.toLowerCase().trim();
  const url = edgeCacheUrl(platformKey, cleanHandle);

  try {
    const res = new Response(JSON.stringify(audit), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    });
    await cache.put(new Request(url), res);
  } catch {
    // Non-fatal: in-memory cache still holds it
  }
}

export async function getAuditFromEdgeCache(cleanHandle: string, platform: string): Promise<AuditResult | null> {
  const mem = getAuditFromStore(cleanHandle, platform);
  if (mem) return mem;

  const cache = getEdgeCache();
  if (!cache) return null;

  const url = edgeCacheUrl(platform.toLowerCase().trim(), cleanHandle.replace(/^@/, '').toLowerCase().trim());
  try {
    const match = await cache.match(new Request(url));
    if (!match) return null;
    const audit = (await match.json()) as AuditResult;
    if (audit && audit.followersCount > 0 && !audit.needsVerification) {
      saveAuditToStore(audit);
      return audit;
    }
  } catch {
    // Ignore cache read error
  }
  return null;
}
