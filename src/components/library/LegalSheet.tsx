import React from 'react';
import { PageHead } from '@/components/direct/Kit';

export interface Clause {
  /** Anchor id, e.g. "pr-01". Other pages link to these, so they stay stable. */
  id: string;
  title: string;
  body: React.ReactNode;
}

/**
 * A legal page (privacy policy, terms of service): the standard page header,
 * an optional plain-language summary, numbered sections as long-form text,
 * and an "On this page" list that sits beside the text on wide screens and
 * above it on small ones.
 */
export function LegalPage({
  crumb,
  title,
  titleId,
  lede,
  updated,
  effective,
  revision,
  summary,
  clauses,
}: {
  crumb: string;
  title: React.ReactNode;
  titleId: string;
  lede: React.ReactNode;
  /** Shown in the pill, e.g. "October 2026". */
  updated: string;
  effective: string;
  revision: string;
  summary?: React.ReactNode;
  clauses: Clause[];
}) {
  return (
    <>
      <PageHead
        id={titleId}
        crumbs={[{ label: 'Home', href: '/' }, { label: crumb }]}
        pill={`Last updated ${updated}`}
        title={title}
        lede={lede}
      />

      <section className="dh-section" aria-labelledby={titleId}>
        <div className="dh-wrap">
          <div className="docs-layout docs-layout--legal">
            <nav className="docs-toc" aria-labelledby={`${titleId}-toc`}>
              <h2 id={`${titleId}-toc`} className="docs-toc__title">
                On this page
              </h2>
              <ol>
                {clauses.map((c, i) => (
                  <li key={c.id}>
                    <a href={`#${c.id}`}>
                      {i + 1}. {c.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="docs-main">
              {summary}
              <div className="dh-prose docs-prose">
                <p className="dh-subtle">
                  In effect since {effective}. Last revised {revision}
                </p>
                {clauses.map((c, i) => (
                  <React.Fragment key={c.id}>
                    <h2 id={c.id}>
                      {i + 1}. {c.title}
                    </h2>
                    {c.body}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
