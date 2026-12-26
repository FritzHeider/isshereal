import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHead, Section, Avatar, Badge, CtaBand } from '@/components/direct/Kit';

const DESCRIPTION =
  'Why isshereal exists, how a score is worked out from public numbers, and an exact account of what a score can and cannot show.';

export const metadata: Metadata = {
  title: 'About isshereal: a free fake follower checker',
  description: DESCRIPTION,
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About isshereal: a free fake follower checker · isshereal.com',
    description: DESCRIPTION,
    url: 'https://isshereal.com/about',
    type: 'article',
    images: [{ url: '/api/og', width: 1200, height: 630, alt: 'isshereal.com fake follower check.' }],
  },
};

const TIERS: [string, string][] = [
  ['Over 10,000,000', '1.0%'],
  ['1,000,001 to 10,000,000', '1.4%'],
  ['100,001 to 1,000,000', '2.0%'],
  ['10,001 to 100,000', '3.2%'],
  ['10,000 or fewer', '2.5%'],
];

const SOURCES = [
  {
    title: 'Profiles on file',
    tag: 'Saved report',
    text: 'A list of public accounts whose counts we recorded when we added them. Their notes were written at the same time. These reports load instantly and are not recalculated live, so they can lag the real profile.',
  },
  {
    title: 'A live read',
    tag: 'Computed report',
    text: 'For Instagram, YouTube and TikTok we try to read the public profile as it is now. Platforms often refuse automated reads. When that happens we say so and ask you for the numbers. We never fill the gap with a guess.',
  },
  {
    title: 'Numbers you give us',
    tag: 'Computed report',
    text: 'You can type in the counts you see on the profile, including likes and comments on recent posts. The score is then computed from exactly those figures.',
  },
];

const CAN_SHOW = [
  'Whether an account follows far more people than follow it back, a common sign of follow-for-follow scripts.',
  'A large audience on an account with almost no posts, which is how bought or recycled accounts often look.',
  'Engagement far below, or suspiciously far above, what genuine accounts of the same size usually get, when likes are known.',
  'A steady posting history, which genuine creators tend to have.',
];

const CANNOT_SHOW = [
  'Whether the person behind the account is who they say they are. A real person can have a bought audience, and a fake persona can have a clean one.',
  'Which particular followers are fake. The fake share is derived from the score; it is not a head count.',
  'Intent. Fake followers can be bots, bought followers, or accounts that simply went quiet.',
  'Anything private: messages, close-friends stories, payment history, or what happens off the platform.',
];

/** The fictional sample profile also used on the homepage and in /report/lucamodels. */
const EXAMPLE = {
  handle: '@lucamodels',
  platform: 'Instagram',
  followers: '480K followers',
  avatar: '/images/avatars/luca.jpg',
  score: 31,
  realPct: 33,
  fakePct: 67,
  verdict: 'Mostly fake',
};

