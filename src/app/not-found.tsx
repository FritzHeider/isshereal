import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'There is nothing at this address. The link may be old, or there may be a typo.',
};

export default function NotFound() {
  return (
    <section className="dh-section" aria-labelledby="nf-title">
      <div className="dh-wrap dh-wrap--narrow">
        <div className="docs-status">
          <p className="docs-status__code" aria-hidden="true">
            404
          </p>
          <h1 id="nf-title">Page not found</h1>
          <p className="docs-status__text">
            There is nothing at this address. The link may be old, or there may be a typo.
          </p>
          <div className="docs-status__actions">
            <Link href="/analyze" className="dh-btn dh-btn--primary">
              Check a profile
            </Link>
            <Link href="/" className="dh-btn dh-btn--ghost">
              Back to the homepage
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
