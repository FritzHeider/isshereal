'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Glyph, platformGlyph, type GlyphName } from '@/components/Glyph';
import { Avatar, Badge, scoreTone } from '@/components/direct/Kit';
import { formatNumber, verdictLabel } from '@/lib/utils';

export interface RegisterEntry {
  key: string;
  rank: number;
  handle: string;
  name: string;
  platform: string;
  followers: number;
  score: number;
  realPct: number;
  fakePct: number;
  href: string;
  /** Local profile photo, if there is one. Without it the row shows initials. */
  avatar?: string | null;
}

type SortKey = 'rank' | 'handle' | 'platform' | 'followers' | 'developed' | 'score';
type Dir = 'asc' | 'desc';

interface Column {
  key: SortKey;
  label: string;
  num?: boolean;
}

const RANK: Column = { key: 'rank', label: 'Rank', num: true };
const HANDLE: Column = { key: 'handle', label: 'Handle' };
const PLATFORM: Column = { key: 'platform', label: 'Platform' };
const FOLLOWERS: Column = { key: 'followers', label: 'Followers', num: true };
const REAL: Column = { key: 'developed', label: 'Real', num: true };
const SCORE: Column = { key: 'score', label: 'Score', num: true };

const COLUMNS: Column[] = [RANK, HANDLE, PLATFORM, FOLLOWERS, REAL, SCORE];

/** Numeric columns open highest first; text and rank open from the top. */
const DEFAULT_DIR: Record<SortKey, Dir> = {
  rank: 'asc',
  handle: 'asc',
  platform: 'asc',
  followers: 'desc',
  developed: 'desc',
  score: 'desc',
};

const DIR_WORD: Record<Dir, 'ascending' | 'descending'> = { asc: 'ascending', desc: 'descending' };

function compare(a: RegisterEntry, b: RegisterEntry, key: SortKey): number {
  switch (key) {
    case 'handle':
      return a.handle.localeCompare(b.handle);
    case 'platform':
      return a.platform.localeCompare(b.platform) || a.rank - b.rank;
    case 'followers':
      return a.followers - b.followers;
    case 'developed':
      return a.realPct - b.realPct || b.rank - a.rank;
    case 'score':
      return a.score - b.score || b.rank - a.rank;
    case 'rank':
    default:
      return a.rank - b.rank;
  }
}

export function CreatorRegister({ entries }: { entries: RegisterEntry[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [dir, setDir] = useState<Dir>('asc');

  const rows = useMemo(() => {
    const sorted = [...entries].sort((a, b) => compare(a, b, sortKey));
    return dir === 'asc' ? sorted : sorted.reverse();
  }, [entries, sortKey, dir]);

  const sortBy = (key: SortKey) => {
    if (key === sortKey) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setDir(DEFAULT_DIR[key]);
    }
  };

  const activeLabel = COLUMNS.find((c) => c.key === sortKey)?.label ?? 'Rank';

  if (entries.length === 0) {
    return (
      <div className="dh-empty lib-gap">
        <p className="dh-empty__title">No example reports right now</p>
        <p>There are no profiles on file at the moment. Nothing was removed from any report.</p>
      </div>
    );
  }

  const sortHeader = (c: Column) => {
    const active = sortKey === c.key;
    const glyph: GlyphName = active ? (dir === 'asc' ? 'sort-up' : 'sort-down') : 'sort';
    return (
      <th key={c.key} scope="col" className={c.num ? 'is-num' : undefined} aria-sort={active ? DIR_WORD[dir] : 'none'}>
        <button type="button" className="dh-sort" data-active={active ? 'true' : undefined} onClick={() => sortBy(c.key)}>
          {c.label}
          <Glyph name={glyph} size={14} />
        </button>
      </th>
    );
  };

  return (
    <div>
      <div className="lib-sortbar" role="group" aria-label="Sort the list">
        <span className="lib-sortbar__label" aria-hidden="true">
          Sort by
        </span>
        <div className="dh-chips">
          {COLUMNS.filter((c) => c.key !== 'platform').map((c) => (
            <button key={c.key} type="button" className="dh-chip" aria-pressed={sortKey === c.key} onClick={() => sortBy(c.key)}>
              {c.label}
              {sortKey === c.key ? (
                <Glyph name={dir === 'asc' ? 'sort-up' : 'sort-down'} size={14} title={DIR_WORD[dir]} />
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Sorted by {activeLabel.toLowerCase()}, {DIR_WORD[dir]}.
      </p>

      <div className="dh-tablewrap lib-gap">
        <table className="dh-table lib-table">
          <caption className="sr-only">
            Every profile on file with its rank, platform, follower count, real share, fake share, score and verdict.
            Most column headers are buttons that sort the table.
          </caption>
          <thead>
            <tr>
              {sortHeader(RANK)}
              {sortHeader(HANDLE)}
              {sortHeader(PLATFORM)}
              {sortHeader(FOLLOWERS)}
              {sortHeader(REAL)}
              <th scope="col" className="is-num">
                Fake
              </th>
              {sortHeader(SCORE)}
              <th scope="col">Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="is-num lib-table__rank">{r.rank}</td>
                <td>
                  <div className="lib-table__who">
                    <Avatar src={r.avatar} name={r.name} size="sm" />
                    <Link href={r.href} className="lib-table__names">
                      <span className="lib-table__handle">{r.handle}</span>
                      <span className="lib-table__name">{r.name}</span>
                    </Link>
                  </div>
                </td>
                <td>
                  <span className="lib-table__platform">
                    <Glyph name={platformGlyph(r.platform)} size={16} />
                    {r.platform}
                  </span>
                </td>
                <td className="is-num">
                  <data value={r.followers} title={r.followers.toLocaleString('en-US')}>
                    {formatNumber(r.followers)}
                  </data>
                </td>
                <td className="is-num lib-table__real">{r.realPct}%</td>
                <td className="is-num lib-table__fake">{r.fakePct}%</td>
                <td className="is-num lib-table__score">{r.score}</td>
                <td>
                  <Badge tone={scoreTone(r.score)} small>
                    {verdictLabel(r.score)}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lib-table__hint">Swipe sideways to see every column.</p>
    </div>
  );
}
