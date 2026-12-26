import React from 'react';

/**
 * The isshereal mark: a magnifier on the brand blue whose lens is half
 * solid (real) and half hollow (fake). Same drawing as src/app/icon.svg
 * and public/brand/*.svg; keep them in step.
 */
export function LogoMark({ size = 32, tone = 'blue', title }: { size?: number; tone?: 'blue' | 'ink'; title?: string }) {
  const bg = tone === 'ink' ? '#0f172a' : '#2457d6';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      style={{ flex: 'none', display: 'block' }}
    >
      <rect width="64" height="64" rx="14" fill={bg} />
      <circle cx="27" cy="27" r="13.5" fill="none" stroke="#ffffff" strokeWidth="5" />
      <path d="M27 16.5a10.5 10.5 0 0 0 0 21z" fill="#ffffff" />
      <path d="M37.5 37.5L48 48" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** Mark plus wordmark: "isshe" in ink, "real" in blue. */
export function Logo({ size = 30, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <span className="ih-logo" data-on-dark={onDark || undefined}>
      <LogoMark size={size} />
      <span className="ih-logo__word">
        isshe<span className="ih-logo__real">real</span>
      </span>
    </span>
  );
}
