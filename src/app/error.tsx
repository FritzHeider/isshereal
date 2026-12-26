'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section className="dh-section" aria-labelledby="err-title">
      <div className="dh-wrap dh-wrap--narrow">
        <div className="docs-status">
          <h1 id="err-title">Something went wrong</h1>
          <p className="docs-status__text">
            This page didn’t load properly. Nothing you entered was lost. Try again, and if it keeps happening,
            tell us what you were doing.
          </p>
          {error.digest ? <p className="dh-subtle">Reference: {error.digest}</p> : null}
          <div className="docs-status__actions">
            <button type="button" className="dh-btn dh-btn--primary" onClick={reset}>
              Try again
            </button>
            <Link href="/contact" className="dh-btn dh-btn--ghost">
              Report it
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
