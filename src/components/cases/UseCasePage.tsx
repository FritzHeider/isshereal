import React from 'react';
import Link from 'next/link';
import { SAMPLE_REPORTS, type SampleReport } from '@/data/content';
import { verdictLabel } from '@/lib/utils';
import { Avatar, Badge, CtaBand, PageHead, Section, scoreTone } from '@/components/direct/Kit';
import { CheckForm } from './CheckForm';

/**
 * One shared layout for the four use-case pages:
 *
 *   1. Page head       breadcrumb, pill, the question, a short lede, jump button
 *   2. In short        the second lede paragraph plus three short cards or a callout
 *   3. Worked example  a fictional report card, same parts as the homepage sample
 *   4. Red flags       a two-column table (flag, what to do) and a numbered checklist,
 *                      followed by an optional calculator
 *   5. Check form      one search box that sends the handle to /analyze
 *   6. Limits          what a score cannot tell you, with three short questions
 *   7. Other use cases links to the other three pages
 *   8. Closing band
 *
 * Each page supplies its own copy. Styles: kit classes (dh-*) plus the few
 * page-specific rules in src/styles/pages/cases.css (uc-*).
 */

export interface UseCaseFlag {
  flag: React.ReactNode;
  action: React.ReactNode;
}

export interface UseCaseQuestion {
  q: string;
  a: React.ReactNode;
}

export interface UseCaseKeyPoint {
  title: string;
  text?: React.ReactNode;
}

export interface UseCasePageProps {
  slug: string;
  /** Short page name, used in the breadcrumb and the pill. */
  name: string;
  head: {
    title: string;
    lede: React.ReactNode;
    /** Second paragraph, shown just under the page head. */
    intro: React.ReactNode;
    /** Three short cards under the intro. */
    keyPoints?: { title: string; items: UseCaseKeyPoint[] };
    /** A single highlighted line under the intro, used instead of cards. */
    callout?: React.ReactNode;
  };
  example: {
    reportId: string;
    title: string;
    body: React.ReactNode;
    /** Labels for the two percentages. Defaults suit profiles that are not about followers. */
    realLabel?: string;
    fakeLabel?: string;
    scoreLabel?: string;
    /** Show the engagement rate as a fourth number. */
    showEngagement?: boolean;
    /** One plain-language note per verifiedSignal, in order. */
    realNotes: React.ReactNode[];
    /** One plain-language note per riskSignal, in order. */
    fakeNotes: React.ReactNode[];
  };
  flags: {
    title: string;
    lede: React.ReactNode;
    /** Column heading for the first column of the table. */
    flagLabel?: string;
    items: UseCaseFlag[];
    checklist: {
      title: string;
      steps: React.ReactNode[];
    };
  };
  /** Optional calculator, shown under the red flags. */
  extra?: React.ReactNode;
  check: {
    title: string;
    lede: React.ReactNode;
    label: string;
    placeholder: string;
    hint: React.ReactNode;
  };
  limits: {
    title: string;
    body: React.ReactNode;
    questions: UseCaseQuestion[];
  };
}

const USE_CASES: { slug: string; title: string; text: string }[] = [
  { slug: 'dating-safety', title: 'Dating safety', text: 'Is your match real?' },
  { slug: 'marketplace-buyers', title: 'Marketplace buyers', text: 'Is the seller real?' },
  { slug: 'hiring-freelancers', title: 'Hiring freelancers', text: 'Is the freelancer real?' },
  { slug: 'influencer-vetting', title: 'Influencer vetting', text: 'Is the audience real?' },
];

function getReport(id: string): SampleReport {
  const report = SAMPLE_REPORTS.find((r) => r.id === id);
  if (!report) throw new Error(`Use-case page: no sample report with id "${id}"`);
  return report;
}

