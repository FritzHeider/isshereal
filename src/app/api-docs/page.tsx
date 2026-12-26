import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHead } from '@/components/direct/Kit';

const DESCRIPTION =
  'The isshereal.com audit API. One endpoint, GET and POST, JSON responses, no keys, 60 requests a minute per IP address.';

export const metadata: Metadata = {
  title: 'API docs',
  description: DESCRIPTION,
  alternates: { canonical: '/api-docs' },
  openGraph: {
    title: 'API docs · isshereal.com',
    description: DESCRIPTION,
    url: 'https://isshereal.com/api-docs',
    type: 'article',
    images: [{ url: '/api/og', width: 1200, height: 630, alt: 'isshereal.com audit API documentation.' }],
  },
};

/* The examples are real outputs of the scoring engine, captured for this
   page. Only the timestamps are fixed. */

const GET_RESPONSE = {
  success: true,
  report: {
    id: 'instagram_nasa',
    name: 'NASA',
    handle: '@nasa',
    platform: 'Instagram',
    score: 96,
    followers: '97M followers',
    followersCount: 97000000,
    followingCount: 72,
    postsCount: 4500,
    verdict: 'Exceptional Authenticity',
    fakePct: 4,
    realPct: 96,
    avatarImage: 'https://ui-avatars.com/api/?name=NASA&background=0B3D91&color=ffffff&size=200&bold=true',
    engagementRate: '1.45%',
    suspiciousSpike: 'Decade-long sustained organic growth anchored in major mission broadcasts',
    riskSignals: ['No bot spikes or commercial follower manipulation signatures detected'],
    verifiedSignals: [
      'Official scientific institution verified by Meta public agency registry',
      'Over 4,500 historical educational media releases',
      'High genuine comment linguistic variance spanning global educational demographics',
    ],
    isLive: true,
    timestamp: '2026-10-30T09:02:29.924Z',
  },
};

const POST_BODY = {
  handle: '@example.shop',
  platform: 'instagram',
  followers: 48210,
  following: 6900,
  posts: 37,
  name: 'Example Shop',
};

const POST_RESPONSE = {
  success: true,
  report: {
    id: 'instagram_example.shop',
    name: 'Example Shop',
    handle: '@example.shop',
    platform: 'Instagram',
    score: 48,
    followers: '48.2K followers',
    followersCount: 48210,
    followingCount: 6900,
    postsCount: 37,
    verdict: 'Mostly fake',
    fakePct: 57,
    realPct: 43,
    avatarImage: '',
    engagementRate: 'Not shared',
    suspiciousSpike: 'First check on file. Follower history builds from here.',
    riskSignals: ['High following count relative to audience size indicates automated follow-unfollow loops'],
    verifiedSignals: ['Public profile with readable follower, following and post counts'],
    isLive: true,
    timestamp: '2026-12-07T09:02:29.954Z',
  },
};

const NEEDS_INPUT_RESPONSE = {
  success: true,
  report: {
    id: 'instagram_someone.new',
    handle: '@someone.new',
    score: 0,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    fakePct: 0,
    realPct: 0,
    verdict: 'Verification required',
    isLive: false,
    needsVerification: true,
  },
  needsInput: true,
  handle: '@someone.new',
  platform: 'instagram',
};

const CONTENTS = [
  { id: 'quick-start', title: 'Quick start' },
  { id: 'before-you-call', title: 'Before you call' },
  { id: 'get-audit', title: 'GET /api/audit' },
  { id: 'post-audit', title: 'POST /api/audit' },
  { id: 'needs-input', title: 'When no numbers come back' },
  { id: 'report-object', title: 'The report object' },
  { id: 'errors', title: 'Errors and rate limits' },
  { id: 'higher-limits', title: 'Keys and higher limits' },
];

const GET_CURL = `curl "https://isshereal.com/api/audit?handle=nasa&platform=instagram"
# A saved profile: answers without a live read

# With a free API key (optional):
curl -H "Authorization: Bearer ih_live_YOUR_KEY" \\
  "https://isshereal.com/api/audit?handle=nasa&platform=instagram"`;

