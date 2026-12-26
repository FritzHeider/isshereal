"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Glyph } from "@/components/Glyph";
import { Badge } from "@/components/direct/Kit";
import { ToolOpening } from "@/components/tools/ToolOpening";
import { parseCount } from "@/lib/audit-engine";

/**
 * Audience tiers and their expected engagement rate. These are the same
 * baselines the profile check uses in calculateProfileScore (src/lib/audit-engine.ts),
 * along with its two cut-offs: under 0.25x the baseline is penalised as
 * "far below", over 3.5x as an unnatural spike. Keep the two in step.
 */
const TIERS: Array<{
  id: string;
  label: string;
  min: number;
  max: number;
  expected: number;
}> = [
  { id: "t1", label: "Up to 10K", min: 0, max: 10_000, expected: 2.5 },
  { id: "t2", label: "10K to 100K", min: 10_000, max: 100_000, expected: 3.2 },
  { id: "t3", label: "100K to 1M", min: 100_000, max: 1_000_000, expected: 2.0 },
  {
    id: "t4",
    label: "1M to 10M",
    min: 1_000_000,
    max: 10_000_000,
    expected: 1.4,
  },
  {
    id: "t5",
    label: "Over 10M",
    min: 10_000_000,
    max: Infinity,
    expected: 1.0,
  },
];
const LOW_CUT = 0.25;
const HIGH_CUT = 3.5;

function tierFor(followers: number) {
  if (followers > 10_000_000) return TIERS[4];
  if (followers > 1_000_000) return TIERS[3];
  if (followers > 100_000) return TIERS[2];
  if (followers > 10_000) return TIERS[1];
  return TIERS[0];
}

type BandId = "far" | "under" | "over" | "spike";

interface Band {
  id: BandId;
  name: string;
  from: number;
  to: number;
  verdict: string;
}

function bandsFor(expected: number): Band[] {
  return [
    {
      id: "far",
      name: "Very low",
      from: 0,
      to: expected * LOW_CUT,
      verdict:
        "More than three quarters below the typical rate for this audience size. Audiences that never interact look like this: bought, automated, or long gone quiet.",
    },
    {
      id: "under",
      name: "Below typical",
      from: expected * LOW_CUT,
      to: expected,
      verdict:
        "Below the typical rate, but inside the range real audiences fall in. Not a warning sign on its own.",
    },
    {
      id: "over",
      name: "Above typical",
      from: expected,
      to: expected * HIGH_CUT,
      verdict:
        "At or above the typical rate and inside the range real audiences fall in.",
    },
    {
      id: "spike",
      name: "Unusually high",
      from: expected * HIGH_CUT,
      to: expected * HIGH_CUT * 2,
      verdict:
        "More than three and a half times the typical rate. Engagement pods and bought likes tend to land here. So, now and then, does one post that went viral.",
    },
  ];
}

/** Position on the scale, 0 to 1. The four ranges are drawn at equal width. */
function positionOnScale(
  rate: number,
  bands: Band[],
): { pos: number; index: number; off: boolean } {
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    const last = i === bands.length - 1;
    if (rate < b.to || last) {
      const frac = Math.min(1, (rate - b.from) / (b.to - b.from));
      const off = last && rate > b.to;
      return {
        pos: (i + (off ? 0.97 : Math.max(0, frac))) / bands.length,
        index: i,
        off,
      };
    }
  }
  return { pos: 0, index: 0, off: false };
}

const fmtRate = (n: number) =>
  (n >= 10 ? n.toFixed(1) : n.toFixed(2)).replace(/\.?0+$/, "") || "0";
const parseFigure = (s: string) => {
  const cleaned = s.replace(/[,\s_]/g, "").trim();
  if (!cleaned) return NaN;
  if (/[KMB]$/i.test(cleaned) || /\b(?:THOUSAND|MILLION|BILLION)\b/i.test(cleaned)) {
    const n = parseCount(cleaned);
    return n > 0 ? n : NaN;
  }
  return parseFloat(cleaned);
};

interface Result {
  rate: number;
  followers: number;
  likes: number;
  comments: number;
}

