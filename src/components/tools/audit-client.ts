import type { AuditResult } from '@/lib/audit-engine';
import { detectPlatformFromInput, parseProfileInput } from '@/lib/handle-parser';

/**
 * Client-side helpers for the tools that check real profiles through the
 * existing GET /api/audit route. The route answers { success, report } and,
 * when it could not reach the profile, a baseline report flagged
 * needsInput / needsVerification. A baseline is never shown as a result:
 * it was computed from zeros, so the tools call it "not reached".
 */

export type Platform = 'instagram' | 'tiktok' | 'youtube' | 'x' | 'bluesky';

export const PLATFORMS: Array<{ value: Platform; label: string; code: string }> = [
  { value: 'instagram', label: 'Instagram', code: 'IG' },
  { value: 'tiktok', label: 'TikTok', code: 'TT' },
  { value: 'youtube', label: 'YouTube', code: 'YT' },
  { value: 'x', label: 'X', code: 'X' },
  { value: 'bluesky', label: 'Bluesky', code: 'BS' },
];

export type AuditOutcome =
  | { kind: 'developed'; report: AuditResult }
  | { kind: 'unreached'; handle: string }
  | { kind: 'fogged'; handle: string; message: string };

export const FOGGED_LINE = 'The platform didn’t answer, so nothing was checked and nothing was guessed.';

/** Mirror of the API's handle sanitizer, preserving hyphens and extracting URLs cleanly. */
export function cleanHandle(raw: string): string {
  return parseProfileInput(raw, 'instagram').handle;
}

/** Platform implied by a pasted link, if any. */
export function platformFromLink(raw: string): Platform | null {
  const detected = detectPlatformFromInput(raw);
  if (
    detected === 'instagram' ||
    detected === 'tiktok' ||
    detected === 'youtube' ||
    detected === 'x' ||
    detected === 'bluesky'
  ) {
    return detected;
  }
  return null;
}

export async function fetchAudit(handle: string, platform: Platform, signal?: AbortSignal): Promise<AuditOutcome> {
  const parsed = parseProfileInput(handle, platform);
  const clean = parsed.handle;
  const effectivePlatform = (platformFromLink(handle) ?? platform) as Platform;

  if (!clean) {
    return {
      kind: 'fogged',
      handle,
      message: 'That isn’t a handle we can read. Use letters, numbers, dots, hyphens and underscores.',
    };
  }
  let res: Response;
  try {
    res = await fetch(
      `/api/audit?handle=${encodeURIComponent(clean)}&platform=${encodeURIComponent(effectivePlatform)}`,
      { signal },
    );
  } catch (err) {
    if (signal?.aborted) throw err;
    return { kind: 'fogged', handle: clean, message: FOGGED_LINE };
  }
  if (!res.ok) {
    return { kind: 'fogged', handle: clean, message: FOGGED_LINE };
  }
  let data: { report?: AuditResult; needsInput?: boolean } | null = null;
  try {
    data = await res.json();
  } catch {
    return { kind: 'fogged', handle: clean, message: FOGGED_LINE };
  }
  if (!data || !data.report) {
    return { kind: 'fogged', handle: clean, message: FOGGED_LINE };
  }
  if (data.needsInput || data.report.needsVerification || data.report.followersCount <= 0) {
    return { kind: 'unreached', handle: clean };
  }
  return { kind: 'developed', report: data.report };
}

/** Link to the full report for a checked profile. */
export function reportHref(report: AuditResult, platform: string): string {
  const h = report.handle.replace(/^@/, '');
  const plat = (report.platform || platform || 'instagram').toLowerCase();
  return `/report/${encodeURIComponent(`${plat}_${h}`)}?platform=${encodeURIComponent(plat)}`;
}

/** Link to the check page, where the numbers can be typed in, for a profile the platform would not show us. */
export function benchHref(handle: string, platform?: string): string {
  const params = new URLSearchParams({ handle });
  if (platform) params.set('platform', platform);
  return `/analyze?${params.toString()}`;
}

/** "3.4%" or "3.4" from the engine's string, as a number. NaN when absent. */
export function rateNumber(rate: string | undefined): number {
  if (!rate) return NaN;
  return parseFloat(rate.replace('%', ''));
}

export function isRemote(src: string): boolean {
  return /^https?:\/\//.test(src);
}

export function fmtInt(n: number): string {
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '–';
}
