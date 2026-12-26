'use client';

import React, { useId, useState } from 'react';
import { Stat } from '@/components/direct/Kit';

/**
 * Influencer fee against the real audience. Arithmetic on numbers the
 * visitor types in (or reads off a report): what share of the fee is aimed
 * at fake followers, and the cost per thousand real followers.
 */

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const count = new Intl.NumberFormat('en-US');

function toNumber(v: string) {
  const n = Number(v.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function FakeFollowerCost({ slug }: { slug: string }) {
  const id = useId();
  const [followers, setFollowers] = useState('480000');
  const [fee, setFee] = useState('3000');
  const [fakeShare, setFakeShare] = useState('67');

  const f = toNumber(followers);
  const p = toNumber(fee);
  const g = Math.min(100, Math.max(0, toNumber(fakeShare)));
  const ready = f > 0 && p > 0;
  const realFollowers = Math.round(f * (1 - g / 100));
  const toFakes = Math.round(p * (g / 100));
  const statedCpm = ready ? (p / f) * 1000 : 0;
  const realCpm = ready && realFollowers > 0 ? (p / realFollowers) * 1000 : 0;

  return (
    <section className="dh-two dh-two--side-left uc-tool" aria-labelledby={`${slug}-cost`}>
      <div className="uc-tool__head">
        <h2 id={`${slug}-cost`} className="dh-h2">
          What the fake followers cost you
        </h2>
        <div className="uc-body">
          <p>
            Put in the creator’s follower count, the fee they quoted, and the fake share from their report. The
            arithmetic shows how much of the fee is aimed at fake followers. A fair counter-offer starts from the real
            audience, not the follower count.
          </p>
        </div>
      </div>

      <div className="dh-panel">
        <div className="dh-panel__head">
          <p className="dh-panel__title">Fee per real follower</p>
        </div>
        <div className="dh-panel__body">
          <div className="dh-fields">
            <div className="dh-field">
              <label className="dh-field__label" htmlFor={`${id}-followers`}>
                Followers
              </label>
              <input
                id={`${id}-followers`}
                className="dh-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={followers}
                onChange={(e) => setFollowers(e.target.value)}
              />
            </div>
            <div className="dh-field">
              <label className="dh-field__label" htmlFor={`${id}-fee`}>
                Quoted fee (USD)
              </label>
              <input
                id={`${id}-fee`}
                className="dh-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
            </div>
            <div className="dh-field">
              <label className="dh-field__label" htmlFor={`${id}-fake`}>
                Fake share (%)
              </label>
              <input
                id={`${id}-fake`}
                className="dh-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={fakeShare}
                onChange={(e) => setFakeShare(e.target.value)}
                aria-describedby={`${id}-fake-hint`}
              />
              <span id={`${id}-fake-hint`} className="dh-help">
                From the creator’s report. 0 to 100.
              </span>
            </div>
          </div>

          <div className="uc-tool__result" role="status" aria-live="polite">
            {ready ? (
              <>
                <div className="dh-stats">
                  <Stat label="Fee aimed at fake followers" value={money.format(toFakes)} tone="high" />
                  <Stat label="Real followers" value={count.format(realFollowers)} tone="low" />
                </div>
                <div className="dh-split uc-tool__split" aria-hidden="true">
                  <span className="dh-split__real" style={{ width: `${100 - g}%` }} />
                  <span className="dh-split__fake" style={{ width: `${g}%` }} />
                </div>
                <dl className="dh-kv">
                  <div>
                    <dt>Per 1,000 followers</dt>
                    <dd>{money2.format(statedCpm)} as quoted</dd>
                  </div>
                  <div>
                    <dt>Per 1,000 real followers</dt>
                    <dd>{realFollowers > 0 ? `${money2.format(realCpm)} in practice` : 'No real audience to divide by'}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="dh-muted">Put in a follower count and a fee to see the split.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