export function UseCasePage(props: UseCasePageProps) {
  const { slug, name, head, example, flags, extra, check, limits } = props;
  const report = getReport(example.reportId);
  const fakePct = report.fakePct;
  const realPct = 100 - report.fakePct;
  const handle = report.handle.startsWith('@') ? report.handle : `@${report.handle}`;
  const others = USE_CASES.filter((c) => c.slug !== slug);
  const id = (part: string) => `${slug}-${part}`;
  const realLabel = example.realLabel ?? 'Looks real';
  const fakeLabel = example.fakeLabel ?? 'Looks fake';

  return (
    <article className="uc" aria-labelledby={id('title')}>
      {/* 1. Page head */}
      <PageHead
        id={id('title')}
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Use cases', href: '/#cases' }, { label: name }]}
        pill={name}
        title={head.title}
        lede={head.lede}
      >
        <a className="dh-btn dh-btn--primary dh-btn--lg" href={`#${id('intake')}`}>
          Check a profile
        </a>
      </PageHead>

      {/* 2. In short */}
      <Section labelledBy={head.keyPoints ? id('short') : undefined} className="uc-short">
        <p className="uc-intro">{head.intro}</p>
        {head.keyPoints ? (
          <>
            <h2 id={id('short')} className="dh-eyebrow uc-short__title">
              {head.keyPoints.title}
            </h2>
            <ul role="list" className="dh-grid dh-grid--3 dh-grid--flush">
              {head.keyPoints.items.map((item) => (
                <li key={item.title} className="dh-card">
                  <h3>{item.title}</h3>
                  {item.text ? <p>{item.text}</p> : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {head.callout ? (
          <p className="dh-callout uc-short__callout" data-tone="info">
            {head.callout}
          </p>
        ) : null}
      </Section>

      {/* 3. Worked example */}
      <Section tint labelledBy={id('example')}>
        <div className="dh-section__head">
          <h2 id={id('example')} className="dh-h2">
            {example.title}
          </h2>
          <div className="uc-body">{example.body}</div>
        </div>

        <article className="dh-report uc-report" aria-label={`Fictional example report for ${handle}`}>
          <header className="dh-report__head">
            <div className="dh-report__who">
              <Avatar src={report.avatarImage} name={report.handle} />
              <div>
                <p className="dh-report__handle">{handle}</p>
                <p className="dh-report__meta">
                  {report.platform} · {report.followers} · fictional example
                </p>
              </div>
            </div>
            <Badge tone={scoreTone(report.score)}>{verdictLabel(report.score)}</Badge>
          </header>

          <dl className="dh-metrics">
            <div className="dh-metric">
              <dt>{realLabel}</dt>
              <dd className="dh-metric__value" data-tone="low">
                {realPct}%
              </dd>
            </div>
            <div className="dh-metric">
              <dt>{fakeLabel}</dt>
              <dd className="dh-metric__value" data-tone="high">
                {fakePct}%
              </dd>
            </div>
            {example.showEngagement ? (
              <div className="dh-metric">
                <dt>Engagement rate</dt>
                <dd className="dh-metric__value">{report.engagementRate}</dd>
              </div>
            ) : null}
            <div className="dh-metric">
              <dt>{example.scoreLabel ?? 'Score'}</dt>
              <dd className="dh-metric__value">
                {report.score}
                <span className="dh-metric__unit">/100</span>
              </dd>
            </div>
          </dl>

          <div className="dh-split" role="img" aria-label={`${realPct}% looks real, ${fakePct}% looks fake`}>
            <span className="dh-split__real" style={{ width: `${realPct}%` }} />
            <span className="dh-split__fake" style={{ width: `${fakePct}%` }} />
          </div>

          <div className="dh-report__lists">
            <div>
              <h3>What looked fake</h3>
              <ul role="list" className="dh-flags">
                {report.riskSignals.map((signal, i) => (
                  <li key={signal} data-tone="high">
                    <strong className="uc-signal">{signal}</strong>
                    {example.fakeNotes[i] ? <span className="uc-signal__why">{example.fakeNotes[i]}</span> : null}
                  </li>
                ))}
                <li data-tone="high">
                  <strong className="uc-signal">{report.suspiciousSpike}</strong>
                </li>
              </ul>
            </div>
            <div>
              <h3>What looked real</h3>
              <ul role="list" className="dh-flags">
                {report.verifiedSignals.map((signal, i) => (
                  <li key={signal} data-tone="low">
                    <strong className="uc-signal">{signal}</strong>
                    {example.realNotes[i] ? <span className="uc-signal__why">{example.realNotes[i]}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <footer className="dh-report__foot">
            <p className="dh-subtle">Fictional example. The handle, photo and numbers are made up to show how a report reads.</p>
          </footer>
        </article>
      </Section>

      {/* 4. Red flags, checklist, optional calculator */}
      <Section labelledBy={id('flags')}>
        <div className="dh-section__head">
          <h2 id={id('flags')} className="dh-h2">
            {flags.title}
          </h2>
          <div className="uc-body">{flags.lede}</div>
        </div>

        <div className="dh-two">
          <div className="dh-tablewrap uc-flagtable">
            <table className="dh-table">
              <thead>
                <tr>
                  <th scope="col">{flags.flagLabel ?? 'Red flag'}</th>
                  <th scope="col">What to do</th>
                </tr>
              </thead>
              <tbody>
                {flags.items.map((item, i) => (
                  <tr key={i}>
                    <td className="uc-flagtable__flag">{item.flag}</td>
                    <td className="uc-flagtable__do" data-label="What to do">
                      {item.action}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <aside className="dh-card dh-card--tint" aria-labelledby={id('checklist')}>
            <h3 id={id('checklist')}>{flags.checklist.title}</h3>
            <ol className="dh-numbered">
              {flags.checklist.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </aside>
        </div>

        {extra ? <div className="uc-extra">{extra}</div> : null}
      </Section>

      {/* 5. Check form */}
      <Section tint id={id('intake')} labelledBy={id('intake-title')} className="uc-anchor">
        <div className="uc-check">
          <h2 id={id('intake-title')} className="dh-h2">
            {check.title}
          </h2>
          <div className="uc-body uc-body--center">{check.lede}</div>
          <CheckForm label={check.label} placeholder={check.placeholder} hint={check.hint} />
        </div>
      </Section>

      {/* 6. Limits */}
      <Section labelledBy={id('limits')}>
        <div className="dh-section__head">
          <h2 id={id('limits')} className="dh-h2">
            {limits.title}
          </h2>
          <div className="uc-body">{limits.body}</div>
        </div>
        <p className="dh-callout" data-tone="info">
          <strong>A score is evidence about an audience, not a verdict on a person.</strong>
        </p>
        <div className="dh-grid dh-grid--3 uc-questions">
          {limits.questions.map((item) => (
            <div key={item.q} className="dh-card">
              <h3>{item.q}</h3>
              <div className="uc-answer">{item.a}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* 7. Other use cases */}
      <Section tint labelledBy={id('others')}>
        <nav aria-labelledby={id('others')}>
          <h2 id={id('others')} className="dh-h2">
            Other use cases
          </h2>
          <div className="dh-grid dh-grid--3">
            {others.map((c) => (
              <Link key={c.slug} href={`/use-cases/${c.slug}`} className="dh-card dh-card--link">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="dh-link">Learn more →</span>
              </Link>
            ))}
          </div>
        </nav>
      </Section>

      {/* 8. Closing band */}
      <CtaBand title="Check a profile now. Every result, free." />
    </article>
  );
}
