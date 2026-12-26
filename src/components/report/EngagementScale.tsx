import React from 'react';
import { engagementBands, tierFor } from '@/lib/benchmarks';

/** Plain wording for each band of the scale, keyed by the band keys in src/lib/benchmarks.ts. */
const BAND_TEXT: Record<string, { legend: string; sentence: string; tone: 'bad' | 'warn' | 'good' }> = {
  thin: { legend: 'Far below normal', sentence: 'far below normal', tone: 'bad' },
  low: { legend: 'Below normal', sentence: 'below normal', tone: 'warn' },
  healthy: { legend: 'Normal', sentence: 'in the normal range', tone: 'good' },
  high: { legend: 'Above normal', sentence: 'above normal', tone: 'warn' },
  spike: { legend: 'Unusually high', sentence: 'unusually high', tone: 'bad' },
};

const pct = (n: number) => `${Number(n.toFixed(2))}%`;

function sizeLabel(label: string): string {
  const range = label.replace('–', ' to ');
  return /^under/i.test(range) ? `fewer than ${range.replace(/^under\s*/i, '')}` : range;
}

/**
 * Engagement rate on a labelled horizontal scale: five ranges for accounts
 * of this size, a marker for this profile, and one sentence that says what
 * the position means.
 */
export function EngagementScale({ followers, rate }: { followers: number; rate: number | null }) {
  const tier = tierFor(followers);
  const bands = engagementBands(tier.expected);
  const max = bands[bands.length - 1].to;
  const pos = rate == null ? null : Math.min(100, Math.max(0, (rate / max) * 100));
  const current = rate == null ? null : bands.find((b) => rate >= b.from && rate < b.to) || bands[bands.length - 1];
  const size = sizeLabel(tier.label);
  const align = pos == null ? undefined : pos < 14 ? 'start' : pos > 86 ? 'end' : 'center';

  const sentence =
    rate == null || !current
      ? `No engagement figure was shared for this profile, so there is no marker on the scale. Accounts with ${size} followers usually sit near ${pct(tier.expected)}.`
      : `This profile’s engagement rate is ${rate.toFixed(2)}%. Accounts with ${size} followers usually sit near ${pct(tier.expected)}, so this is ${BAND_TEXT[current.key].sentence}.`;

  return (
    <figure className="rp-scale">
      <div className="rp-scale__plot" aria-hidden="true">
        {pos != null && rate != null ? (
          <span className="rp-scale__marker" data-align={align} style={{ left: `${pos}%` }}>
            <span className="rp-scale__value">{rate.toFixed(2)}%</span>
          </span>
        ) : null}
        <div className="rp-scale__track">
          {bands.map((b) => (
            <span key={b.key} className="rp-scale__band" data-tone={BAND_TEXT[b.key].tone} style={{ flexGrow: b.to - b.from }} />
          ))}
        </div>
        <div className="rp-scale__ends">
          <span>0%</span>
          <span>{pct(max)}</span>
        </div>
      </div>
      <ul role="list" className="rp-scale__legend">
        {bands.map((b) => (
          <li key={b.key} data-current={current?.key === b.key ? 'true' : undefined}>
            <span className="rp-scale__swatch" data-tone={BAND_TEXT[b.key].tone} aria-hidden="true" />
            <span>
              {BAND_TEXT[b.key].legend}
              <span className="rp-scale__range"> {pct(b.from)} to {pct(b.to)}</span>
            </span>
          </li>
        ))}
      </ul>
      <figcaption className="rp-scale__caption">{sentence}</figcaption>
    </figure>
  );
}
