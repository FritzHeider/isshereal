import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHead, Section, CtaBand } from '@/components/direct/Kit';

const DESCRIPTION =
  'Short guides on spotting fake followers, reading engagement rates, and recognising romance-scam profiles.';

export const metadata: Metadata = {
  title: 'Resources',
  description: DESCRIPTION,
  alternates: { canonical: '/resources' },
  openGraph: {
    title: 'Resources · isshereal.com',
    description: DESCRIPTION,
    url: 'https://isshereal.com/resources',
    type: 'website',
    images: [{ url: '/api/og', width: 1200, height: 630, alt: 'isshereal.com guides on fake followers, engagement rates and romance scams.' }],
  },
};

interface Guide {
  id: string;
  title: string;
  topic: string;
  summary: string;
  body: string[];
  tool: { href: string; label: string };
}

const GUIDES: Guide[] = [
  {
    id: 'spot-fake-followers',
    title: 'How to spot fake followers in 2026',
    topic: 'Detection',
    summary: 'What bot accounts and inflated followings look like on the major platforms, and what to check first.',
    body: [
      'Fake accounts change as the platforms do, so a missing profile picture is no longer enough to go on. Look for comments that could sit under any post, follower-to-following ratios that lean heavily towards following, and sudden jumps in follower count with no viral post to explain them.',
      'AI-generated avatars are common now. They often give themselves away in the lighting and the background: a shadow falling the wrong way, an ear that doesn’t match, text in the scenery that isn’t quite text.',
      'An audience that is real responds to what is posted. When the comments, the timing and the numbers all point the same way, the audience is probably genuine. When they disagree, look closer.',
    ],
    tool: { href: '/analyze', label: 'Check a profile' },
  },
  {
    id: 'good-engagement-rate',
    title: 'What is a good engagement rate?',
    topic: 'Metrics',
    summary: 'Which numbers matter, and how a healthy rate changes with the platform and the size of the audience.',
    body: [
      'Engagement rate is the number most worth checking after the follower count, because it is harder to fake in a believable way. What counts as good depends on the platform and the niche.',
      'As a rough guide, larger accounts usually land between 1% and 5%. Smaller creators often see 5% to 10% or more, because a small audience tends to know the person. Short video, such as Reels and TikToks, usually draws higher rates than still images.',
      'Don’t stop at likes. Comments, saves and shares take more effort, so they say more about whether people actually care. A huge like count with almost no comments deserves a second look.',
    ],
    tool: { href: '/tools/engagement-rate', label: 'Check an engagement rate' },
  },
  {
    id: 'romance-scam-red-flags',
    title: 'Romance scam red flags: a complete guide',
    topic: 'Safety',
    summary: 'The common signs of a romance scam and a fake dating profile, and how to protect yourself.',
    body: [
      'Romance scams often start with an unexpected message from someone who seems a little too perfect. Watch for declarations of love that arrive very fast, pressure to move the conversation off the original app, and, sooner or later, a request for money: an emergency, a travel cost, an investment that can’t wait.',
      'Reverse image search their photos. Be careful with anyone who always has a reason not to video call.',
      'Never send money to someone you haven’t met in person, however long you have been talking and however good the reason sounds.',
    ],
    tool: { href: '/use-cases/dating-safety', label: 'Check a dating profile' },
  },
];

function readingTime(body: string[]) {
  const words = body.join(' ').split(/\s+/).filter(Boolean).length;
  return { words, minutes: Math.max(1, Math.round(words / 220)) };
}

export default function ResourcesPage() {
  return (
    <article>
      <PageHead
        id="shelf-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Resources' }]}
        pill={`${GUIDES.length} short guides`}
        title="Resources"
        lede="Short guides on fake followers, engagement rates and romance scams. Open one to read it here. Each ends with the tool that does the check for you."
      />

      <Section narrow labelledBy="shelf-run-title">
        <h2 id="shelf-run-title" className="dh-h2">
          Guides
        </h2>
        <ol className="dh-faq lib-guides" role="list">
          {GUIDES.map((g) => {
            const t = readingTime(g.body);
            return (
              <li key={g.id} id={g.id}>
                <details className="dh-faq__item lib-guide">
                  <summary>
                    <span className="lib-guide__label">
                      <h3>{g.title}</h3>
                      <span className="lib-guide__summary">{g.summary}</span>
                      <span className="lib-guide__tags">
                        <span className="dh-tag">{g.topic}</span>
                        <span className="dh-tag">
                          {t.minutes} min read · {t.words} words
                        </span>
                      </span>
                    </span>
                  </summary>
                  <div className="lib-guide__body">
                    {g.body.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                    <Link href={g.tool.href} className="dh-btn dh-btn--ghost">
                      {g.tool.label} →
                    </Link>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section tint narrow labelledBy="shelf-more-title">
        <div className="dh-card dh-card--pad-lg lib-suggest">
          <h2 id="shelf-more-title" className="dh-h2">
            Suggest a guide
          </h2>
          <p>
            We add a guide when a question comes up often enough to deserve a proper answer. If there is a check you
            keep doing by hand, tell us and it may end up here.
          </p>
          <Link href="/contact" className="dh-btn dh-btn--primary">
            Suggest a guide
          </Link>
        </div>
      </Section>

      <CtaBand title="Check a profile now. Every result, free." href="/analyze" label="Check a profile" />
    </article>
  );
}