const POST_CURL = `curl -X POST "https://isshereal.com/api/audit" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(POST_BODY)}'`;

const HEADERS_200 = `Content-Type: application/json
Cache-Control: public, s-maxage=86400,
  stale-while-revalidate=43200`;

const RESPONSE_429 = `Retry-After: 60

{
  "error": "Too many requests. Please try again later."
}`;

/** A labelled code block that scrolls inside its own box and can be reached by keyboard. */
function Code({ label, children }: { label: string; children: string }) {
  return (
    <figure>
      <figcaption className="docs-code-label">{label}</figcaption>
      <pre className="dh-code docs-code" tabIndex={0} role="region" aria-label={label}>
        <code>{children}</code>
      </pre>
    </figure>
  );
}

/** A table that scrolls sideways inside its own box on narrow screens. */
function TableWrap({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="dh-tablewrap docs-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="dh-table docs-table">{children}</table>
    </div>
  );
}

const REPORT_FIELDS: [string, string, string][] = [
  ['id', 'string', 'Platform and handle joined, for example instagram_nasa. Use it to build a report link: /report/{id}.'],
  ['name', 'string', 'Display name as read from the profile or as you sent it.'],
  ['handle', 'string', 'Handle with a leading @.'],
  ['platform', 'string', 'Instagram, YouTube, TikTok, X, Bluesky, Reddit, Social, Dating, Marketplace or Freelance.'],
  ['score', 'number', 'Authenticity score out of 100; computed reports fall between 12 and 98 (0 when unreached).'],
  ['followers', 'string', 'Follower count in short form, for display only.'],
  ['followersCount', 'number', 'Follower count as an integer.'],
  ['followingCount', 'number', 'Accounts the profile follows.'],
  ['postsCount', 'number', 'Public posts.'],
  ['verdict', 'string', 'Short written verdict. Wording varies for saved profiles.'],
  ['realPct', 'number', 'Real share. Computed reports derive it from the score; it is not counted follower by follower. Saved profiles carry their saved value.'],
  ['fakePct', 'number', 'Fake share. Always 100 minus realPct.'],
  ['avatarImage', 'string', 'Avatar URL. A generated initials image when none was available.'],
  ['engagementRate', 'string', 'Measured from likes and comments when available or sent; otherwise "Not shared".'],
  ['suspiciousSpike', 'string', 'One-line note on follower growth, read from the stored history of earlier checks. Says so when this is the first check on file.'],
  ['riskSignals', 'string[]', 'Risk signals: what counted against the profile.'],
  ['verifiedSignals', 'string[]', 'Positive signals: what counted for it.'],
  ['isLive', 'boolean', 'True when numbers were measured or verified; false when the platform could not be reached.'],
  ['needsVerification', 'boolean', 'Present and true when nothing could be read. The numbers are placeholders.'],
  ['timestamp', 'string', 'ISO 8601 time the report was computed.'],
];

