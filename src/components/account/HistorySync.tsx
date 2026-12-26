'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth, importBrowserChecks } from './useAuth';

/** On the history page: sync this browser's checks into the account, or invite sign-up. */
export function HistorySync() {
  const { loading, user } = useAuth();
  const [imported, setImported] = useState<number | null>(null);

  useEffect(() => {
    if (user) importBrowserChecks().then(setImported);
  }, [user]);

  if (loading) return null;
  if (user) {
    return (
      <p className="ih-alert ih-alert--ok" role="status">
        Signed in as {user.email}. Your checks are saved to your account{imported ? ` (${imported} added from this browser)` : ''}.{' '}
        <Link className="ih-textlink" href="/account?tab=checks">Open saved checks</Link>
      </p>
    );
  }
  return (
    <p className="ih-alert ih-alert--info">
      This list only lives in this browser. <Link className="ih-textlink" href="/signup?next=/history">Create a free account</Link> to keep your checks on every device and watch profiles for changes.
    </p>
  );
}
