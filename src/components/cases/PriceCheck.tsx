'use client';

import React, { useId, useState } from 'react';

/**
 * Marketplace price check. Plain arithmetic: how far below the going rate
 * is the asking price? It does not score the seller and claims nothing
 * beyond the subtraction it shows.
 */

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function toNumber(v: string) {
  const n = Number(v.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

type PriceTone = 'neutral' | 'ok' | 'caution';

function reading(pct: number, usual: number, asking: number): { tone: PriceTone; title: string; text: string } {
  if (usual <= 0 || asking <= 0) {
    return {
      tone: 'neutral',
      title: 'Waiting for two prices',
      text: 'Put in what this item usually sells for second-hand and what the seller is asking.',
    };
  }
  if (pct <= 0) {
    return {
      tone: 'ok',
      title: 'At or above the going rate',
      text: 'Nothing unusual about the price. You can still haggle, and the usual payment advice still applies.',
    };
  }
  if (pct < 15) {
    return {
      tone: 'ok',
      title: 'Ordinary haggling range',
      text: 'A normal second-hand price. Check the item works before you pay and you’re in good shape.',
    };
  }
  if (pct < 35) {
    return {
      tone: 'neutral',
      title: 'A good deal',
      text: 'Good deals happen: someone moving house, someone who wants it gone. Ask one or two questions and keep payment on the platform.',
    };
  }
  return {
    tone: 'caution',
    title: 'Far below the going rate',
    text: 'Prices this low on things people want are how most marketplace scams start. Ask why it’s so cheap, ask for a fresh photo, and don’t pay anything you can’t get back.',
  };
}

/** Kit tones: green for an ordinary price, blue for neutral, amber for a price worth questioning. */
const KIT_TONE: Record<PriceTone, 'low' | 'info' | 'mid'> = { ok: 'low', neutral: 'info', caution: 'mid' };

export function PriceCheck({ slug }: { slug: string }) {
  const id = useId();
  const [usual, setUsual] = useState('800');
  const [asking, setAsking] = useState('290');
  const u = toNumber(usual);
  const a = toNumber(asking);
  const pct = u > 0 && a > 0 ? Math.round(((u - a) / u) * 100) : 0;
  const r = reading(pct, u, a);
  const below = Math.max(0, pct);
  const tone = KIT_TONE[r.tone];

  return (
    <section className="dh-two dh-two--side-left uc-tool" aria-labelledby={`${slug}-price`}>
      <div className="uc-tool__head">
        <h2 id={`${slug}-price`} className="dh-h2">
          How cheap is too cheap?
        </h2>
        <div className="uc-body">
          <p>
            Look up what the same item has actually sold for recently (sold listings, not asking prices), then put both
            numbers in. This is subtraction, not a verdict. It just makes the gap easy to see.
          </p>
        </div>
      </div>

      <div className="dh-panel">
        <div className="dh-panel__head">
          <p className="dh-panel__title">Price against the going rate</p>
        </div>
        <div className="dh-panel__body">
          <div className="dh-fields">
            <div className="dh-field">
              <label className="dh-field__label" htmlFor={`${id}-usual`}>
                Usual second-hand price (USD)
              </label>
              <input
                id={`${id}-usual`}
                className="dh-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={usual}
                onChange={(e) => setUsual(e.target.value)}
              />
            </div>
            <div className="dh-field">
              <label className="dh-field__label" htmlFor={`${id}-asking`}>
                Seller’s asking price (USD)
              </label>
              <input
                id={`${id}-asking`}
                className="dh-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={asking}
                onChange={(e) => setAsking(e.target.value)}
              />
            </div>
          </div>

          <output className="uc-tool__result" htmlFor={`${id}-usual ${id}-asking`} aria-live="polite" data-tone={r.tone}>
            <span className="dh-stat">
              <span className="dh-stat__label">Below the going rate</span>
              <span className="dh-stat__value" data-tone={r.tone === 'neutral' ? undefined : tone}>
                {below}
                <span className="dh-stat__unit">%</span>
              </span>
            </span>
            <span className="dh-bar__track uc-tool__track" aria-hidden="true">
              <span className="dh-bar__fill" data-tone={tone === 'info' ? undefined : tone} style={{ width: `${Math.min(100, below)}%` }} />
            </span>
            <span className="dh-callout uc-tool__callout" data-tone={tone}>
              <strong>{r.title}</strong>
              <span>{r.text}</span>
            </span>
            {u > 0 && a > 0 && pct > 0 ? (
              <span className="dh-subtle dh-num">
                {money.format(u)} usual − {money.format(a)} asked = {money.format(u - a)} off
              </span>
            ) : null}
          </output>
        </div>
      </div>
    </section>
  );
}
