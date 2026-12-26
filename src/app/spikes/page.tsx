import type { Metadata } from 'next';
import Link from 'next/link';
import { Avatar, Badge, PageHead, Section, fakeTone } from '@/components/direct/Kit';
import { maybeDb } from '@/lib/server/env';
import { recentSpikes, type Spike } from '@/lib/server/spikes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Follower spikes this month',
  description:
    'The biggest sudden follower jumps and drops among profiles checked on isshereal in the last 30 days, from stored public numbers.',
  alternates: { canonical: '/spikes' },
};

const nf = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const days = (a: number, b: number) => Math.max(1, Math.round((b - a) / 86_400_000));

function SpikeList({ items, kind }: { items: Spike[]; kind: 'jump' | 'drop' }) {
  if (!items.length) {
    return (
      <div className="ih-empty">
        <strong>{kind === 'jump' ? 'No sudden jumps found' : 'No sudden drops found'}</strong>
        <span>Nothing checked here moved 5% or more between two checks in the last 30 days.</span>
      </div>
    );
  }
  return (
    <ol className="ih-list" role="list">
      {items.map((s) => (
        <li key={s.reportId} className="ih-row">
          <Avatar src={s.avatar} name={s.name || s.handle} size="sm" />
          <div className="ih-row__main">
            <Link className="ih-row__title" href={`/report/${encodeURIComponent(s.reportId)}`}>
              @{s.handle} <span className="ih-small">· {s.platform}</span>
            </Link>
            <span className="ih-row__meta">
              <span>
                {compact.format(s.from)} → {compact.format(s.to)} followers
              </span>
              <span>
                {fmtDate(s.fromAt)} to {fmtDate(s.toAt)} ({days(s.fromAt, s.toAt)} day{days(s.fromAt, s.toAt) === 1 ? '' : 's'})
              </span>
            </span>
          </div>
          <div className="ih-row__side">
            <span className="ih-delta" data-tone={kind === 'jump' ? 'up' : 'down'} title={`${nf.format(s.to - s.from)} followers`}>
              {s.changePct > 0 ? '+' : ''}
              {s.changePct}%
            </span>
            <Badge tone={fakeTone(s.fakePct)} small>
              {s.fakePct}% fake
            </Badge>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default async function SpikesPage() {
  let data: Awaited<ReturnType<typeof recentSpikes>> | null = null;
  try {
    const d = await maybeDb();
    if (d) data = await recentSpikes(d);
  } catch (err) {
    console.error('spikes query failed', err);
  }

  return (
    <>
      <PageHead
        id="spikes-title"
        crumbs={[{ label: 'Home', href: '/' }, { label: 'Follower spikes' }]}
        pill="Last 30 days · updated live"
        title="Sudden follower jumps and drops"
        lede="Profiles checked on isshereal whose follower count moved 5% or more between two checks no more than two weeks apart. A sudden jump can mean bought followers; a sudden drop often follows a platform purge. Either can also have an honest cause, like a viral post."
      />

      <Section labelledBy="jumps-title">
        <div style={{ display: 'grid', gap: 16 }}>
          <h2 id="jumps-title" className="dh-h2">Biggest jumps</h2>
          {data ? (
            <SpikeList items={data.jumps} kind="jump" />
          ) : (
            <p className="ih-muted">This list is unavailable right now. Please try again shortly.</p>
          )}
        </div>
      </Section>

      <Section tint labelledBy="drops-title">
        <div style={{ display: 'grid', gap: 16 }}>
          <h2 id="drops-title" className="dh-h2">Biggest drops</h2>
          {data ? <SpikeList items={data.drops} kind="drop" /> : null}
        </div>
      </Section>

      <Section labelledBy="spikes-how-title">
        <div style={{ display: 'grid', gap: 12, maxWidth: 760 }}>
          <h2 id="spikes-how-title" className="dh-h2">How this list is made</h2>
          <p>
            Every check stores the profile’s public follower count, at most once every six hours, and profiles on
            someone’s watchlist are re-checked daily.{data ? ` ${nf.format(data.tracked)} profiles have stored checks from the last 30 days.` : ''}{' '}
            Each profile appears once, with its biggest move. Accounts under 1,000 followers and numbers typed in by
            visitors are left out.
          </p>
          <p>
            A spike is a reason to look closer, not a verdict. Open the report to see the full history, or{' '}
            <Link className="ih-textlink" href="/signup?next=/spikes">create a free account</Link> to watch a profile and get
            an email when it moves.
          </p>
        </div>
      </Section>
    </>
  );
}
