'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Glyph } from '@/components/Glyph';
import { Avatar, Badge, scoreTone } from '@/components/direct/Kit';
import { ToolOpening } from '@/components/tools/ToolOpening';
import {
  PLATFORMS,
  benchHref,
  cleanHandle,
  fetchAudit,
  fmtInt,
  platformFromLink,
  rateNumber,
  reportHref,
  type AuditOutcome,
  type Platform,
} from '@/components/tools/audit-client';
import type { AuditResult } from '@/lib/audit-engine';
import { verdictLabel } from '@/lib/utils';
import { CompareHistory } from '@/components/tools/CompareHistory';

type Side = 'a' | 'b';

interface Metric {
  key: string;
  label: string;
  unit: string;
  /** true: higher is better; false: lower is better; null: shown for context only */
  higherIsBetter: boolean | null;
  decimals: number;
  get: (r: AuditResult) => number;
}

const METRICS: Metric[] = [
  { key: 'real', label: 'Real followers', unit: '%', higherIsBetter: true, decimals: 0, get: (r) => r.realPct },
  { key: 'fake', label: 'Fake followers', unit: '%', higherIsBetter: false, decimals: 0, get: (r) => r.fakePct },
  { key: 'score', label: 'Audience score', unit: '', higherIsBetter: true, decimals: 0, get: (r) => r.score },
  { key: 'er', label: 'Engagement rate', unit: '%', higherIsBetter: true, decimals: 2, get: (r) => rateNumber(r.engagementRate) },
  { key: 'followers', label: 'Followers', unit: '', higherIsBetter: null, decimals: 0, get: (r) => r.followersCount },
  { key: 'posts', label: 'Posts', unit: '', higherIsBetter: null, decimals: 0, get: (r) => r.postsCount },
];

function fmt(v: number, m: Metric): string {
  if (!Number.isFinite(v)) return '–';
  if (m.decimals === 0) return fmtInt(v);
  return v.toFixed(m.decimals);
}

