'use client';

import React, { useState } from 'react';
import { Glyph } from '@/components/Glyph';
import { Badge, Stat, type Tone } from '@/components/direct/Kit';
import { ToolOpening } from '@/components/tools/ToolOpening';
import {
  INSTAGRAM_TAG_LIMIT,
  readSleeve,
  type SleeveReading,
  type TagClass,
  type TagReading,
} from '@/components/tools/hashtag-reader';

const CLASS_WORD: Record<TagClass, string> = {
  ghost: 'Bait',
  broken: 'Won’t link',
  saturated: 'Too broad',
  specific: 'Specific',
};

const CLASS_TONE: Record<TagClass, Tone> = {
  ghost: 'high',
  broken: 'mid',
  saturated: 'mid',
  specific: 'low',
};

export default function HashtagPage() {
  const [tags, setTags] = useState('#fitness #lifestyle #followforfollow #explorepage #instadaily');
  const [reading, setReading] = useState<SleeveReading | null>(null);
  const [error, setError] = useState('');

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    const r = readSleeve(tags);
    if (r.total === 0) {
      setReading(null);
      setError('No hashtags found. Separate them with spaces or commas. The # is optional.');
      document.getElementById('sleeve-tags')?.focus();
      return;
    }
    setError('');
    setReading(r);
  };

  const over = reading ? reading.total - INSTAGRAM_TAG_LIMIT : 0;

  return (
    /* One wrapper, like the homepage, so the old per-section heading reveal in motion.css does not apply. */
    <div className="tl-page">
      <ToolOpening
        id="hashtags-title"
        tool="Hashtag checker"
        title="Hashtag checker"
        lede="Paste the hashtags from a caption. Each one is checked on its own: tags that trade follows for follows are flagged as bait, and tags that are too broad or will not link are marked."
      />

      <section className="dh-section" aria-labelledby="hashtags-form-title">
        <div className="dh-wrap">
          <div className="dh-two dh-two--even">
            <form className="dh-panel tl-form" onSubmit={handleAnalyze} noValidate>
              <div className="dh-panel__head">
                <h2 id="hashtags-form-title" className="dh-panel__title">
                  Your hashtags
                </h2>
              </div>
              <div className="dh-panel__body">
                <div className="dh-field">
                  <label className="dh-field__label" htmlFor="sleeve-tags">
                    Hashtags, separated by spaces or commas
                  </label>
                  <textarea
                    id="sleeve-tags"
                    className="dh-textarea"
                    rows={5}
                    value={tags}
                    onChange={(e) => {
                      setTags(e.target.value);
                      if (error) setError('');
                    }}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    required
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={error ? 'sleeve-tags-error' : 'sleeve-tags-hint'}
                  />
                  {error ? (
                    <p id="sleeve-tags-error" className="dh-error tl-error">
                      <Glyph name="warning" size={16} />
                      {error}
                    </p>
                  ) : (
                    <p id="sleeve-tags-hint" className="dh-help">
                      Paste a caption’s hashtags as they are. Repeats are counted once.
                    </p>
                  )}
                </div>
                <div className="tl-actions">
                  <button type="submit" className="dh-btn dh-btn--primary dh-btn--lg">
                    Check hashtags
                  </button>
                </div>
              </div>
            </form>

            <div className="dh-panel">
              <div className="dh-panel__head">
                <h2 className="dh-panel__title">Summary</h2>
              </div>
              <div className="dh-panel__body" aria-live="polite">
                {reading ? (
                  <>
                    <div className="dh-stats tl-stats">
                      <Stat small label="Hashtags" value={reading.total} />
                      <Stat small label="Specific" value={reading.counts.specific} tone="low" />
                      <Stat small label="Bait" value={reading.counts.ghost} tone={reading.counts.ghost > 0 ? 'high' : undefined} />
                      <Stat
                        small
                        label="Weak"
                        value={reading.counts.saturated + reading.counts.broken}
                        note="Too broad or won’t link"
                      />
                    </div>
                    {over > 0 ? (
                      <p className="dh-callout" data-tone="mid">
                        {reading.total} hashtags. Instagram stops at {INSTAGRAM_TAG_LIMIT} per post, so the caption won’t
                        post until {over} {over === 1 ? 'is' : 'are'} removed.
                      </p>
                    ) : null}
                    {reading.duplicates.length > 0 ? (
                      <p className="tl-dupes">
                        <strong>Repeats counted once:</strong> {reading.duplicates.join(' ')}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <div className="dh-empty">
                    <p className="dh-empty__title">Nothing checked yet</p>
                    <p>
                      Counts appear here once you check: how many hashtags are specific, how many are bait, and how many
                      are too broad to help.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="dh-section dh-section--tint" aria-labelledby="hashtags-results-title">
        <div className="dh-wrap">
          <h2 id="hashtags-results-title" className="dh-h2">
            {reading ? `Results for ${reading.total} hashtag${reading.total === 1 ? '' : 's'}` : 'Results'}
          </h2>
          <div className="tl-gap">
            {reading ? (
              <ol className="tl-tags" role="list">
                {reading.tags.map((t) => (
                  <TagCard key={t.tag} t={t} />
                ))}
              </ol>
            ) : (
              <div className="dh-empty">
                <p className="dh-empty__title">No hashtags yet</p>
                <p>Check your hashtags above. Each one gets a card here, in the order it appears in the caption.</p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="dh-section" aria-labelledby="hashtags-notes-title">
        <div className="dh-wrap">
          <h2 id="hashtags-notes-title" className="dh-h2">
            What each label means
          </h2>
          <div className="dh-grid dh-grid--4">
            <div className="dh-card">
              <h3>
                <Badge small tone="high">Bait</Badge>
              </h3>
              <p>
                The hashtag matches a known engagement-bait tag or the trade pattern behind them, like #like4like. These
                attract accounts that follow back and never look again.
              </p>
            </div>
            <div className="dh-card">
              <h3>
                <Badge small tone="mid">Won’t link</Badge>
              </h3>
              <p>A hashtag stops at the first hyphen, apostrophe or other punctuation. #self-care links as #self.</p>
            </div>
            <div className="dh-card">
              <h3>
                <Badge small tone="mid">Too broad</Badge>
              </h3>
              <p>
                The hashtag is on a fixed list of the broadest tags in use, where a new post is buried within minutes.
              </p>
            </div>
            <div className="dh-card">
              <h3>
                <Badge small tone="low">Specific</Badge>
              </h3>
              <p>None of the above. Specific hashtags are the ones people actually search.</p>
            </div>
          </div>
          <p className="dh-callout tl-gap">
            The checker reads the text of each hashtag and nothing else. It does not ask any platform, so it cannot see
            how far a hashtag reaches today or whether one has been restricted. That is why reach shows as “not
            measured”.
          </p>
        </div>
      </section>
    </div>
  );
}

function TagCard({ t }: { t: TagReading }) {
  return (
    <li className="tl-tagcard">
      <div className="tl-tagcard__head">
        <p className="tl-tagcard__name">
          <span className="sr-only">Hashtag {t.n}: </span>#
          {t.cls === 'broken' && t.links ? (
            <>
              <span>{t.links}</span>
              <span className="tl-tagcard__dead">{t.tag.slice(t.links.length)}</span>
            </>
          ) : (
            t.tag
          )}
        </p>
        <Badge small tone={CLASS_TONE[t.cls]}>
          {CLASS_WORD[t.cls]}
        </Badge>
      </div>
      <p className="tl-tagcard__note">
        {t.note}
        {t.spamSignals.length ? <span> Signals: {t.spamSignals.join('; ')}.</span> : null}
      </p>
      <dl className="tl-facts">
        <div>
          <dt>Spam signals</dt>
          <dd>{t.spamSignals.length ? t.spamSignals.length : 'None'}</dd>
        </div>
        <div>
          <dt>Broad-tag list</dt>
          <dd>{t.saturated ? 'On the list' : 'Not listed'}</dd>
        </div>
        <div>
          <dt>Length</dt>
          <dd>{t.length} characters</dd>
        </div>
        <div>
          <dt>Reach</dt>
          <dd>Not measured</dd>
        </div>
      </dl>
    </li>
  );
}
