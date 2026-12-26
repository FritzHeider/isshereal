'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { SAMPLE_REPORTS } from '@/data/content';
import { VERIFIED_CREATORS } from '@/data/verified-creators';
import { calculateProfileScore, parseCount, type AuditResult } from '@/lib/audit-engine';
import { formatPlatformName, type SupportedPlatform } from '@/lib/handle-parser';
import { verdictLabel } from '@/lib/utils';
import { Avatar, Badge, Crumbs, fakeTone, scoreTone } from '@/components/direct/Kit';
import { Glyph, platformGlyph } from '@/components/Glyph';
import { NumbersForm } from '@/components/report/NumbersForm';
import { EngagementScale } from '@/components/report/EngagementScale';
import { ReportSummary } from '@/components/report/ReportSummary';
import { ShareActions } from '@/components/report/ShareActions';
import { ReportTools, ReportInsights, useReportInsights } from '@/components/report/ReportExtras';
import { ReportPageJsonLd } from '@/components/JsonLd';

export type Report = AuditResult & { needsVerification?: boolean };

function cleanNumber(val: string): number {
  return parseCount((val || '').trim());
}

/** Deterministic related reports (no shuffling, so server and client agree). */
function relatedFor(current: string) {
  const pool = [
    ...SAMPLE_REPORTS.map((r) => ({ id: r.id, rawKey: r.id, handle: r.handle, platform: r.platform, fakePct: r.fakePct, avatar: r.avatarImage })),
    ...Object.entries(VERIFIED_CREATORS)
      .filter(([, v]) => v.avatarUrl.startsWith('/'))
      .map(([id, v]) => ({ id: `${v.platform.toLowerCase()}_${id}`, rawKey: id, handle: v.handle, platform: v.platform, fakePct: v.fakePct, avatar: v.avatarUrl })),
  ].filter(
    (p, i, arr) =>
      p.id.toLowerCase() !== current &&
      p.rawKey.toLowerCase() !== current &&
      arr.findIndex((q) => q.avatar === p.avatar) === i,
  );
  const start = current.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % Math.max(1, pool.length);
  return Array.from({ length: Math.min(5, pool.length) }, (_, i) => pool[(start + i) % pool.length]);
}

function trail(handle: string) {
  return [{ label: 'Home', href: '/' }, { label: 'Check a profile', href: '/analyze' }, { label: handle }];
}

/**
 * The report view. Known profiles (verified creators and the fictional
 * examples) arrive resolved from the server as `initial`, so the whole
 * report is in the first HTML response; anything else is checked in the browser.
 */
