import type { Metadata } from 'next';
import Link from 'next/link';
import { VERIFIED_CREATORS } from '@/data/verified-creators';
import { verdictLabel, formatNumber } from '@/lib/utils';
import { Glyph, platformGlyph } from '@/components/Glyph';
import { PageHead, Section, Avatar, Badge, Stat, CtaBand, scoreTone } from '@/components/direct/Kit';
import { CreatorRegister, type RegisterEntry } from '@/components/library/CreatorRegister';

const DESCRIPTION =
  'Example reports: every public profile isshereal keeps on file, ranked by how much of its audience is real. Top three first, then the full list.';

export const metadata: Metadata = {
  title: 'Example reports',
  description: DESCRIPTION,
  alternates: { canonical: '/top-creators' },
  openGraph: {
    title: 'Example reports · isshereal.com',
    description: DESCRIPTION,
    url: 'https://isshereal.com/top-creators',
    type: 'website',
    images: [{ url: '/api/og', width: 1200, height: 630, alt: 'The highest-scoring profiles on file.' }],
  },
};

function reportHref(key: string, platform: string) {
  return `/report/${platform.toLowerCase()}_${key}`;
}

/**
 * Only photos stored on this site are shown. Remote avatar links are signed by
 * the platforms and expire, so those profiles show their initials instead.
 */
function localAvatar(url: string): string | null {
  return url.startsWith('/') ? url : null;
}

export default function TopCreatorsPage() {
  const entries: RegisterEntry[] = Object.entries(VERIFIED_CREATORS)
    .map(([key, c]) => ({ key, c }))
    .sort((a, b) => b.c.score - a.c.score || b.c.realPct - a.c.realPct || a.key.localeCompare(b.key))
    .map(({ key, c }, i) => ({
      key,
      rank: i + 1,
      handle: c.handle.startsWith('@') ? c.handle : `@${c.handle}`,
      name: c.name,
      platform: c.platform,
      followers: c.followers,
      score: c.score,
      realPct: c.realPct,
      fakePct: c.fakePct,
      href: reportHref(key, c.platform),
      avatar: localAvatar(c.avatarUrl),
    }));

  const topThree = entries.slice(0, 3);
  const total = entries.length;
  const platforms = Array.from(new Set(entries.map((e) => e.platform)));
  const lowest = entries.length ? entries[entries.length - 1] : null;

  return (
    <article>
      <PageHead
        id="exhibit-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Example reports' }]}
        pill={`${total} example reports · ${platforms.length} platforms`}
        title="Profiles with the most real followers"
        lede="Every public profile we keep on file, ranked by how much of its audience is real. A high score is evidence about an audience, not an endorsement of the person."
      />

      {topThree.length ? (
        <Section labelledBy="top-three-title">
          <h2 id="top-three-title" className="dh-h2">
            The top three
          </h2>
          <p className="dh-sub">The three highest scores on file. Open a card to read the full report.</p>
          <ol className="dh-grid dh-grid--3 lib-grid-list lib-top" role="list">
            {topThree.map((p, i) => (
              <li key={p.key}>
                <Link href={p.href} className="dh-card dh-card--link lib-top__card">
                  <div className="lib-top__head">
                    <Avatar src={p.avatar} name={p.name} size="lg" priority={i === 0} />
                    <div className="lib-top__who">
                      <h3>{p.name}</h3>
                      <span className="lib-top__handle">{p.handle}</span>
                      <span className="lib-top__meta">
                        <Glyph name={platformGlyph(p.platform)} size={16} />
                        {p.platform} · {formatNumber(p.followers)} followers
                      </span>
                    </div>
                  </div>
                  <div className="lib-top__stats">
                    <Stat small label="Real" value={`${p.realPct}%`} tone="low" />
                    <Stat small label="Fake" value={`${p.fakePct}%`} tone="high" />
                    <Stat small label="Score" value={p.score} />
                  </div>
                  <div className="lib-top__foot">
                    <Badge tone={scoreTone(p.score)}>{verdictLabel(p.score)}</Badge>
                    <span className="dh-link">Rank {p.rank} · Open report →</span>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      <Section tint labelledBy="register-title">
        <h2 id="register-title" className="dh-h2">
          Every profile on file
        </h2>
        <p className="dh-sub">
          Sorted by score to start. Select a column heading to sort by it. Real is the share of the audience that
          looks genuine. Fake is the share that looks fake.
        </p>
        <CreatorRegister entries={entries} />
      </Section>

      <Section narrow labelledBy="method-title">
        <h2 id="method-title" className="dh-h2">
          How this list is made
        </h2>
        <div className="dh-prose lib-prose lib-gap">
          <p>
            These are public accounts we keep on file so their reports load without asking the platform again. Their
            counts were recorded when each account was added and are not refreshed live, so a number here can lag the
            profile by weeks.
          </p>
          <p>
            Rank follows score, and ties go to the larger real share. Being on this list is not a reward and nobody can
            pay to rank higher.
            {lowest ? (
              <>
                {' '}
                The lowest-scoring profile on file, <Link href={lowest.href}>{lowest.handle}</Link>, still scored{' '}
                <span className="dh-num">{lowest.score}</span>.
              </>
            ) : null}
          </p>
        </div>
        <p className="lib-actions">
          <Link href="/about#what-a-score-shows" className="dh-btn dh-btn--ghost">
            What a score can show
          </Link>
        </p>
      </Section>

      <CtaBand title="Check a profile that isn’t on this list." href="/analyze" label="Check a profile" />
    </article>
  );
}
