import React from 'react';
import Link from 'next/link';
import Image from 'next/image';

/**
 * Shared parts for every page below the homepage. They render the same
 * search-first vocabulary as the homepage; the styles are in
 * src/styles/pages/direct.css and src/styles/pages/kit.css.
 * All of these are server-safe (no hooks) and can be used in client files too.
 */

export type Tone = 'low' | 'mid' | 'high' | 'info' | 'neutral';

export interface Crumb {
  label: string;
  href?: string;
}

/** Breadcrumb line. The last crumb is the current page and is never a link. */
export function Crumbs({ trail, className }: { trail: Crumb[]; className?: string }) {
  return (
    <nav className={['dh-crumbs', className].filter(Boolean).join(' ')} aria-label="Breadcrumb">
      <ol>
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <li key={`${c.label}-${i}`}>
              {last || !c.href ? (
                <span aria-current={last ? 'page' : undefined}>{c.label}</span>
              ) : (
                <Link href={c.href}>{c.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The band at the top of every inner page: breadcrumb, optional pill,
 * the page's single h1, a one or two sentence lede, optional actions.
 */
export function PageHead({
  id,
  crumbs,
  pill,
  title,
  lede,
  children,
}: {
  id?: string;
  crumbs?: Crumb[];
  pill?: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="dh-pagehead">
      <div className="dh-pagehead__inner">
        {crumbs && crumbs.length ? <Crumbs trail={crumbs} /> : null}
        {pill ? <span className="dh-pill">{pill}</span> : null}
        <h1 id={id} className="dh-pagehead__title">
          {title}
        </h1>
        {lede ? <p className="dh-pagehead__lede">{lede}</p> : null}
        {children ? <div className="dh-pagehead__actions">{children}</div> : null}
      </div>
    </header>
  );
}

/** A page section with the standard vertical rhythm and centred 1180px column. */
export function Section({
  tint = false,
  narrow = false,
  id,
  labelledBy,
  className,
  children,
}: {
  tint?: boolean;
  narrow?: boolean;
  id?: string;
  labelledBy?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={['dh-section', tint ? 'dh-section--tint' : null, className].filter(Boolean).join(' ')}
    >
      <div className={['dh-wrap', narrow ? 'dh-wrap--narrow' : null].filter(Boolean).join(' ')}>{children}</div>
    </section>
  );
}

/** Round status pill. `low` is green (real), `high` is red (fake). */
export function Badge({
  tone = 'neutral',
  small = false,
  children,
}: {
  tone?: Tone;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={small ? 'dh-badge dh-badge--sm' : 'dh-badge'} data-tone={tone}>
      {children}
    </span>
  );
}

/** Tone for a share of fake followers, matching the homepage sample report. */
export function fakeTone(fakePct: number): Tone {
  if (fakePct >= 50) return 'high';
  if (fakePct >= 25) return 'mid';
  return 'low';
}

/** Tone for a 0 to 100 audience score (higher is more real). */
export function scoreTone(score: number): Tone {
  if (score >= 75) return 'low';
  if (score >= 50) return 'mid';
  return 'high';
}

function initialsOf(name: string): string {
  const parts = name.replace(/^@/, '').split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

/**
 * Round profile photo in natural colour. Falls back to initials when there
 * is no image. Remote avatars bypass the image optimizer (their hosts sign URLs).
 */
export function Avatar({
  src,
  name,
  size = 'md',
  priority = false,
}: {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  priority?: boolean;
}) {
  const px = { sm: 32, md: 48, lg: 72, xl: 112 }[size];
  const sizeClass = size === 'md' ? '' : ` dh-avatar--${size}`;
  if (!src) {
    return (
      <span className={`dh-avatar${sizeClass} dh-avatar--initials`} aria-hidden="true">
        {initialsOf(name)}
      </span>
    );
  }
  const remote = /^https?:\/\//.test(src);
  return (
    <Image
      src={src}
      alt=""
      width={px}
      height={px}
      sizes={`${px}px`}
      priority={priority}
      unoptimized={remote}
      className={`dh-avatar${sizeClass}`}
    />
  );
}

/** One number with a label, e.g. "Real followers 33%". */
export function Stat({
  label,
  value,
  unit,
  note,
  tone,
  small = false,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  unit?: React.ReactNode;
  note?: React.ReactNode;
  tone?: Tone;
  small?: boolean;
}) {
  return (
    <div className={small ? 'dh-stat dh-stat--sm' : 'dh-stat'}>
      <span className="dh-stat__label">{label}</span>
      <span className="dh-stat__value" data-tone={tone}>
        {value}
        {unit ? <span className="dh-stat__unit">{unit}</span> : null}
      </span>
      {note ? <span className="dh-stat__note">{note}</span> : null}
    </div>
  );
}

/** A labelled horizontal bar, used for audience breakdowns. `pct` is 0 to 100. */
export function Bar({ label, pct, tone, value }: { label: React.ReactNode; pct: number; tone?: Tone; value?: React.ReactNode }) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className="dh-bar">
      <span>{label}</span>
      <span className="dh-bar__track" aria-hidden="true">
        <span className="dh-bar__fill" data-tone={tone} style={{ width: `${clamped}%` }} />
      </span>
      <span className="dh-bar__value">{value ?? `${Math.round(clamped)}%`}</span>
    </div>
  );
}

/** Dark call-to-action band, the same one that closes the homepage. */
export function CtaBand({
  title,
  href = '/#check',
  label = 'Check a profile',
}: {
  title: React.ReactNode;
  href?: string;
  label?: string;
}) {
  return (
    <section className="dh-cta">
      <div className="dh-wrap dh-cta__inner">
        <h2>{title}</h2>
        <Link href={href} className="dh-btn dh-btn--light">
          {label}
        </Link>
      </div>
    </section>
  );
}
