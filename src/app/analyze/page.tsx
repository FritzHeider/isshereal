'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATEGORIES, PLATFORMS, SAMPLE_REPORTS } from '@/data/content';
import { getVerifiedCreator } from '@/data/verified-creators';
import { parseCount } from '@/lib/audit-engine';
import { detectPlatformFromInput, normalizePlatform, parseProfileInput } from '@/lib/handle-parser';
import { Glyph, platformGlyph, type GlyphName } from '@/components/Glyph';
import { Avatar, PageHead, Stat } from '@/components/direct/Kit';

const CATEGORY_GLYPH: Record<string, GlyphName> = {
  social: 'social',
  dating: 'dating',
  marketplace: 'marketplace',
  freelance: 'freelance',
};

const QUICK = [
  { label: '@nike', handle: 'nike', plat: 'instagram' },
  { label: '@natgeo', handle: 'natgeo', plat: 'instagram' },
  { label: '@mrbeast', handle: 'mrbeast', plat: 'youtube' },
  { label: '@figma', handle: 'figma', plat: 'instagram' },
  { label: '@cristiano', handle: 'cristiano', plat: 'instagram' },
];

const num = (v: string) => {
  const trimmed = v.trim();
  if (!trimmed) return undefined;
  const parsed = parseCount(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

type Status = { tone: 'info' | 'done' | 'error'; text: string } | null;

export default function AnalyzePage() {
  const router = useRouter();
  // Read ?handle= and ?platform= after mount so the page prerenders as static HTML.
  const [initialParams, setInitialParams] = useState<{ handle: string; platform: string } | null>(null);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const h = sp.get('handle') || '';
    const p = sp.get('platform') || '';
    if (p) {
      const norm = normalizePlatform(p);
      if (norm === 'dating' || norm === 'marketplace' || norm === 'freelance') {
        setCategory(norm);
      } else {
        setCategory('social');
        setPlatform(norm);
      }
    }
    if (h) {
      setHandle(h);
      setInitialParams({ handle: h, platform: p });
    }
  }, []);

  const [category, setCategory] = useState('social');
  const [platform, setPlatform] = useState('instagram');
  const [handle, setHandle] = useState('');
  const [followers, setFollowers] = useState('');
  const [following, setFollowing] = useState('');
  const [posts, setPosts] = useState('');
  const [likes, setLikes] = useState('');
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [handleError, setHandleError] = useState<string | null>(null);

  const effectivePlatform = category === 'social' ? platform : category;

  const loadVerified = (key: string, message: (name: string, n: number) => string, platHint = effectivePlatform) => {
    const v = getVerifiedCreator(key, platHint);
    if (!v) return false;
    setHandle(v.handle);
    setCategory('social');
    setPlatform(v.platform.toLowerCase());
    setFollowers(v.followers.toString());
    setFollowing(v.following.toString());
    setPosts(v.posts.toString());
    setStatus({ tone: 'done', text: message(v.name, v.followers) });
    return true;
  };

  const fetchNumbers = async (raw = handle, platOverride?: string) => {
    const fallbackPlat = normalizePlatform(platOverride || effectivePlatform);
    const parsed = parseProfileInput(raw, fallbackPlat);
    const clean = parsed.handle;
    const targetPlat = parsed.detectedPlatform ?? fallbackPlat;

    if (!clean) {
      setHandleError('Paste a handle or a profile link first.');
      return;
    }
    setFetching(true);
    setStatus({ tone: 'info', text: `Getting public numbers for @${clean} on ${targetPlat}…` });
    if (loadVerified(clean, (name, n) => `Verified public numbers for ${name}: ${n.toLocaleString('en-US')} followers.`, targetPlat)) {
      setFetching(false);
      return;
    }
    try {
      const res = await fetch(`/api/audit?handle=${encodeURIComponent(clean)}&platform=${encodeURIComponent(targetPlat)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.report && data.report.followersCount > 0 && !data.needsInput && !data.report.needsVerification) {
          setFollowers(data.report.followersCount.toString());
          if (data.report.followingCount) setFollowing(data.report.followingCount.toString());
          if (data.report.postsCount) setPosts(data.report.postsCount.toString());
          setStatus({ tone: 'done', text: `Got live numbers for ${data.report.name}: ${data.report.followers}.` });
        } else {
          setStatus({ tone: 'error', text: `The platform didn’t share @${clean}’s numbers. Type in what the profile shows and we’ll check those.` });
        }
      } else {
        setStatus({ tone: 'error', text: 'The platform didn’t answer. Type in the numbers from the profile and we’ll check those.' });
      }
    } catch {
      setStatus({ tone: 'error', text: 'The request didn’t complete. Check your connection, or type the numbers in yourself.' });
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (!initialParams?.handle) return;
    const targetPlat = normalizePlatform(initialParams.platform || 'instagram');
    const parsed = parseProfileInput(initialParams.handle, targetPlat);
    const clean = parsed.handle;
    const plat = parsed.detectedPlatform ?? targetPlat;
    if (!clean) return;
    if (!loadVerified(clean, (name, n) => `Loaded verified public numbers for ${name}: ${n.toLocaleString('en-US')} followers.`, plat)) {
      fetchNumbers(initialParams.handle, plat);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialParams]);

  const loadPreset = (id: string) => {
    if (loadVerified(id, (name, n) => `Loaded verified profile ${name}: ${n.toLocaleString('en-US')} followers.`)) return;
    const rep = SAMPLE_REPORTS.find((r) => r.id === id);
    if (!rep) return;
    setHandle(rep.handle);
    setCategory('social');
    if (rep.id === 'mrbeast') {
      setPlatform('youtube'); setFollowers('342000000'); setFollowing('240'); setPosts('820');
    } else if (rep.id === 'lucamodels') {
      setPlatform('instagram'); setFollowers('480000'); setFollowing('3400'); setPosts('65');
    } else if (rep.id === 'maya') {
      setPlatform('tiktok'); setFollowers('1200000'); setFollowing('410'); setPosts('340');
    }
    setStatus({ tone: 'done', text: `Loaded the example ${rep.handle}. These numbers are fictional.` });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackPlat = normalizePlatform(effectivePlatform);
    const parsed = parseProfileInput(handle, fallbackPlat);
    const clean = parsed.handle;
    const targetPlat = parsed.detectedPlatform ?? fallbackPlat;

    if (!clean) {
      setHandleError('Paste a handle or a profile link first.');
      document.getElementById('an-handle')?.focus();
      return;
    }
    setBusy(true);
    setStatus({ tone: 'info', text: `Checking @${clean}…` });
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: targetPlat,
          handle: clean,
          followers: num(followers),
          following: num(following),
          posts: num(posts),
          likes: num(likes),
          comments: num(comments),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.report && data.report.followersCount > 0 && !data.needsInput && !data.report.needsVerification) {
          try {
            localStorage.setItem(`audit_${data.report.id}`, JSON.stringify(data.report));
            localStorage.setItem('isshereal_last_report', JSON.stringify(data.report));
          } catch {
            /* storage blocked: the report page fetches again */
          }
          router.push(`/report/${encodeURIComponent(data.report.id)}`);
          return;
        }
        router.push(`/report/${encodeURIComponent(`${targetPlat}_${clean}`)}?platform=${encodeURIComponent(targetPlat)}`);
        return;
      }
    } catch {
      /* fall through to the report page, which asks for numbers if needed */
    }
    setBusy(false);
    router.push(`/report/${encodeURIComponent(`${targetPlat}_${clean}`)}?platform=${encodeURIComponent(targetPlat)}`);
  };

  const f = num(followers) || 0;
  const er = f > 0 ? (((num(likes) || 0) + (num(comments) || 0)) / f) * 100 : 0;
  const ready = !!parseProfileInput(handle, normalizePlatform(effectivePlatform)).handle;
  const statusTitle = status
    ? status.tone === 'error'
      ? 'Something went wrong'
      : status.tone === 'done'
        ? 'Numbers loaded'
        : 'Working on it'
    : 'Nothing checked yet';

  return (
    /* One wrapper, like the homepage, so the old per-section heading reveal in motion.css does not apply. */
    <div className="an-page">
      <PageHead
        id="analyze-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Check a profile' }]}
        pill="Free · No sign-up · Nothing locked"
        title="Check a profile"
        lede="Paste a profile. We get the public numbers where the platform shares them. Where it doesn’t, type in what the profile shows. Then we score it."
      />

      <section className="dh-section" aria-label="Profile check form">
        <div className="dh-wrap">
          <form className="dh-two an-form" onSubmit={onSubmit} noValidate>
            <div className="dh-stack">
              <div className="dh-panel" role="group" aria-labelledby="an-type-title">
                <div className="dh-panel__head">
                  <h2 id="an-type-title" className="dh-panel__title">What kind of profile is it?</h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-chips">
                    {CATEGORIES.map((c) => (
                      <button key={c.id} type="button" className="dh-chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                        <Glyph name={CATEGORY_GLYPH[c.id] || 'social'} size={16} />
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <p className="dh-help">{CATEGORIES.find((c) => c.id === category)?.desc}</p>
                  {category === 'social' && (
                    <div className="dh-field">
                      <span className="dh-field__label" id="an-platform-label">Platform</span>
                      <div className="dh-chips" role="group" aria-labelledby="an-platform-label">
                        {PLATFORMS.map((p) => (
                          <button key={p.id} type="button" className="dh-chip" aria-pressed={platform === p.id} onClick={() => setPlatform(p.id)}>
                            <Glyph name={platformGlyph(p.label)} size={16} />
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="dh-panel" role="group" aria-labelledby="an-profile-title">
                <div className="dh-panel__head">
                  <h2 id="an-profile-title" className="dh-panel__title">Which profile?</h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-field">
                    <label className="dh-field__label" htmlFor="an-handle">Handle or profile link</label>
                    <div className="an-handle">
                      <input
                        id="an-handle"
                        className="dh-input"
                        type="text"
                        value={handle}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHandle(val);
                          setHandleError(null);
                          const detected = detectPlatformFromInput(val);
                          if (detected) {
                            if (detected === 'dating' || detected === 'marketplace' || detected === 'freelance') {
                              setCategory(detected);
                            } else {
                              setCategory('social');
                              setPlatform(detected);
                            }
                          }
                        }}
                        placeholder="@handle or profile link"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        maxLength={240}
                        aria-invalid={handleError ? true : undefined}
                        aria-describedby="an-handle-msg"
                      />
                      <button type="button" className="dh-btn dh-btn--ghost" onClick={() => fetchNumbers()} disabled={fetching || !ready}>
                        <Glyph name="refresh" size={16} />
                        {fetching ? 'Getting numbers…' : 'Get numbers'}
                      </button>
                    </div>
                    <p id="an-handle-msg" className="dh-error" hidden={!handleError}>
                      {handleError}
                    </p>
                  </div>
                  <div className="an-quick">
                    <span className="dh-help">Or try a verified example</span>
                    <div className="dh-chips">
                      {QUICK.map((q) => (
                        <button
                          key={q.handle}
                          type="button"
                          className="dh-chip"
                          onClick={() => {
                            setPlatform(q.plat);
                            if (!loadVerified(q.handle, (name, n) => `Loaded verified numbers for ${name}: ${n.toLocaleString('en-US')} followers.`, q.plat)) setHandle(q.label);
                          }}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="dh-panel" role="group" aria-labelledby="an-numbers-title">
                <div className="dh-panel__head">
                  <h2 id="an-numbers-title" className="dh-panel__title">Public numbers</h2>
                  <span className="dh-subtle">Optional if we can get them for you</span>
                </div>
                <div className="dh-panel__body">
                  <div className="an-numbers">
                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="an-followers">Followers</label>
                      <input id="an-followers" className="dh-input" inputMode="numeric" value={followers} onChange={(e) => setFollowers(e.target.value)} placeholder="48,000" />
                    </div>
                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="an-following">Following</label>
                      <input id="an-following" className="dh-input" inputMode="numeric" value={following} onChange={(e) => setFollowing(e.target.value)} placeholder="820" />
                    </div>
                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="an-posts">Posts or videos</label>
                      <input id="an-posts" className="dh-input" inputMode="numeric" value={posts} onChange={(e) => setPosts(e.target.value)} placeholder="140" />
                    </div>
                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="an-likes">Average likes per post</label>
                      <input id="an-likes" className="dh-input" inputMode="numeric" value={likes} onChange={(e) => setLikes(e.target.value)} placeholder="1,200" />
                    </div>
                    <div className="dh-field">
                      <label className="dh-field__label" htmlFor="an-comments">Average comments per post</label>
                      <input id="an-comments" className="dh-input" inputMode="numeric" value={comments} onChange={(e) => setComments(e.target.value)} placeholder="45" />
                    </div>
                    <Stat
                      small
                      label="Engagement rate, updates as you type"
                      value={er.toFixed(2)}
                      unit="%"
                      tone={f > 0 && er > 0 ? 'low' : undefined}
                    />
                  </div>
                </div>
              </div>
            </div>

            <aside className="an-side" aria-label="Status and examples">
              <div className="dh-card">
                <div
                  className="dh-callout an-status"
                  data-tone={status ? (status.tone === 'error' ? 'high' : status.tone === 'done' ? 'low' : 'info') : undefined}
                  role="status"
                >
                  {status?.tone === 'info' ? <span className="dh-spinner" aria-hidden="true" /> : null}
                  <div>
                    <p className="an-status__title">{statusTitle}</p>
                    <p>
                      {status
                        ? status.text
                        : 'Paste a handle or link to start. We never ask for a login, and we only read public numbers.'}
                    </p>
                  </div>
                </div>
                <button type="submit" className="dh-btn dh-btn--primary dh-btn--lg dh-btn--block" disabled={busy}>
                  {busy ? 'Checking…' : 'Check profile'}
                </button>
                <p className="an-fine">A score is evidence about an audience, not a verdict on a person.</p>
              </div>

              <div className="dh-card">
                <h2 className="dh-panel__title">Or load an example</h2>
                <ul className="an-examples" role="list">
                  {SAMPLE_REPORTS.slice(0, 3).map((r) => (
                    <li key={r.id}>
                      <button type="button" className="dh-example" onClick={() => loadPreset(r.id)}>
                        <Avatar src={r.avatarImage} name={r.handle} />
                        <span className="dh-example__text">
                          <span className="dh-example__handle">{r.handle}</span>
                          <span className="dh-example__meta">
                            {r.platform} · {r.followers}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </form>
        </div>
      </section>

      <section className="dh-section dh-section--tint" aria-labelledby="an-steps-title">
        <div className="dh-wrap">
          <h2 id="an-steps-title" className="dh-h2">What happens when you check</h2>
          <p className="dh-sub">
            We read what the profile shows anyone and compare it with what is normal for an account that size. No login,
            and nothing is stored about you.
          </p>
          <ol className="dh-steps" role="list">
            <li><b>1</b> Paste a handle or link</li>
            <li><b>2</b> We get the public numbers</li>
            <li><b>3</b> You add anything missing</li>
            <li><b>4</b> You get the score and reasons</li>
          </ol>
        </div>
      </section>
    </div>
  );
}