export default function ApiDocsPage() {
  return (
    <>
      <PageHead
        id="api-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'API docs' }]}
        pill="Beta · Revised October 2026"
        title="Audit API"
        lede="One endpoint that checks a public profile and returns the same report you see on the site, as JSON. It reads public numbers only. It never logs in to anything."
      />

      <section className="dh-section" aria-labelledby="api-title">
        <div className="dh-wrap">
          <div className="docs-layout">
            <nav className="docs-toc" aria-labelledby="api-toc-title">
              <h2 id="api-toc-title" className="docs-toc__title">
                On this page
              </h2>
              <ol>
                {CONTENTS.map((c) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`}>{c.title}</a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="docs-main">
              {/* Quick start */}
              <section id="quick-start" className="dh-panel" aria-labelledby="quick-start-title">
                <div className="dh-panel__head">
                  <h2 id="quick-start-title" className="dh-panel__title">
                    Quick start
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <Code label="Request">{GET_CURL}</Code>
                  <dl className="dh-kv docs-kv">
                    <div>
                      <dt>Base URL</dt>
                      <dd>
                        <code>https://isshereal.com</code>
                      </dd>
                    </div>
                    <div>
                      <dt>Endpoint</dt>
                      <dd>
                        <code>/api/audit</code>, GET and POST
                      </dd>
                    </div>
                    <div>
                      <dt>Format</dt>
                      <dd>JSON, UTF-8</dd>
                    </div>
                    <div>
                      <dt>Keys</dt>
                      <dd>None. Every call is anonymous.</dd>
                    </div>
                    <div>
                      <dt>Rate</dt>
                      <dd>60 requests a minute per IP address</dd>
                    </div>
                    <div>
                      <dt>Status</dt>
                      <dd>Beta. Fields may be added; none will be renamed without notice here.</dd>
                    </div>
                  </dl>
                </div>
              </section>

              {/* Before you call */}
              <section id="before-you-call" className="dh-panel" aria-labelledby="before-you-call-title">
                <div className="dh-panel__head">
                  <h2 id="before-you-call-title" className="dh-panel__title">
                    Before you call
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Call the API from a server, not from a browser on another site. Requests from other origins
                      don’t get a cross-origin allowance, so a browser will refuse to hand you the response. A
                      server, a script or a terminal works.
                    </p>
                    <p>
                      The API works without a key. Requests without one are counted against the IP address they
                      arrive from, at 60 a minute. That count is kept in server memory, so treat 60 as a ceiling
                      rather than a promise.
                    </p>
                    <p>
                      For steadier limits, make a free key under{' '}
                      <Link href="/account?tab=api">Account → API keys</Link> (up to 3 per account). A key allows 120
                      requests a minute and 1,000 a day (reset at midnight UTC), wherever you call from. Send it as{' '}
                      <code>Authorization: Bearer ih_live_…</code>. A wrong or revoked key gets <code>401</code>; going
                      over a limit gets <code>429</code>. Keys are shown once, so keep yours somewhere safe and revoke it
                      if it leaks.
                    </p>
                    <p>
                      Successful responses are cacheable for a day (<code>s-maxage=86400</code>). Two calls for the
                      same handle within that window can return the same report, timestamp included.
                    </p>
                  </div>
                  <p className="dh-callout" data-tone="info">
                    <strong>A score is evidence about an audience, not a verdict on a person.</strong> If you show
                    these numbers to anyone, show them that sentence too.
                  </p>
                  <Code label="Response headers, 200">{HEADERS_200}</Code>
                </div>
              </section>

              {/* GET */}
              <section id="get-audit" className="dh-panel" aria-labelledby="get-audit-title">
                <div className="dh-panel__head">
                  <h2 id="get-audit-title" className="dh-panel__title docs-endpoint">
                    <span className="dh-method" data-method="GET">
                      GET
                    </span>
                    <code>/api/audit</code>
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Check a profile by handle. The server works through these sources in order and stops at the
                      first that answers:
                    </p>
                    <ol>
                      <li>A report computed recently on the same server.</li>
                      <li>The saved profiles (the list on the Example reports page).</li>
                      <li>
                        A live read of the public profile. Readers exist for Instagram, YouTube and TikTok; any
                        other platform value is read as Instagram.
                      </li>
                      <li>
                        If nothing answers, a response flagged <code>needsInput</code>. See{' '}
                        <a href="#needs-input">When no numbers come back</a>.
                      </li>
                    </ol>
                  </div>

                  <h3>Query parameters</h3>
                  <TableWrap label="GET query parameters">
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Type</th>
                        <th scope="col">Required</th>
                        <th scope="col">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <code>handle</code>
                        </td>
                        <td>string</td>
                        <td>Yes</td>
                        <td>
                          Handle or profile URL. A leading @ and instagram.com, tiktok.com or youtube.com prefixes
                          are stripped, then anything except letters, digits, <code>_</code> and <code>.</code>.
                          Lowercased, at most 64 characters. <code>id</code> is accepted as an alias.
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>platform</code>
                        </td>
                        <td>string</td>
                        <td>No</td>
                        <td>
                          One of <code>instagram</code>, <code>youtube</code>, <code>tiktok</code>, <code>x</code>,{' '}
                          <code>reddit</code>, <code>dating</code>, <code>marketplace</code>, <code>freelance</code>.
                          Anything else, or nothing, means <code>instagram</code>.
                        </td>
                      </tr>
                    </tbody>
                  </TableWrap>

                  <Code label="Request">{GET_CURL}</Code>
                  <Code label="Response, 200">{JSON.stringify(GET_RESPONSE, null, 2)}</Code>
                </div>
              </section>

              {/* POST */}
              <section id="post-audit" className="dh-panel" aria-labelledby="post-audit-title">
                <div className="dh-panel__head">
                  <h2 id="post-audit-title" className="dh-panel__title docs-endpoint">
                    <span className="dh-method" data-method="POST">
                      POST
                    </span>
                    <code>/api/audit</code>
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Check a profile from numbers you already have. When <code>followers</code> is above zero the
                      server scores your figures directly and reads nothing from the platform. Without it, POST
                      behaves like GET: saved profiles first, then a live read.
                    </p>
                    <p>
                      One exception: if the handle is a saved profile and you send a follower count that matches
                      the saved one, or none at all, you get the saved report.
                    </p>
                  </div>

                  <h3>Body fields</h3>
                  <TableWrap label="POST body fields">
                    <thead>
                      <tr>
                        <th scope="col">Field</th>
                        <th scope="col">Type</th>
                        <th scope="col">Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <code>handle</code>
                        </td>
                        <td>string</td>
                        <td>Required. Cleaned the same way as the GET parameter.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>platform</code>
                        </td>
                        <td>string</td>
                        <td>Optional. Same list and fallback as the GET parameter.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>followers</code>
                        </td>
                        <td>number</td>
                        <td>Above zero switches to scoring your numbers.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>following</code>, <code>posts</code>
                        </td>
                        <td>number</td>
                        <td>Optional. Missing values count as 0.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>likes</code>, <code>comments</code>
                        </td>
                        <td>number</td>
                        <td>
                          Optional, totals for recent posts. With likes present, engagement is measured against the
                          tier baseline.
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <code>name</code>
                        </td>
                        <td>string</td>
                        <td>Optional. Cut to 100 characters; &lt; &gt; &quot; &apos; &amp; removed.</td>
                      </tr>
                      <tr>
                        <td>
                          <code>avatarUrl</code>
                        </td>
                        <td>string</td>
                        <td>Optional. Used only if it starts with https://, at most 500 characters.</td>
                      </tr>
                    </tbody>
                  </TableWrap>
                  <p className="dh-callout">
                    Numbers are clamped to 0 through 100,000,000,000; anything that isn’t a number counts as 0. A
                    body with more than ten top-level fields is refused.
                  </p>

                  <Code label="Request">{POST_CURL}</Code>
                  <Code label="Response, 200">{JSON.stringify(POST_RESPONSE, null, 2)}</Code>
                </div>
              </section>

              {/* Needs input */}
              <section id="needs-input" className="dh-panel" aria-labelledby="needs-input-title">
                <div className="dh-panel__head">
                  <h2 id="needs-input-title" className="dh-panel__title">
                    When no numbers come back
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Platforms often refuse automated reads. When no source answers, the API still returns{' '}
                      <code>200</code> with <code>success: true</code>, but adds <code>needsInput: true</code> and
                      marks the report <code>needsVerification: true</code>.
                    </p>
                    <p>
                      <strong>Check for those flags before you read anything else.</strong> The report in this
                      response is computed from zero counts, so its score, verdict and percentages are
                      placeholders, not findings. Show your user a request for the real numbers and send them with
                      POST.
                    </p>
                    <p>
                      POST responses in this state also carry a plain-language <code>message</code> you can show as
                      is.
                    </p>
                  </div>
                  <Code label="Response, 200, shortened">{JSON.stringify(NEEDS_INPUT_RESPONSE, null, 2)}</Code>
                </div>
              </section>

              {/* The report object */}
              <section id="report-object" className="dh-panel" aria-labelledby="report-object-title">
                <div className="dh-panel__head">
                  <h2 id="report-object-title" className="dh-panel__title">
                    The report object
                  </h2>
                  <span className="dh-tag">{REPORT_FIELDS.length} fields</span>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Every successful response carries <code>report</code>. The scoring method behind{' '}
                      <code>score</code>, <code>realPct</code> and <code>fakePct</code> is set out in full on the{' '}
                      <Link href="/about#what-a-score-shows">About</Link> page.
                    </p>
                  </div>
                  <TableWrap label="Report object fields">
                    <thead>
                      <tr>
                        <th scope="col">Field</th>
                        <th scope="col">Type</th>
                        <th scope="col">Meaning</th>
                      </tr>
                    </thead>
                    <tbody>
                      {REPORT_FIELDS.map(([field, type, meaning]) => (
                        <tr key={field}>
                          <td>
                            <code>{field}</code>
                          </td>
                          <td className="docs-nowrap">{type}</td>
                          <td>{meaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </TableWrap>
                </div>
              </section>

              {/* Errors */}
              <section id="errors" className="dh-panel" aria-labelledby="errors-title">
                <div className="dh-panel__head">
                  <h2 id="errors-title" className="dh-panel__title">
                    Errors and rate limits
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      Errors come back as JSON with a single <code>error</code> string. Internal details are never
                      included.
                    </p>
                  </div>
                  <TableWrap label="Error responses">
                    <thead>
                      <tr>
                        <th scope="col">Status</th>
                        <th scope="col">When</th>
                        <th scope="col">
                          The <code>error</code> string
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>400</td>
                        <td>No handle given</td>
                        <td>
                          <code>Handle or ID is required</code> (GET), <code>Profile handle is required</code> (POST)
                        </td>
                      </tr>
                      <tr>
                        <td>400</td>
                        <td>Handle empty after cleaning</td>
                        <td>
                          <code>Invalid handle format</code>
                        </td>
                      </tr>
                      <tr>
                        <td>400</td>
                        <td>POST body over ten fields</td>
                        <td>
                          <code>Invalid request body</code>
                        </td>
                      </tr>
                      <tr>
                        <td>414</td>
                        <td>Full URL longer than 2,048 characters</td>
                        <td>
                          <code>Request URI too long</code>
                        </td>
                      </tr>
                      <tr>
                        <td>429</td>
                        <td>Over 60 requests in a minute from one IP</td>
                        <td>
                          <code>Too many requests. Please try again later.</code>
                        </td>
                      </tr>
                      <tr>
                        <td>500</td>
                        <td>Unreadable POST body or a server fault</td>
                        <td>
                          <code>An internal error occurred. Please try again.</code>
                        </td>
                      </tr>
                    </tbody>
                  </TableWrap>
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      After a <code>429</code>, wait for the number of seconds in <code>Retry-After</code> (always
                      60) before calling again. The limit covers every <code>/api/</code> path, not only this one.
                    </p>
                  </div>
                  <Code label="Response, 429">{RESPONSE_429}</Code>
                </div>
              </section>

              {/* Keys and higher limits */}
              <section id="higher-limits" className="dh-panel" aria-labelledby="higher-limits-title">
                <div className="dh-panel__head">
                  <h2 id="higher-limits-title" className="dh-panel__title">
                    Keys and higher limits
                  </h2>
                </div>
                <div className="dh-panel__body">
                  <div className="dh-prose docs-prose docs-panel-text">
                    <p>
                      <strong>No keys yet. No paid tier.</strong> There is no key system and nothing to buy today.
                      If 60 requests a minute is not enough for what you are building, tell us what it is and
                      roughly how many profiles a day you need.
                    </p>
                  </div>
                  <div>
                    <Link href="/contact" className="dh-btn dh-btn--primary">
                      Contact us
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