export function ReportView({
  rawId,
  cleanHandle,
  platformHint = 'instagram',
  initial,
}: {
  rawId: string;
  cleanHandle: string;
  platformHint?: SupportedPlatform;
  initial: Report | null;
}) {
  const fmt = (n?: number) => (n ? n.toLocaleString('en-US') : '');
  const [phase, setPhase] = useState<'loading' | 'ready' | 'needs-numbers' | 'no-handle'>(initial ? 'ready' : 'loading');
  const [report, setReport] = useState<Report | null>(initial);
  const [adjusting, setAdjusting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editFollowers, setEditFollowers] = useState(fmt(initial?.followersCount));
  const [editFollowing, setEditFollowing] = useState(fmt(initial?.followingCount));
  const [editPosts, setEditPosts] = useState(fmt(initial?.postsCount));
  const [editLikes, setEditLikes] = useState('');
  const [editComments, setEditComments] = useState('');
  const insights = useReportInsights(report && !report.needsVerification && report.followersCount > 0 ? report.id : undefined);

  const fill = (r: { followersCount?: number; followingCount?: number; postsCount?: number }) => {
    if (r.followersCount) setEditFollowers(r.followersCount.toLocaleString('en-US'));
    if (r.followingCount) setEditFollowing(r.followingCount.toLocaleString('en-US'));
    if (r.postsCount) setEditPosts(r.postsCount.toLocaleString('en-US'));
  };

  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    async function load() {
      setPhase('loading');
      if (!cleanHandle) {
        setPhase('no-handle');
        return;
      }

      const platKey = platformHint.toLowerCase();
      // 2. A report made earlier in this browser (platform-scoped)
      try {
        const cached =
          localStorage.getItem(`audit_${rawId}`) ||
          localStorage.getItem(`audit_${platKey}_${cleanHandle}`) ||
          (platKey === 'instagram' ? localStorage.getItem(`audit_${cleanHandle}`) : null);
        if (cached) {
          const parsed = JSON.parse(cached) as Report;
          if (cancelled) return;
          if (!parsed.needsVerification && parsed.followersCount > 0) {
            setReport(parsed);
            fill(parsed);
            setPhase('ready');
            return;
          }
        }
      } catch {
        /* storage blocked or corrupt: fetch again */
      }

      // 3. A live check using the resolved platform
      try {
        const res = await fetch(
          `/api/audit?handle=${encodeURIComponent(cleanHandle)}&platform=${encodeURIComponent(platKey)}`,
        );
        if (res.ok) {
          const data = await res.json();
          // needsInput means the platform didn't answer and the numbers are placeholders: never show them as a result.
          if (data.report && data.report.followersCount > 0 && !data.needsInput && !data.report.needsVerification) {
            if (cancelled) return;
            setReport(data.report);
            fill(data.report);
            try {
              localStorage.setItem(`audit_${data.report.id}`, JSON.stringify(data.report));
            } catch {
              /* storage blocked */
            }
            setPhase('ready');
            return;
          }
        }
      } catch {
        /* the platform did not answer; fall through */
      }

      // 5. Nothing answered: ask for the public numbers rather than guess them.
      if (cancelled) return;
      setReport(null);
      setPhase('needs-numbers');
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawId, cleanHandle, platformHint]);

  const recalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const followers = cleanNumber(editFollowers);
    if (!followers || followers <= 0) {
      setError('Enter the follower count shown on the profile, greater than zero.');
      return;
    }
    setError(null);
    const updated = calculateProfileScore({
      platform: (report?.platform || formatPlatformName(platformHint)) as AuditResult['platform'],
      handle: report?.handle || `@${cleanHandle}`,
      name: report?.name || cleanHandle,
      followers,
      following: cleanNumber(editFollowing),
      posts: cleanNumber(editPosts),
      likes: editLikes.trim() ? cleanNumber(editLikes) : undefined,
      comments: editComments.trim() ? cleanNumber(editComments) : undefined,
      avatarUrl: report?.avatarImage || '',
    });
    updated.needsVerification = false;
    // Save on the server too, so it lands in the account's saved checks and
    // the report link works on other devices. The page doesn't wait for it.
    fetch('/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        handle: cleanHandle,
        platform: (updated.platform || formatPlatformName(platformHint)).toLowerCase(),
        followers,
        following: cleanNumber(editFollowing),
        posts: cleanNumber(editPosts),
        likes: editLikes.trim() ? cleanNumber(editLikes) : undefined,
        comments: editComments.trim() ? cleanNumber(editComments) : undefined,
      }),
    }).catch(() => undefined);
    setReport(updated);
    setAdjusting(false);
    setPhase('ready');
    try {
      localStorage.setItem(`audit_${updated.id}`, JSON.stringify(updated));
      localStorage.setItem(`audit_${updated.platform.toLowerCase()}_${cleanHandle}`, JSON.stringify(updated));
    } catch {
      /* storage blocked */
    }
  };

  /* ---------------------------------------------------------------- loading */
  // Same layout as the needs-numbers view, which is where most slow lookups
  // end up: the handle headline shows at once.
  if (phase === 'loading') {
    return (
      <div aria-busy="true">
        <header className="dh-pagehead">
          <div className="dh-pagehead__inner">
            <Crumbs trail={trail(`@${cleanHandle}`)} />
            <h1 className="dh-pagehead__title rp-handle">@{cleanHandle}</h1>
            <p className="dh-pagehead__lede rp-status" role="status">
              <span className="dh-spinner" aria-hidden="true" />
              <span>
                Checking this profile. We are reading its public numbers. If the platform won’t share them, you can type
                them in here.
              </span>
            </p>
          </div>
        </header>
        <section className="dh-section" aria-hidden="true">
          <div className="dh-wrap dh-wrap--narrow">
            <div className="dh-panel">
              <div className="dh-panel__body">
                <span className="dh-skeleton rp-skeleton--block" />
                <span className="dh-skeleton" />
                <span className="dh-skeleton rp-skeleton--short" />
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  /* -------------------------------------------------------------- no handle */
  if (phase === 'no-handle') {
    return (
      <header className="dh-pagehead rp-solo">
        <div className="dh-pagehead__inner">
          <h1 className="dh-pagehead__title">No profile to check</h1>
          <p className="dh-pagehead__lede">
            There was no handle in this address, so nothing was checked and nothing was guessed.
          </p>
          <div className="dh-pagehead__actions">
            <Link href="/analyze" className="dh-btn dh-btn--primary dh-btn--lg">
              Check a profile
            </Link>
          </div>
        </div>
      </header>
    );
  }

  /* ------------------------------------------------- needs public numbers */
  if (phase === 'needs-numbers' && !report) {
    return (
      <>
        <header className="dh-pagehead">
          <div className="dh-pagehead__inner">
            <Crumbs trail={trail(`@${cleanHandle}`)} />
            <span className="dh-pill">No result yet</span>
            <h1 className="dh-pagehead__title rp-handle">@{cleanHandle}</h1>
            <p className="dh-pagehead__lede">
              The platform didn’t share this profile’s numbers, so there is no result yet. Type in what the profile
              shows and we’ll check those. <strong>We won’t guess.</strong>
            </p>
          </div>
        </header>
        <section className="dh-section" aria-labelledby="numbers-title">
          <div className="dh-wrap dh-wrap--narrow">
            <div className="dh-panel">
              <div className="dh-panel__head">
                <h2 id="numbers-title" className="dh-panel__title">Enter the numbers from the profile page</h2>
              </div>
              <div className="dh-panel__body">
                <NumbersForm
                  idPrefix="numbers"
                  followers={editFollowers}
                  following={editFollowing}
                  posts={editPosts}
                  likes={editLikes}
                  comments={editComments}
                  onFollowers={setEditFollowers}
                  onFollowing={setEditFollowing}
                  onPosts={setEditPosts}
                  onLikes={setEditLikes}
                  onComments={setEditComments}
                  onSubmit={recalculate}
                  error={error}
                  submitLabel="Check these numbers"
                />
              </div>
            </div>
          </div>
        </section>
      </>
    );
  }

  if (!report) return null;

  /* ----------------------------------------------------------------- ready */
  const name = report.name || `@${cleanHandle}`;
  const handle = report.handle || `@${cleanHandle}`;
  const platform = report.platform || 'Instagram';
  const realPct = report.realPct ?? 100 - report.fakePct;
  const fakePct = report.fakePct;
  const tone = scoreTone(report.score) as 'low' | 'mid' | 'high';
  const flagged = tone !== 'low';
  const rate = parseFloat(String(report.engagementRate));
  const rateKnown = Number.isFinite(rate) && /%/.test(String(report.engagementRate));
  const ratio = report.followingCount ? report.followersCount / Math.max(1, report.followingCount) : null;
  const related = relatedFor(cleanHandle);
  const avatar = report.avatarImage && !report.avatarImage.includes('ui-avatars.com') ? report.avatarImage : undefined;
  const verdictWords = verdictLabel(report.score);
  const reach = rateKnown ? report.followersCount * (rate / 100) : null;
  const cpm = ({ youtube: 15, instagram: 10, tiktok: 8, x: 5 } as Record<string, number>)[platform.toLowerCase()] ?? 10;
  const usd = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
  const riskSignals = report.riskSignals || [];
  const verifiedSignals = report.verifiedSignals || [];
  const showName = name.replace(/^@/, '').toLowerCase() !== handle.replace(/^@/, '').toLowerCase();

  return (
    <article aria-labelledby="report-title">
      {/* Report header */}
      <header className="dh-pagehead">
        <div className="dh-pagehead__inner">
          <Crumbs trail={trail(handle)} />
          <Avatar src={avatar} name={name} size="xl" priority />
          <div className="rp-id">
            <h1 id="report-title" className="dh-pagehead__title rp-handle">{handle}</h1>
            {showName ? <p className="rp-name">{name}</p> : null}
            <p className="rp-meta">
              <span className="rp-meta__platform">
                <Glyph name={platformGlyph(platform)} size={18} /> {platform}
              </span>
              <span>{report.followers}</span>
              {report.isLive ? <span className="dh-tag">Live numbers</span> : null}
            </p>
          </div>
          <Badge tone={tone}>{verdictWords}</Badge>
          <div className="dh-pagehead__actions rp-actions">
            <button
              type="button"
              className="dh-btn dh-btn--ghost"
              aria-expanded={adjusting}
              aria-controls="adjust"
              onClick={() => setAdjusting((a) => !a)}
            >
              <Glyph name="edit" size={18} /> Adjust numbers
            </button>
            <ShareActions handle={handle} name={name} platform={platform} realPct={realPct} fakePct={fakePct} verdict={verdictWords} tone={tone} />
          </div>
          <ReportTools reportId={report.id} handle={report.handle} platform={report.platform} insights={insights.data} reload={insights.reload} />
        </div>
      </header>

      {/* Result */}
      <section className="dh-section" aria-labelledby="result-title">
        <div className="dh-wrap dh-stack dh-stack--lg">
          {adjusting && (
            <div id="adjust" className="dh-panel" role="region" aria-labelledby="adjust-title">
              <div className="dh-panel__head">
                <h2 id="adjust-title" className="dh-panel__title">Adjust the numbers</h2>
                <p className="dh-subtle">The result is worked out again from what you enter.</p>
              </div>
              <div className="dh-panel__body">
                <NumbersForm
                  idPrefix="adjust"
                  followers={editFollowers}
                  following={editFollowing}
                  posts={editPosts}
                  likes={editLikes}
                  comments={editComments}
                  onFollowers={setEditFollowers}
                  onFollowing={setEditFollowing}
                  onPosts={setEditPosts}
                  onLikes={setEditLikes}
                  onComments={setEditComments}
                  onSubmit={recalculate}
                  error={error}
                  submitLabel="Check again"
                  onCancel={() => setAdjusting(false)}
                />
              </div>
            </div>
          )}

          <div className="dh-report rp-report">
            <div className="dh-report__head">
              <h2 id="result-title" className="dh-panel__title">Result</h2>
              <p className="dh-report__meta">Estimated from the public numbers on the profile</p>
            </div>

            <dl className="dh-metrics">
              <div className="dh-metric">
                <dt>Real followers</dt>
                <dd className="dh-metric__value" data-tone="low">{realPct}%</dd>
                <dd className="rp-metric__note">Estimated share of the audience that behaves like real accounts.</dd>
              </div>
              <div className="dh-metric">
                <dt>Fake followers</dt>
                <dd className="dh-metric__value" data-tone="high">{fakePct}%</dd>
                <dd className="rp-metric__note">Estimated share that doesn’t: bots, bought accounts, or people who went quiet.</dd>
              </div>
              <div className="dh-metric">
                <dt>Engagement rate</dt>
                <dd className="dh-metric__value">{String(report.engagementRate)}</dd>
                <dd className="rp-metric__note">Likes and comments compared with the follower count.</dd>
              </div>
              <div className="dh-metric">
                <dt>Audience score</dt>
                <dd className="dh-metric__value">
                  {report.score}
                  <span className="dh-metric__unit">/100</span>
                </dd>
                <dd className="rp-metric__note">Higher means more of the audience looks real.</dd>
              </div>
            </dl>

            <div className="dh-split" role="img" aria-label={`${realPct}% real followers, ${fakePct}% fake followers`}>
              <span className="dh-split__real" style={{ width: `${realPct}%` }} />
              <span className="dh-split__fake" style={{ width: `${fakePct}%` }} />
            </div>
            {report.suspiciousSpike ? (
              <p className="rp-growth">
                <strong>Follower growth:</strong> {report.suspiciousSpike}
              </p>
            ) : null}

            <div className="dh-report__lists">
              <div>
                <h3>{flagged ? 'Why it was flagged' : 'Risk signals we checked'}</h3>
                <ul role="list" className="dh-flags">
                  {riskSignals.length ? (
                    riskSignals.map((s, i) => (
                      <li key={i} data-tone={flagged ? 'high' : undefined}>{s}</li>
                    ))
                  ) : (
                    <li>Nothing was flagged.</li>
                  )}
                </ul>
              </div>
              <div>
                <h3>What looks normal</h3>
                <ul role="list" className="dh-flags">
                  {verifiedSignals.length ? (
                    verifiedSignals.map((s, i) => (
                      <li key={i} data-tone="low">{s}</li>
                    ))
                  ) : (
                    <li>Nothing stood out as normal.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ReportInsights insights={insights.data} fakePct={fakePct} />

      {/* Details */}
      <section className="dh-section dh-section--tint" aria-labelledby="details-title">
        <div className="dh-wrap">
          <div className="dh-section__head">
            <h2 id="details-title" className="dh-h2">Details</h2>
            <p className="dh-sub">The numbers behind the result, and how the engagement rate compares with accounts of the same size.</p>
          </div>
          <div className="dh-two dh-two--even">
            <div className="dh-panel">
              <div className="dh-panel__head">
                <h3 className="dh-panel__title">Profile numbers</h3>
              </div>
              <div className="dh-panel__body">
                <dl className="dh-kv">
                  <div>
                    <dt>Platform</dt>
                    <dd>{platform}</dd>
                  </div>
                  <div>
                    <dt>Followers</dt>
                    <dd className="dh-num">{report.followersCount.toLocaleString('en-US')}</dd>
                  </div>
                  <div>
                    <dt>Following</dt>
                    <dd className="dh-num">{report.followingCount !== undefined ? report.followingCount.toLocaleString('en-US') : 'Not shared'}</dd>
                  </div>
                  <div>
                    <dt>Posts</dt>
                    <dd className="dh-num">{report.postsCount?.toLocaleString('en-US') ?? 'Not shared'}</dd>
                  </div>
                  <div>
                    <dt>Followers for each account followed</dt>
                    <dd className="dh-num">{ratio != null ? (ratio >= 10 ? Math.round(ratio).toLocaleString('en-US') : ratio.toFixed(2)) : 'Not shared'}</dd>
                  </div>
                  <div>
                    <dt>Verdict</dt>
                    <dd>{verdictWords}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="dh-panel">
              <div className="dh-panel__head">
                <h3 className="dh-panel__title">Engagement compared with the normal range</h3>
              </div>
              <div className="dh-panel__body">
                <EngagementScale followers={report.followersCount} rate={rateKnown ? rate : null} />
                <dl className="dh-kv">
                  <div>
                    <dt>Engagement rate</dt>
                    <dd className="dh-num">{String(report.engagementRate)}</dd>
                  </div>
                  <div>
                    <dt>Rate estimate per sponsored post</dt>
                    <dd className="dh-num">
                      {reach != null
                        ? `${usd(Math.max(10, Math.floor(((reach * cpm) / 1000) * 0.8)))} to ${usd(Math.ceil(((reach * cpm) / 1000) * 1.2))}`
                        : 'Needs an engagement figure'}
                    </dd>
                  </div>
                </dl>
                {reach != null ? (
                  <p className="dh-help">
                    The rate estimate is the engaged audience priced at ${cpm} per thousand for {platform}, give or take 20%.
                    Niche and negotiation move it.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Summary */}
      <section className="dh-section" aria-label="Summary">
        <div className="dh-wrap dh-wrap--narrow">
          <ReportSummary
            name={name}
            score={report.score}
            realPct={realPct}
            fakePct={fakePct}
            followersLabel={report.followers}
            riskSignals={riskSignals}
            verifiedSignals={verifiedSignals}
            flagged={flagged}
            checkedAt={report.timestamp || new Date().toISOString()}
          />
        </div>
      </section>

      {/* Related reports and the standing caveat */}
      <section className="dh-section dh-section--tint" aria-labelledby={related.length > 0 ? 'related-title' : undefined}>
        <div className="dh-wrap">
          {related.length > 0 && (
            <>
              <h2 id="related-title" className="dh-h2">Related reports</h2>
              <ul role="list" className="dh-examples rp-related">
                {related.map((r) => (
                  <li key={r.id}>
                    <Link href={`/report/${r.id}`} className="dh-example">
                      <Avatar src={r.avatar} name={r.handle} />
                      <span className="dh-example__text">
                        <span className="dh-example__handle">{r.handle}</span>
                        <span className="dh-example__meta">{r.platform}</span>
                      </span>
                      <Badge tone={fakeTone(r.fakePct)} small>{r.fakePct}% fake</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="dh-callout rp-caveat">A score is evidence about an audience, not a verdict on a person.</p>
        </div>
      </section>

      <ReportPageJsonLd handle={cleanHandle} score={report.score} verdict={report.verdict} />
    </article>
  );
}
