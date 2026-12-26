'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Glyph } from '@/components/Glyph';
import { Avatar, Badge, Stat, scoreTone } from '@/components/direct/Kit';
import { ToolOpening } from '@/components/tools/ToolOpening';
import {
  PLATFORMS,
  FOGGED_LINE,
  benchHref,
  cleanHandle,
  fetchAudit,
  platformFromLink,
  reportHref,
  type AuditOutcome,
  type Platform,
} from '@/components/tools/audit-client';
import { verdictLabel } from '@/lib/utils';

/** The most handles one run will check. */
const MAX_HANDLES = 36;

type RowState = { kind: 'queued' } | { kind: 'developing' } | AuditOutcome;

interface CheckRow {
  id: string;
  n: number;
  handle: string;
  platform: Platform;
  state: RowState;
}

const labelFor = (p: Platform) => PLATFORMS.find((x) => x.value === p)?.label ?? 'Social';

/** Split pasted text into unique handles, keeping a platform when a link names one. */
function parseHandles(text: string, fallback: Platform): Array<{ handle: string; platform: Platform }> {
  const seen = new Set<string>();
  const out: Array<{ handle: string; platform: Platform }> = [];
  for (const token of text.split(/[\s,;]+/)) {
    if (!token) continue;
    const handle = cleanHandle(token);
    if (!handle) continue;
    const platform = platformFromLink(token) ?? fallback;
    const key = `${platform}:${handle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ handle, platform });
  }
  return out;
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function BulkPage() {
  const [text, setText] = useState('');
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [rows, setRows] = useState<CheckRow[]>([]);
  const [batch, setBatch] = useState(0);
  const [running, setRunning] = useState(false);
  const [inputError, setInputError] = useState('');
  const [notice, setNotice] = useState('');
  const [status, setStatus] = useState('');
  const [saveToHistory, setSaveToHistory] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const onFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      // If CSV with headers/columns, take first column or extract tokens
      setText(content.slice(0, 12000));
      setInputError('');
      setStatus(`Loaded ${file.name}. Review handles and select Check all.`);
    } catch {
      setInputError('Could not read that file. Paste the handles directly instead.');
    } finally {
      e.target.value = '';
    }
  };

  const pending = useMemo(() => parseHandles(text, platform), [text, platform]);

  const update = useCallback((id: string, state: RowState) => {
    setRows((prev) => prev.map((f) => (f.id === id ? { ...f, state } : f)));
  }, []);

  const run = useCallback(
    async (list: CheckRow[], total: number) => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setRunning(true);

      const CONCURRENCY = 3;
      let cursor = 0;
      let completed = 0;

      const worker = async () => {
        while (!ctrl.signal.aborted) {
          const idx = cursor++;
          if (idx >= list.length) break;
          const row = list[idx];
          update(row.id, { kind: 'developing' });
          setStatus(`Checking profile ${row.n} of ${total}: @${row.handle}…`);
          try {
            const outcome = await fetchAudit(row.handle, row.platform, ctrl.signal);
            update(row.id, outcome);
            if (saveToHistory && outcome.kind === 'developed') {
              try {
                localStorage.setItem(`audit_${outcome.report.id}`, JSON.stringify(outcome.report));
              } catch {
                /* storage blocked */
              }
            }
            completed++;
          } catch {
            update(row.id, { kind: 'queued' });
            break;
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, () => worker()));

      setRunning(false);
      if (ctrl.signal.aborted) {
        setStatus(`Stopped after ${completed} checks. Profiles still in the queue were not checked.`);
      } else {
        setStatus('Done. Every profile has been checked.');
      }
    },
    [update, saveToHistory],
  );

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    if (pending.length === 0) {
      setInputError('No handles found. Paste one per line, or separate them with commas.');
      return;
    }
    setInputError('');
    const take = pending.slice(0, MAX_HANDLES);
    const left = pending.length - take.length;
    setNotice(
      left > 0
        ? `You can check up to ${MAX_HANDLES} handles at a time. The last ${left} handle${left === 1 ? ' was' : 's were'} left off. Check ${left === 1 ? 'it' : 'them'} in a second run.`
        : '',
    );
    const nextBatch = batch + 1;
    setBatch(nextBatch);
    const next: CheckRow[] = take.map((p, i) => ({
      id: `${nextBatch}-${i}-${p.platform}-${p.handle}`,
      n: i + 1,
      handle: p.handle,
      platform: p.platform,
      state: { kind: 'queued' },
    }));
    setRows(next);
    void run(next, next.length);
  };

  const stop = () => abortRef.current?.abort();

  const resume = () => {
    const queued = rows.filter((f) => f.state.kind === 'queued');
    if (queued.length) void run(queued, rows.length);
  };

  const retry = (row: CheckRow) => {
    if (running) return;
    void run([row], rows.length);
  };

  const clear = () => {
    if (running) return;
    setRows([]);
    setNotice('');
    setStatus('Results cleared.');
  };

  const counts = useMemo(() => {
    let checked = 0, mostlyFake = 0, unreached = 0, failed = 0, queued = 0;
    for (const f of rows) {
      if (f.state.kind === 'developed') {
        checked++;
        if (f.state.report.fakePct >= 50) mostlyFake++;
      } else if (f.state.kind === 'unreached') unreached++;
      else if (f.state.kind === 'fogged') failed++;
      else queued++;
    }
    return { checked, mostlyFake, unreached, failed, queued, done: checked + unreached + failed };
  }, [rows]);

  const exportCsv = () => {
    const header = ['number', 'handle', 'platform', 'status', 'real_pct', 'fake_pct', 'score', 'engagement_rate', 'followers', 'verdict'];
    const lines = rows.map((f) => {
      const s = f.state;
      if (s.kind === 'developed') {
        const r = s.report;
        return [f.n, r.handle, f.platform, 'checked', r.realPct, r.fakePct, r.score, r.engagementRate, r.followersCount, r.verdict];
      }
      const statusWord = s.kind === 'unreached' ? 'not_reached' : s.kind === 'fogged' ? 'no_answer' : 'not_checked';
      return [f.n, `@${f.handle}`, f.platform, statusWord, '', '', '', '', '', ''];
    });
    const csv = [header, ...lines].map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `isshereal-bulk-check-${batch}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus(`Results exported as CSV, ${rows.length} rows.`);
  };

  const topTwo = useMemo(() => {
    const dev = rows.filter((r): r is CheckRow & { state: { kind: 'developed'; report: any } } => r.state.kind === 'developed');
    if (dev.length < 2) return null;
    const sorted = [...dev].sort((a, b) => b.state.report.score - a.state.report.score);
    return {
      a: sorted[0].state.report.handle.replace(/^@/, ''),
      b: sorted[1].state.report.handle.replace(/^@/, ''),
      platform: sorted[0].platform,
    };
  }, [rows]);

  const hasRows = rows.length > 0;
  const canExport = hasRows && counts.done > 0 && !running;

  return (
    /* One wrapper, like the homepage, so the old per-section heading reveal in motion.css does not apply. */
    <div className="tl-page">
      <ToolOpening
        id="bulk-title"
        tool="Bulk check"
        title="Bulk fake follower check"
        lede={`Paste a list of handles and we check each one in turn. Profiles with mostly fake followers are flagged. Up to ${MAX_HANDLES} handles at a time, with a CSV export.`}
      />

      <section className="dh-section" aria-labelledby="bulk-form-title">
        <div className="dh-wrap">
          <div className="dh-two dh-two--side-left">
            <form className="dh-panel tl-form" onSubmit={onSubmit} noValidate>
              <div className="dh-panel__head">
                <h2 id="bulk-form-title" className="dh-panel__title">
                  Your handles
                </h2>
              </div>
              <div className="dh-panel__body">
                <div className="dh-field">
                  <div className="tl-labelrow">
                    <label className="dh-field__label" htmlFor="bulk-handles">
                      Handles or profile links
                    </label>
                    <span className="tl-count" aria-live="off">
                      {Math.min(pending.length, MAX_HANDLES)} of {MAX_HANDLES}
                    </span>
                  </div>
                  <textarea
                    id="bulk-handles"
                    className="dh-textarea"
                    rows={9}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      if (inputError) setInputError('');
                    }}
                    placeholder={'@first_handle\n@second_handle\nhttps://www.tiktok.com/@third'}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    aria-invalid={inputError ? 'true' : undefined}
                    aria-describedby={inputError ? 'bulk-handles-error' : 'bulk-handles-hint'}
                    disabled={running}
                  />
                  {inputError ? (
                    <p id="bulk-handles-error" className="dh-error tl-error">
                      <Glyph name="warning" size={16} />
                      {inputError}
                    </p>
                  ) : (
                    <p id="bulk-handles-hint" className="dh-help">
                      One per line, or separated by commas. Duplicates are dropped. A TikTok or YouTube link keeps its own
                      platform.
                    </p>
                  )}
                </div>

                <fieldset className="dh-fieldset">
                  <legend>Platform for handles without a link</legend>
                  <div className="dh-chips">
                    {PLATFORMS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        className="dh-chip"
                        aria-pressed={platform === p.value}
                        onClick={() => setPlatform(p.value)}
                        disabled={running}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="tl-actions">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.csv"
                    className="sr-only"
                    onChange={onFilePick}
                    disabled={running}
                  />
                  {running ? (
                    <button type="button" className="dh-btn dh-btn--ghost" onClick={stop}>
                      <Glyph name="close" size={18} />
                      Stop
                    </button>
                  ) : (
                    <>
                      <button type="submit" className="dh-btn dh-btn--primary">
                        Check all
                      </button>
                      <button
                        type="button"
                        className="dh-btn dh-btn--ghost"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Glyph name="file" size={18} />
                        Import CSV / TXT
                      </button>
                    </>
                  )}
                  {!running && counts.queued > 0 && hasRows ? (
                    <button type="button" className="dh-btn dh-btn--ghost" onClick={resume}>
                      Resume
                    </button>
                  ) : null}
                  {!running && hasRows ? (
                    <button type="button" className="dh-btn dh-btn--ghost" onClick={clear}>
                      Clear results
                    </button>
                  ) : null}
                </div>
                <label className="dh-help" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={saveToHistory}
                    onChange={(e) => setSaveToHistory(e.target.checked)}
                    disabled={running}
                  />
                  Save checked profiles to Your past checks
                </label>
                {notice ? (
                  <p className="dh-callout" data-tone="mid">
                    {notice}
                  </p>
                ) : null}
                <p className="tl-fine">
                  Up to 3 handles check in parallel, the same way a single report does. Cached profiles return immediately.
                </p>
              </div>
            </form>

            <div className="dh-panel">
              <div className="dh-panel__head">
                <h2 className="dh-panel__title">Results</h2>
                <div className="dh-row">
                  {topTwo && !running ? (
                    <Link
                      href={`/tools/compare?a=${encodeURIComponent(topTwo.a)}&b=${encodeURIComponent(topTwo.b)}&platform=${encodeURIComponent(topTwo.platform)}`}
                      className="dh-btn dh-btn--ghost dh-btn--sm"
                    >
                      Compare top 2
                    </Link>
                  ) : null}
                  <button type="button" className="dh-btn dh-btn--ghost dh-btn--sm" onClick={exportCsv} disabled={!canExport}>
                    <Glyph name="export" size={16} />
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="dh-panel__body">
                <p className="sr-only" role="status" aria-live="polite">
                  {status}
                </p>

                {!hasRows ? (
                  <div className="dh-empty">
                    <p className="dh-empty__title">Nothing checked yet</p>
                    <p>Paste your handles and select Check all. Results appear here in the order you listed them.</p>
                  </div>
                ) : (
                  <>
                    <div className="dh-stats tl-stats">
                      <Stat small label="Progress" value={`${counts.done}/${rows.length}`} />
                      <Stat small label="Scored" value={counts.checked} />
                      <Stat small label="Mostly fake" value={counts.mostlyFake} tone={counts.mostlyFake > 0 ? 'high' : undefined} />
                      <Stat small label="No result" value={counts.unreached + counts.failed} />
                    </div>
                    <ol className="tl-rows" role="list" aria-label={`Results, ${rows.length} profiles`}>
                      {rows.map((f) => (
                        <ResultRow key={f.id} f={f} onRetry={() => retry(f)} disabled={running} />
                      ))}
                    </ol>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="dh-section dh-section--tint" aria-labelledby="bulk-table-title">
        <div className="dh-wrap">
          <h2 id="bulk-table-title" className="dh-h2">
            Results as a table
          </h2>
          <p className="dh-sub">
            The same results in the order you listed them. The CSV has these columns plus engagement rate and follower
            count, with a blank where nothing was measured.
          </p>
          <div className="tl-gap">
            {!hasRows ? (
              <div className="dh-empty">
                <p className="dh-empty__title">No rows yet</p>
                <p>The table fills in as each profile is checked.</p>
              </div>
            ) : (
              <div className="dh-tablewrap">
                <table className="dh-table">
                  <caption className="sr-only">Bulk check results</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="is-num">No.</th>
                      <th scope="col">Handle</th>
                      <th scope="col">Platform</th>
                      <th scope="col" className="is-num">Real</th>
                      <th scope="col" className="is-num">Fake</th>
                      <th scope="col" className="is-num">Score</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((f) => (
                      <TableRow key={f.id} f={f} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <h3 className="tl-gap">What each status means</h3>
          <ul className="dh-grid dh-grid--3 tl-key" role="list">
            <li className="dh-card">
              <Badge small tone="low">Looks real</Badge>
              <p>The profile answered and got a score. The label runs from Looks real to Almost all fake.</p>
            </li>
            <li className="dh-card">
              <Badge small tone="mid">Not reached</Badge>
              <p>The platform kept the numbers private. You can type them in on the check page.</p>
            </li>
            <li className="dh-card">
              <Badge small tone="high">No answer</Badge>
              <p>The request failed. Nothing was checked and nothing was guessed.</p>
            </li>
          </ul>
          <p className="tl-fine tl-gap-sm">A score is evidence about an audience, not a verdict on a person.</p>
        </div>
      </section>
    </div>
  );
}

function ResultRow({ f, onRetry, disabled }: { f: CheckRow; onRetry: () => void; disabled: boolean }) {
  const s = f.state;
  const platformLabel = labelFor(f.platform);

  if (s.kind === 'developed') {
    const r = s.report;
    return (
      <li>
        <Link className="tl-row" href={reportHref(r, f.platform)} data-state="checked">
          <Avatar src={r.avatarImage} name={r.handle} />
          <span className="tl-row__text">
            <span className="tl-row__handle">{r.handle}</span>
            <span className="tl-row__meta">
              {platformLabel} · {r.followers} · {r.realPct}% real · score {r.score}
            </span>
          </span>
          <Badge small tone={scoreTone(r.score)}>
            {verdictLabel(r.score)}
          </Badge>
        </Link>
      </li>
    );
  }

  if (s.kind === 'unreached') {
    return (
      <li>
        <div className="tl-row" data-state="unreached">
          <span className="tl-blank" data-tone="mid" aria-hidden="true">
            <Glyph name="user" size={22} />
          </span>
          <span className="tl-row__text">
            <span className="tl-row__handle">@{f.handle}</span>
            <span className="tl-row__meta">
              {platformLabel} · The platform kept the numbers private.
            </span>
          </span>
          <Badge small tone="mid">
            Not reached
          </Badge>
          <Link href={benchHref(f.handle, f.platform)} className="dh-btn dh-btn--ghost dh-btn--sm">
            Type them in
          </Link>
        </div>
      </li>
    );
  }

  if (s.kind === 'fogged') {
    return (
      <li>
        <div className="tl-row" data-state="failed">
          <span className="tl-blank" data-tone="high" aria-hidden="true">
            <Glyph name="warning" size={22} />
          </span>
          <span className="tl-row__text">
            <span className="tl-row__handle">@{f.handle}</span>
            <span className="tl-row__meta">
              {platformLabel} ·{' '}
              {s.message === FOGGED_LINE ? 'The platform didn’t answer. Nothing was guessed.' : s.message}
            </span>
          </span>
          <Badge small tone="high">
            No answer
          </Badge>
          <button type="button" className="dh-btn dh-btn--ghost dh-btn--sm" onClick={onRetry} disabled={disabled}>
            <Glyph name="refresh" size={16} />
            Check again
          </button>
        </div>
      </li>
    );
  }

  const checking = s.kind === 'developing';
  return (
    <li aria-busy={checking || undefined}>
      <div className="tl-row" data-state={checking ? 'checking' : 'queued'}>
        {checking ? (
          <span className="dh-skeleton tl-blank" aria-hidden="true" />
        ) : (
          <span className="tl-blank" aria-hidden="true">
            <Glyph name="user" size={22} />
          </span>
        )}
        <span className="tl-row__text">
          <span className="tl-row__handle">@{f.handle}</span>
          <span className="tl-row__meta">{platformLabel}</span>
        </span>
        <span className="tl-row__state">
          {checking ? <span className="dh-spinner" aria-hidden="true" /> : null}
          {checking ? 'Checking' : 'Queued'}
        </span>
      </div>
    </li>
  );
}

function TableRow({ f }: { f: CheckRow }) {
  const s = f.state;
  const platformLabel = labelFor(f.platform);
  if (s.kind === 'developed') {
    const r = s.report;
    return (
      <tr>
        <td className="is-num">{f.n}</td>
        <td>
          <Link href={reportHref(r, f.platform)}>{r.handle}</Link>
        </td>
        <td>{platformLabel}</td>
        <td className="is-num dh-good">{r.realPct}%</td>
        <td className="is-num dh-bad">{r.fakePct}%</td>
        <td className="is-num">{r.score}</td>
        <td>
          <Badge small tone={scoreTone(r.score)}>
            {verdictLabel(r.score)}
          </Badge>
        </td>
      </tr>
    );
  }
  const label =
    s.kind === 'unreached' ? 'Not reached' : s.kind === 'fogged' ? 'No answer' : s.kind === 'developing' ? 'Checking' : 'Queued';
  const tone = s.kind === 'unreached' ? 'mid' : s.kind === 'fogged' ? 'high' : 'neutral';
  return (
    <tr>
      <td className="is-num">{f.n}</td>
      <td>@{f.handle}</td>
      <td>{platformLabel}</td>
      <td className="is-num dh-muted">–</td>
      <td className="is-num dh-muted">–</td>
      <td className="is-num dh-muted">–</td>
      <td>
        <Badge small tone={tone}>
          {label}
        </Badge>
      </td>
    </tr>
  );
}