export default function ComparePage() {
  const [handleA, setHandleA] = useState('');
  const [handleB, setHandleB] = useState('');
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{ a: AuditOutcome; b: AuditOutcome } | null>(null);
  const [error, setError] = useState<{ field: Side | 'both' | 'same'; text: string } | null>(null);
  const [requestError, setRequestError] = useState('');
  const aRef = useRef<HTMLInputElement>(null);
  const bRef = useRef<HTMLInputElement>(null);

  const runCompare = async (aRaw: string, bRaw: string, defaultPlat: Platform) => {
    const platA = platformFromLink(aRaw) ?? defaultPlat;
    const platB = platformFromLink(bRaw) ?? defaultPlat;
    const a = cleanHandle(aRaw);
    const b = cleanHandle(bRaw);
    if (!a && !b) {
      setError({ field: 'both', text: 'Enter both handles to compare.' });
      aRef.current?.focus();
      return;
    }
    if (!a || !b) {
      const field: Side = !a ? 'a' : 'b';
      setError({ field, text: `Profile ${field.toUpperCase()} is empty. Enter a handle for it.` });
      (field === 'a' ? aRef : bRef).current?.focus();
      return;
    }
    if (a === b && platA === platB) {
      setError({ field: 'same', text: 'Both fields have the same handle. Enter a different profile for B.' });
      bRef.current?.focus();
      return;
    }

    setError(null);
    setRequestError('');
    setLoading(true);

    try {
      const [outA, outB] = await Promise.all([fetchAudit(aRaw, platA), fetchAudit(bRaw, platB)]);
      setResults({ a: outA, b: outB });
      try {
        if (outA.kind === 'developed') localStorage.setItem(`audit_${outA.report.id}`, JSON.stringify(outA.report));
        if (outB.kind === 'developed') localStorage.setItem(`audit_${outB.report.id}`, JSON.stringify(outB.report));
      } catch {
        /* storage blocked */
      }
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('a', a);
      nextUrl.searchParams.set('b', b);
      nextUrl.searchParams.set('platform', defaultPlat);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch {
      setResults(null);
      setRequestError('The platform didn’t answer, so nothing was checked and nothing was guessed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const aParam = sp.get('a') || '';
    const bParam = sp.get('b') || '';
    const pParam = sp.get('platform') as Platform | null;
    const validPlat = pParam && PLATFORMS.some((x) => x.value === pParam) ? pParam : 'instagram';
    if (pParam && PLATFORMS.some((x) => x.value === pParam)) setPlatform(validPlat);
    if (aParam && bParam) {
      setHandleA(aParam);
      setHandleB(bParam);
      void runCompare(aParam, bParam, validPlat);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCompare = (e: React.FormEvent) => {
    e.preventDefault();
    void runCompare(handleA, handleB, platform);
  };

  const ra = results?.a.kind === 'developed' ? results.a.report : null;
  const rb = results?.b.kind === 'developed' ? results.b.report : null;
  const both = Boolean(ra && rb);
  const statusLine = loading
    ? 'Checking both profiles…'
    : results
      ? both
        ? `Both profiles checked. ${ra!.handle} is ${ra!.realPct}% real, ${rb!.handle} is ${rb!.realPct}% real.`
        : 'One or both profiles could not be checked.'
      : '';

  const errA = error && (error.field === 'a' || error.field === 'both');
  const errB = error && (error.field === 'b' || error.field === 'both' || error.field === 'same');

  return (
    /* One wrapper, like the homepage, so the old per-section heading reveal in motion.css does not apply. */
    <div className="tl-page">
      <ToolOpening
        id="compare-title"
        tool="Compare profiles"
        title="Compare two profiles"
        lede="Put two accounts side by side. You see real followers, fake followers, score and engagement rate for each, and which one is ahead on every measure."
      />

      <section className="dh-section" aria-labelledby="compare-form-title">
        <div className="dh-wrap dh-wrap--narrow">
          <form className="dh-panel tl-form" onSubmit={handleCompare} noValidate>
            <div className="dh-panel__head">
              <h2 id="compare-form-title" className="dh-panel__title">
                Choose two profiles
              </h2>
            </div>
            <div className="dh-panel__body">
              <div className="tl-pair">
                <div className="dh-field">
                  <label className="dh-field__label" htmlFor="specimen-a">
                    Profile A
                  </label>
                  <input
                    ref={aRef}
                    id="specimen-a"
                    className="dh-input"
                    type="text"
                    value={handleA}
                    onChange={(e) => setHandleA(e.target.value.replace('@', ''))}
                    placeholder="first_handle"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    aria-invalid={errA ? 'true' : undefined}
                    aria-describedby={errA ? 'compare-error' : undefined}
                  />
                </div>
                <p className="tl-pair__and" aria-hidden="true">
                  and
                </p>
                <div className="dh-field">
                  <label className="dh-field__label" htmlFor="specimen-b">
                    Profile B
                  </label>
                  <input
                    ref={bRef}
                    id="specimen-b"
                    className="dh-input"
                    type="text"
                    value={handleB}
                    onChange={(e) => setHandleB(e.target.value.replace('@', ''))}
                    placeholder="second_handle"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    aria-invalid={errB ? 'true' : undefined}
                    aria-describedby={errB ? 'compare-error' : undefined}
                  />
                </div>
              </div>

              <fieldset className="dh-fieldset">
                <legend>Platform</legend>
                <div className="dh-chips">
                  {PLATFORMS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      className="dh-chip"
                      aria-pressed={platform === p.value}
                      onClick={() => setPlatform(p.value)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              {error ? (
                <p id="compare-error" className="dh-error tl-error" role="alert">
                  <Glyph name="warning" size={16} />
                  {error.text}
                </p>
              ) : null}

              <div className="tl-actions">
                <button type="submit" className="dh-btn dh-btn--primary dh-btn--lg" disabled={loading}>
                  {loading ? 'Comparing…' : 'Compare'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className="dh-section dh-section--tint" aria-labelledby="compare-result-title">
        <div className="dh-wrap">
          <h2 id="compare-result-title" className="dh-h2">
            Side by side
          </h2>
          <p className="sr-only" role="status" aria-live="polite">
            {statusLine}
          </p>

          <div className="dh-stack tl-gap">
            {requestError ? (
              <div className="dh-callout" data-tone="high">
                <strong>Something went wrong.</strong> {requestError}
              </div>
            ) : !loading && !results ? (
              <div className="dh-empty">
                <p className="dh-empty__title">Nothing compared yet</p>
                <p>Enter two handles above and select Compare. Both profiles and their numbers appear here.</p>
              </div>
            ) : (
              <>
                <div className="dh-two dh-two--even">
                  <ProfileCard side="a" outcome={results?.a} loading={loading} platform={platform} />
                  <ProfileCard side="b" outcome={results?.b} loading={loading} platform={platform} />
                </div>

                {loading ? (
                  <div className="dh-panel" aria-hidden="true">
                    <div className="tl-skel-lines">
                      {METRICS.map((m) => (
                        <span key={m.key} className="dh-skeleton" />
                      ))}
                    </div>
                  </div>
                ) : both ? (
                  <>
                    <CompareTable a={ra!} b={rb!} />
                    <CompareHistory a={ra!} b={rb!} />
                  </>
                ) : (
                  <div className="dh-callout" data-tone="mid">
                    <strong>Nothing to compare yet.</strong> A comparison needs two checked profiles. Type in the missing
                    numbers on the check page, then compare again.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <section className="dh-section" aria-labelledby="compare-notes-title">
        <div className="dh-wrap">
          <h2 id="compare-notes-title" className="dh-h2">
            How to read the comparison
          </h2>
          <div className="dh-grid dh-grid--3">
            <div className="dh-card">
              <h3>Same numbers as a report</h3>
              <p>
                Each number is the one a single report gives. The last column names the profile that is ahead and by how
                much, so a 12 point lead in real followers reads as +12 pts.
              </p>
            </div>
            <div className="dh-card">
              <h3>Size is context only</h3>
              <p>
                Followers and posts are shown for context and are not compared. A larger audience is not a more genuine
                one.
              </p>
            </div>
            <div className="dh-card">
              <h3>Close does not mean real</h3>
              <p>
                Two profiles can be close and still both be mostly fake. Look at the numbers before the difference. A
                score is evidence about an audience, not a verdict on a person.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProfileCard({
  side,
  outcome,
  loading,
  platform,
}: {
  side: Side;
  outcome?: AuditOutcome;
  loading: boolean;
  platform: Platform;
}) {
  const letter = side.toUpperCase();

  if (loading || !outcome) {
    return (
      <div className="tl-profile" aria-hidden="true">
        <span className="dh-skeleton tl-skel-avatar" />
        <span className="tl-profile__text">
          <span className="tl-profile__side">Profile {letter} · checking</span>
          <span className="dh-skeleton" />
        </span>
      </div>
    );
  }

  if (outcome.kind === 'developed') {
    const r = outcome.report;
    return (
      <div className="tl-profile">
        <Avatar src={r.avatarImage} name={r.name || r.handle} size="lg" />
        <div className="tl-profile__text">
          <span className="tl-profile__side">
            Profile {letter} · {r.platform}
          </span>
          <span className="tl-profile__name">{r.name}</span>
          <Link href={reportHref(r, platform)} className="dh-link">
            {r.handle}, full report →
          </Link>
        </div>
        <Badge tone={scoreTone(r.score)}>{verdictLabel(r.score)}</Badge>
      </div>
    );
  }

  if (outcome.kind === 'unreached') {
    return (
      <div className="tl-profile">
        <span className="tl-blank tl-blank--lg" data-tone="mid" aria-hidden="true">
          <Glyph name="user" size={30} />
        </span>
        <div className="tl-profile__text">
          <span className="tl-profile__side">Profile {letter}</span>
          <span className="tl-profile__name">@{outcome.handle}</span>
          <span className="tl-profile__note">The platform kept the numbers private.</span>
          <Link href={benchHref(outcome.handle, platform)} className="dh-link">
            Type them in →
          </Link>
        </div>
        <Badge tone="mid">Not reached</Badge>
      </div>
    );
  }

  return (
    <div className="tl-profile">
      <span className="tl-blank tl-blank--lg" data-tone="high" aria-hidden="true">
        <Glyph name="warning" size={30} />
      </span>
      <div className="tl-profile__text">
        <span className="tl-profile__side">Profile {letter}</span>
        <span className="tl-profile__name">@{outcome.handle}</span>
        <span className="tl-profile__note">{outcome.message}</span>
      </div>
      <Badge tone="high">No answer</Badge>
    </div>
  );
}

function CompareTable({ a, b }: { a: AuditResult; b: AuditResult }) {
  return (
    <div className="dh-tablewrap">
      <table className="dh-table">
        <caption className="sr-only">
          {a.handle} (profile A) compared with {b.handle} (profile B)
        </caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            <th scope="col" className="is-num">
              A: {a.handle}
            </th>
            <th scope="col" className="is-num">
              B: {b.handle}
            </th>
            <th scope="col">Difference</th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map((m) => {
            const va = m.get(a);
            const vb = m.get(b);
            const comparable = m.higherIsBetter !== null && Number.isFinite(va) && Number.isFinite(vb);
            const diff = comparable ? Math.abs(va - vb) : 0;
            const level = comparable && diff < (m.decimals ? 0.005 : 0.5);
            let ahead: Side | null = null;
            if (comparable && !level) {
              const aHigher = va > vb;
              ahead = m.higherIsBetter ? (aHigher ? 'a' : 'b') : aHigher ? 'b' : 'a';
            }
            const gap = m.decimals ? diff.toFixed(m.decimals) : String(Math.round(diff));
            const unitWord = m.unit === '%' ? ' pts' : '';
            const sign = m.higherIsBetter === false ? '−' : '+';
            return (
              <tr key={m.key}>
                <th scope="row" className="tl-measure">
                  {m.label}
                </th>
                <td className={ahead === 'a' ? 'is-num tl-lead' : 'is-num'}>
                  <data value={Number.isFinite(va) ? va : undefined}>
                    {fmt(va, m)}
                    {m.unit && Number.isFinite(va) ? m.unit : null}
                  </data>
                </td>
                <td className={ahead === 'b' ? 'is-num tl-lead' : 'is-num'}>
                  <data value={Number.isFinite(vb) ? vb : undefined}>
                    {fmt(vb, m)}
                    {m.unit && Number.isFinite(vb) ? m.unit : null}
                  </data>
                </td>
                <td>
                  {m.higherIsBetter === null ? (
                    <span className="dh-subtle">For context</span>
                  ) : level ? (
                    <Badge small tone="neutral">
                      Level
                    </Badge>
                  ) : comparable ? (
                    <Badge small tone="low">
                      {ahead!.toUpperCase()} is better: {sign}
                      {gap}
                      {unitWord}
                    </Badge>
                  ) : (
                    <span className="dh-subtle">No number</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
