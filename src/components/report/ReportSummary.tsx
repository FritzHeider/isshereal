'use client';

import React, { useEffect, useState } from 'react';

/**
 * The report in plain sentences, written from the report's own numbers.
 * Where the browser ships an on-device summarizer, the visitor can ask for
 * a shorter version; nothing is sent anywhere.
 */
export function ReportSummary({
  name,
  score,
  realPct,
  fakePct,
  followersLabel,
  riskSignals,
  verifiedSignals,
  flagged,
  checkedAt,
}: {
  name: string;
  score: number;
  realPct: number;
  fakePct: number;
  followersLabel: string;
  riskSignals: string[];
  verifiedSignals: string[];
  /** False when the audience looks real, so the risk list is what was checked, not what was found. */
  flagged: boolean;
  checkedAt: string;
}) {
  const [supported, setSupported] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSupported('ai' in globalThis && 'summarizer' in ((globalThis as any).ai || {}));
  }, []);

  const lead =
    score >= 75
      ? `Most of ${name}’s audience looks real. ${realPct}% of the audience looks like real accounts and ${fakePct}% looks fake, which is ordinary for an account of this size.`
      : score >= 50
        ? `${name}’s audience is mixed. ${realPct}% of the audience looks real and ${fakePct}% looks fake. That is enough to look closer before you rely on the numbers.`
        : `Most of ${name}’s audience looks fake. Only ${realPct}% looks like real accounts and ${fakePct}% looks fake. Do not take the ${followersLabel} shown on the profile at face value.`;

  const summarize = async () => {
    setBusy(true);
    try {
      const ai = (globalThis as any).ai;
      const s = await ai.summarizer.create({ type: 'tl;dr', length: 'short' });
      const text = [lead, ...riskSignals, ...verifiedSignals].join(' ');
      setSummary(await s.summarize(text));
    } catch {
      setSummary('The on-device summarizer didn’t respond. The summary above says the same thing at more length.');
    } finally {
      setBusy(false);
    }
  };

  const checked = new Date(checkedAt);
  const checkedValid = !Number.isNaN(checked.getTime());

  return (
    <article className="dh-panel" aria-labelledby="summary-title">
      <header className="dh-panel__head">
        <h2 id="summary-title" className="dh-panel__title">Summary</h2>
        {checkedValid ? (
          <p className="dh-subtle">
            Checked{' '}
            <time dateTime={checkedAt} suppressHydrationWarning>
              {checked.toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </time>
          </p>
        ) : null}
      </header>
      <div className="dh-panel__body rp-summary">
        <p className="rp-summary__lead">{lead}</p>
        {riskSignals.length > 0 && (
          <p>
            <strong>{flagged ? 'What looks fake:' : 'Risk signals we checked:'}</strong> {riskSignals.map((s) => s.replace(/\.$/, '')).join('; ')}.
          </p>
        )}
        {verifiedSignals.length > 0 && (
          <p>
            <strong>What looks real:</strong> {verifiedSignals.map((s) => s.replace(/\.$/, '')).join('; ')}.
          </p>
        )}
        <p>
          This report describes an audience, not a person. Fake followers can be bots, bought followers, or real people who simply went quiet.
        </p>
        {summary ? (
          <p className="dh-callout" data-tone="info">
            <strong>In short:</strong> {summary}
          </p>
        ) : null}
        {supported && !summary ? (
          <div>
            <button type="button" className="dh-btn dh-btn--ghost" onClick={summarize} disabled={busy}>
              {busy ? <span className="dh-spinner" aria-hidden="true" /> : null}
              {busy ? 'Summarizing on this device' : 'Summarize on this device'}
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