export default function EngagementRatePage() {
  const [followers, setFollowers] = useState("");
  const [likes, setLikes] = useState("");
  const [comments, setComments] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [errors, setErrors] = useState<{
    followers?: string;
    likes?: string;
    comments?: string;
  }>({});

  const calculate = (e: React.FormEvent) => {
    e.preventDefault();
    const fRaw = parseFigure(followers);
    const lRaw = parseFigure(likes);
    const cRaw = parseFigure(comments);
    const next: typeof errors = {};
    if (!Number.isFinite(fRaw) || fRaw <= 0)
      next.followers = "Enter the follower count, a number above zero.";
    if (!Number.isFinite(lRaw) || lRaw < 0)
      next.likes = "Enter the average likes per post. Zero is allowed.";
    if (!Number.isFinite(cRaw) || cRaw < 0)
      next.comments = "Enter the average comments per post. Zero is allowed.";
    setErrors(next);
    if (Object.keys(next).length) {
      const first = next.followers
        ? "er-followers"
        : next.likes
          ? "er-likes"
          : "er-comments";
      document.getElementById(first)?.focus();
      return;
    }
    const f = fRaw || 1;
    const l = lRaw || 0;
    const c = cRaw || 0;
    const res = ((l + c) / f) * 100;
    setResult({
      rate: parseFloat(res.toFixed(2)),
      followers: f,
      likes: l,
      comments: c,
    });
  };

  const tier = result ? tierFor(result.followers) : null;
  const bands = tier ? bandsFor(tier.expected) : null;
  const placed = result && bands ? positionOnScale(result.rate, bands) : null;
  const band = placed && bands ? bands[placed.index] : null;
  const inRange = band ? band.id === "under" || band.id === "over" : false;

  return (
    /* One wrapper, like the homepage, so the old per-section heading reveal in motion.css does not apply. */
    <div className="tl-page">
      <ToolOpening
        id="er-title"
        tool="Engagement rate"
        title="Engagement rate calculator"
        lede="Enter followers, average likes and average comments. You get the engagement rate and see whether it is normal for an audience that size."
      />

      <section className="dh-section" aria-labelledby="er-form-title">
        <div className="dh-wrap">
          <div className="dh-two dh-two--even">
            <form className="dh-panel tl-form" onSubmit={calculate} noValidate>
              <div className="dh-panel__head">
                <h2 id="er-form-title" className="dh-panel__title">
                  Your numbers
                </h2>
              </div>
              <div className="dh-panel__body">
                <p className="dh-help">
                  Use averages from the last ten to twelve posts. Pinned posts
                  and one-off giveaways skew the result.
                </p>
                <NumberField
                  id="er-followers"
                  label="Followers"
                  value={followers}
                  onChange={setFollowers}
                  placeholder="48,210"
                  error={errors.followers}
                />
                <div className="dh-fields">
                  <NumberField
                    id="er-likes"
                    label="Average likes"
                    value={likes}
                    onChange={setLikes}
                    placeholder="1,200"
                    error={errors.likes}
                  />
                  <NumberField
                    id="er-comments"
                    label="Average comments"
                    value={comments}
                    onChange={setComments}
                    placeholder="45"
                    error={errors.comments}
                  />
                </div>
                <button
                  type="submit"
                  className="dh-btn dh-btn--primary dh-btn--lg dh-btn--block"
                >
                  Calculate
                </button>
                <p className="tl-fine">
                  Formula: (likes + comments) ÷ followers × 100
                </p>
              </div>
            </form>

            <div className="dh-panel">
              <div className="dh-panel__head">
                <h2 className="dh-panel__title">Result</h2>
              </div>
              <div className="dh-panel__body" aria-live="polite">
                {result && tier && bands && placed && band ? (
                  <>
                    <div className="tl-rate">
                      <p
                        className="tl-rate__value"
                        data-tone={inRange ? "low" : "high"}
                      >
                        <span className="sr-only">Engagement rate: </span>
                        {fmtRate(result.rate)}
                        <span className="tl-rate__unit">%</span>
                      </p>
                      <Badge tone={inRange ? "low" : "high"}>{band.name}</Badge>
                    </div>
                    <p className="dh-muted">{band.verdict}</p>

                    <figure className="tl-scale" aria-labelledby="er-caption">
                      <div className="tl-scale__bar" aria-hidden="true">
                        <div className="tl-scale__track">
                          {bands.map((b) => (
                            <span
                              key={b.id}
                              className="tl-scale__seg"
                              data-band={b.id}
                            />
                          ))}
                        </div>
                        <span
                          className="tl-scale__mark"
                          style={{ "--pos": placed.pos } as React.CSSProperties}
                        />
                      </div>
                      <ol className="tl-ranges" role="list">
                        {bands.map((b, i) => (
                          <li
                            key={b.id}
                            className="tl-range"
                            data-band={b.id}
                            aria-current={
                              i === placed.index ? "true" : undefined
                            }
                          >
                            <span className="tl-range__name">
                              <span
                                className="tl-range__dot"
                                aria-hidden="true"
                              />
                              {b.name}
                              {i === placed.index ? (
                                <span className="sr-only">
                                  {" "}
                                  (this profile)
                                </span>
                              ) : null}
                            </span>
                            <span className="tl-range__value">
                              {i === bands.length - 1
                                ? `over ${fmtRate(b.from)}%`
                                : `${fmtRate(b.from)}% to ${fmtRate(b.to)}%`}
                            </span>
                          </li>
                        ))}
                      </ol>
                      <figcaption id="er-caption">
                        Audience size {tier.label}, typical rate{" "}
                        {fmtRate(tier.expected)}%. {fmtRate(result.rate)}% is in
                        the {band.name.toLowerCase()} range
                        {placed.off ? ", beyond the end of the scale" : ""}.
                      </figcaption>
                    </figure>

                    <p className="tl-working">
                      How we got it:{" "}
                      <code>
                        ({result.likes.toLocaleString("en-US")} +{" "}
                        {result.comments.toLocaleString("en-US")}) ÷{" "}
                        {result.followers.toLocaleString("en-US")} × 100 ={" "}
                        {result.rate}%
                      </code>
                    </p>
                  </>
                ) : (
                  <div className="dh-empty">
                    <p className="dh-empty__title">Nothing calculated yet</p>
                    <p>
                      Enter the three numbers and select Calculate. The rate
                      shows here, with the normal range for that audience size.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className="dh-section dh-section--tint"
        aria-labelledby="er-tiers-title"
      >
        <div className="dh-wrap">
          <h2 id="er-tiers-title" className="dh-h2">
            Typical rates by audience size
          </h2>
          <p className="dh-sub">
            Larger audiences interact less per follower. That is normal, not
            suspicious, so we compare a rate with the typical rate for the
            profile’s size and not with one number for everyone.
          </p>
          <div className="dh-two tl-gap">
            <div className="dh-tablewrap">
              <table className="dh-table">
                <caption className="sr-only">
                  Typical engagement rate and the very low and unusually high
                  cut-offs for each audience size
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Followers</th>
                    <th scope="col" className="is-num">
                      Typical rate
                    </th>
                    <th scope="col" className="is-num">
                      Very low below
                    </th>
                    <th scope="col" className="is-num">
                      Unusually high above
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {TIERS.map((t) => (
                    <tr
                      key={t.id}
                      aria-current={tier?.id === t.id ? "true" : undefined}
                    >
                      <th scope="row">{t.label}</th>
                      <td className="is-num">{fmtRate(t.expected)}%</td>
                      <td className="is-num dh-bad">
                        {fmtRate(t.expected * LOW_CUT)}%
                      </td>
                      <td className="is-num dh-bad">
                        {fmtRate(t.expected * HIGH_CUT)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="dh-card">
              <h3>How reports use these</h3>
              <p>
                The same typical rates feed every report. A rate under a quarter
                of the typical rate, or over three and a half times it, counts
                against the score. Everything in between counts as normal.
              </p>
              <p>Want the whole picture, not just one ratio?</p>
              <Link href="/analyze" className="dh-btn dh-btn--ghost">
                Run a full fake follower check
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  error?: string;
}) {
  return (
    <div className="dh-field">
      <label className="dh-field__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="dh-input"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="dh-error tl-error">
          <Glyph name="warning" size={16} />
          {error}
        </p>
      ) : null}
    </div>
  );
}
