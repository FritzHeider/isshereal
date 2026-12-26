'use client';

import React from 'react';

const TIERS = [
  { label: '10K', followers: '10,000', following: '450', posts: '95' },
  { label: '50K', followers: '50,000', following: '720', posts: '180' },
  { label: '250K', followers: '250,000', following: '410', posts: '340' },
  { label: '1.2M', followers: '1,200,000', following: '290', posts: '850' },
];

/**
 * The public-numbers form used when a platform does not answer, and when a
 * visitor adjusts the numbers on an existing report. Accepts "14,200", "1.2M", "48K".
 */
export function NumbersForm({
  idPrefix,
  followers,
  following,
  posts,
  likes = '',
  comments = '',
  onFollowers,
  onFollowing,
  onPosts,
  onLikes,
  onComments,
  onSubmit,
  error,
  submitLabel,
  onCancel,
}: {
  idPrefix: string;
  followers: string;
  following: string;
  posts: string;
  likes?: string;
  comments?: string;
  onFollowers: (v: string) => void;
  onFollowing: (v: string) => void;
  onPosts: (v: string) => void;
  onLikes?: (v: string) => void;
  onComments?: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  error: string | null;
  submitLabel: string;
  onCancel?: () => void;
}) {
  return (
    <form className="dh-form" onSubmit={onSubmit} noValidate>
      <div className="dh-fields">
        <div className="dh-field">
          <label className="dh-field__label" htmlFor={`${idPrefix}-followers`}>
            Followers <span className="dh-field__optional">(required)</span>
          </label>
          <input
            id={`${idPrefix}-followers`}
            className="dh-input"
            inputMode="decimal"
            placeholder="14,200 or 1.2M"
            value={followers}
            onChange={(e) => onFollowers(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${idPrefix}-error` : `${idPrefix}-hint`}
            required
          />
        </div>
        <div className="dh-field">
          <label className="dh-field__label" htmlFor={`${idPrefix}-following`}>
            Following <span className="dh-field__optional">(optional)</span>
          </label>
          <input id={`${idPrefix}-following`} className="dh-input" inputMode="decimal" placeholder="350" value={following} onChange={(e) => onFollowing(e.target.value)} />
        </div>
        <div className="dh-field">
          <label className="dh-field__label" htmlFor={`${idPrefix}-posts`}>
            Posts <span className="dh-field__optional">(optional)</span>
          </label>
          <input id={`${idPrefix}-posts`} className="dh-input" inputMode="decimal" placeholder="84" value={posts} onChange={(e) => onPosts(e.target.value)} />
        </div>
      </div>

      {onLikes && onComments ? (
        <div className="dh-fields">
          <div className="dh-field">
            <label className="dh-field__label" htmlFor={`${idPrefix}-likes`}>
              Avg likes / post <span className="dh-field__optional">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-likes`}
              className="dh-input"
              inputMode="decimal"
              placeholder="450"
              value={likes}
              onChange={(e) => onLikes(e.target.value)}
            />
          </div>
          <div className="dh-field">
            <label className="dh-field__label" htmlFor={`${idPrefix}-comments`}>
              Avg comments / post <span className="dh-field__optional">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-comments`}
              className="dh-input"
              inputMode="decimal"
              placeholder="18"
              value={comments}
              onChange={(e) => onComments(e.target.value)}
            />
          </div>
        </div>
      ) : null}

      <p id={`${idPrefix}-hint`} className="dh-help">Type what the profile shows. 1.2M and 48K both work.</p>

      <div className="rp-tiers" role="group" aria-labelledby={`${idPrefix}-tiers`}>
        <span id={`${idPrefix}-tiers`} className="dh-help">Not sure? Start from a typical account with this many followers:</span>
        <div className="dh-chips">
          {TIERS.map((t) => (
            <button
              key={t.label}
              type="button"
              className="dh-chip rp-chip"
              onClick={() => {
                onFollowers(t.followers);
                onFollowing(t.following);
                onPosts(t.posts);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p id={`${idPrefix}-error`} className="dh-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="dh-row">
        <button type="submit" className="dh-btn dh-btn--primary">
          {submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="dh-btn dh-btn--ghost" onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