export default function AboutPage() {
  return (
    <article>
      <PageHead
        id="about-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'About' }]}
        pill="About isshereal"
        title="A free, honest fake follower checker"
        lede="Follower counts are cheap to buy and easy to believe. We take a public profile, check its numbers, and show you how much of the audience is real."
      />

      {/* Why it exists, with one example card */}
      <Section labelledBy="about-why">
        <div className="dh-two">
          <div className="dh-prose lib-prose">
            <h2 id="about-why" className="dh-h2">
              Why it exists
            </h2>
            <p>
              People decide whom to trust by looking at a number. A seller with forty thousand followers seems safer
              than one with forty. A freelancer with a big audience seems established. A match with a busy profile
              seems like a real person. The number does a lot of work, and it can be bought for a few dollars per
              thousand.
            </p>
            <p>
              isshereal reads the parts of a profile anyone can see: followers, accounts followed, posts, and, when
              you have them, likes and comments. It compares those numbers with what genuine accounts of the same size
              usually look like. Where they agree, the score goes up. Where they don’t, it goes down.
            </p>
            <p>
              We never ask you to log in, connect an account or type a password, and we never touch private messages.
              Every check works from what a stranger’s browser could already see.
            </p>
          </div>

          <aside className="dh-report lib-example" aria-labelledby="about-example-title">
            <header className="dh-report__head">
              <div className="dh-report__who">
                <Avatar src={EXAMPLE.avatar} name={EXAMPLE.handle} />
                <div>
                  <h3 id="about-example-title" className="dh-report__handle">
                    {EXAMPLE.handle}
                  </h3>
                  <p className="dh-report__meta">
                    {EXAMPLE.platform} · {EXAMPLE.followers} · fictional example
                  </p>
                </div>
              </div>
              <Badge tone="high">{EXAMPLE.verdict}</Badge>
            </header>
            <dl className="dh-metrics">
              <div className="dh-metric">
                <dt>Real</dt>
                <dd className="dh-metric__value" data-tone="low">
                  {EXAMPLE.realPct}%
                </dd>
              </div>
              <div className="dh-metric">
                <dt>Fake</dt>
                <dd className="dh-metric__value" data-tone="high">
                  {EXAMPLE.fakePct}%
                </dd>
              </div>
              <div className="dh-metric">
                <dt>Score</dt>
                <dd className="dh-metric__value">
                  {EXAMPLE.score}
                  <span className="dh-metric__unit">/100</span>
                </dd>
              </div>
            </dl>
            <div
              className="dh-split"
              role="img"
              aria-label={`${EXAMPLE.realPct}% real followers, ${EXAMPLE.fakePct}% fake followers`}
            >
              <span className="dh-split__real" style={{ width: `${EXAMPLE.realPct}%` }} />
              <span className="dh-split__fake" style={{ width: `${EXAMPLE.fakePct}%` }} />
            </div>
            <p className="lib-example__note">
              A fictional example profile from our sample reports. The person in a picture like this may be real even
              when most of the audience is not.{' '}
              <Link href="/report/lucamodels" className="dh-link">
                Open the example report →
              </Link>
            </p>
          </aside>
        </div>
      </Section>

      {/* The key line */}
      <Section tint>
        <p className="lib-statement">
          A score is evidence about an audience, <span className="dh-accent">not a verdict on a person.</span>
        </p>
      </Section>

      {/* Where the numbers come from */}
      <Section labelledBy="about-how">
        <h2 id="about-how" className="dh-h2">
          Where the numbers come from
        </h2>
        <p className="dh-sub">A report starts from one of three places, and the report says which.</p>
        <ol className="dh-grid dh-grid--3 lib-grid-list" role="list">
          {SOURCES.map((s) => (
            <li key={s.title} className="dh-card">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              <span className="dh-tag lib-source__tag">{s.tag}</span>
            </li>
          ))}
        </ol>
      </Section>

      {/* What a score can and cannot show */}
      <Section tint id="what-a-score-shows" labelledBy="about-limits-title">
        <h2 id="about-limits-title" className="dh-h2">
          What a score can show, and what it can’t
        </h2>
        <p className="dh-sub">
          The score is a heuristic over public numbers. It is not a model trained on labelled fakes, and it does not
          inspect individual followers. The whole method is set out below.
        </p>
        <div className="dh-grid dh-grid--2">
          <div className="dh-card lib-list-card">
            <h3>It can show</h3>
            <ul role="list" className="dh-flags">
              {CAN_SHOW.map((t) => (
                <li key={t} data-tone="low">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="dh-card lib-list-card">
            <h3>It can’t show</h3>
            <ul role="list" className="dh-flags">
              {CANNOT_SHOW.map((t) => (
                <li key={t} data-tone="high">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* The method */}
      <Section labelledBy="about-method-title">
        <h2 id="about-method-title" className="dh-h2">
          The method, step by step
        </h2>
        <p className="dh-sub">
          This is how computed reports are scored: the ones that start from a live read or from numbers you give us.
        </p>
        <ol className="dh-numbered lib-method lib-gap">
          <li>
            <p>
              Every profile starts at <strong className="dh-num">72</strong>.
            </p>
          </li>
          <li>
            <p>
              <strong>Follower to following ratio.</strong> More than 50,000 followers while following more than
              5,000: <strong className="dh-bad dh-num">−24</strong>. Otherwise, followers under a fifth of following,
              with more than 500 followed: <strong className="dh-bad dh-num">−30</strong>. Otherwise, more than ten
              followers per account followed, with under 1,000 followed:{' '}
              <strong className="dh-good dh-num">+12</strong>.
            </p>
          </li>
          <li>
            <p>
              <strong>Post volume.</strong> Fewer than six posts with more than 20,000 followers:{' '}
              <strong className="dh-bad dh-num">−28</strong>. More than 60 posts:{' '}
              <strong className="dh-good dh-num">+8</strong>.
            </p>
          </li>
          <li>
            <p>
              <strong>Engagement against the baseline for that audience size</strong>, only when likes are known.
              Below a quarter of the baseline: <strong className="dh-bad dh-num">−25</strong>. Above three and a half
              times it: <strong className="dh-bad dh-num">−15</strong>. In between:{' '}
              <strong className="dh-good dh-num">+10</strong>.
            </p>
            <div className="dh-tablewrap">
              <table className="dh-table">
                <caption>Expected engagement by audience size</caption>
                <thead>
                  <tr>
                    <th scope="col">Followers</th>
                    <th scope="col" className="is-num">
                      Baseline
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {TIERS.map(([tier, rate]) => (
                    <tr key={tier}>
                      <td>{tier}</td>
                      <td className="is-num">{rate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </li>
          <li>
            <p>
              The score is held between <span className="dh-num">12</span> and <span className="dh-num">98</span>.
              Nothing is ever scored 0 or 100, because public numbers can’t prove either.
            </p>
          </li>
          <li>
            <p>
              <strong>Fake</strong> = 100 − score + 5, held between 4% and 88%. <strong>Real</strong> = 100 − fake.
            </p>
          </li>
        </ol>
        <p className="dh-callout lib-method lib-method__foot">
          Profiles on file carry the score and percentages recorded when they were added.
        </p>
      </Section>

      {/* The rules */}
      <Section tint labelledBy="about-rules-title">
        <h2 id="about-rules-title" className="dh-h2">
          Our rules
        </h2>
        <p className="dh-sub">Nobody can pay for a better score.</p>
        <div className="dh-grid dh-grid--4">
          <div className="dh-card">
            <h3>No passwords, ever</h3>
            <p>
              We never ask you to connect an account, grant access, or enter credentials. Every check uses public
              information only.
            </p>
          </div>
          <div className="dh-card">
            <h3>No paid scores</h3>
            <p>
              Creators and agencies can’t pay to raise a score or hide a report. The same arithmetic runs for
              everyone.
            </p>
          </div>
          <div className="dh-card">
            <h3>Free to use</h3>
            <p>Checking whether an audience is real shouldn’t need an enterprise contract. Every check is free.</p>
          </div>
          <div className="dh-card">
            <h3>Your history stays with you</h3>
            <p>
              The list of profiles you have checked is kept in your own browser, not on our servers. You can empty it
              from the{' '}
              <Link href="/history" className="dh-link">
                History
              </Link>{' '}
              page at any time.
            </p>
          </div>
        </div>
      </Section>

      <CtaBand
        title="See what is real. Paste a handle or a profile link from any platform."
        href="/analyze"
        label="Check a profile"
      />
    </article>
  );
}
