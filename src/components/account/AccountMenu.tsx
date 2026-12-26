'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, signOut } from './useAuth';

function initialOf(name: string | null, email: string) {
  return (name?.trim()?.[0] || email[0] || '?').toUpperCase();
}

export function Avatar({ name, email, url, size = 32 }: { name: string | null; email: string; url: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="ih-avatar" referrerPolicy="no-referrer" />;
  }
  return (
    <span className="ih-avatar ih-avatar--initial" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {initialOf(name, email)}
    </span>
  );
}

/** Header sign-in link, or the signed-in user's menu. */
export function AccountMenu() {
  const { loading, user } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (loading) return <span className="ih-account ih-account--placeholder" aria-hidden="true" />;

  if (!user) {
    const next = pathname && pathname !== '/login' && pathname !== '/signup' ? `?next=${encodeURIComponent(pathname)}` : '';
    return (
      <Link href={`/login${next}`} className="ih-account__signin">
        Sign in
      </Link>
    );
  }

  return (
    <div className="ih-account" ref={ref}>
      <button type="button" className="ih-account__btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Avatar name={user.name} email={user.email} url={user.avatarUrl} size={32} />
        <span className="ih-visually-hidden">Account menu for {user.email}</span>
      </button>
      {open ? (
        <div className="ih-account__menu" role="menu">
          <div className="ih-account__who">
            <strong>{user.name || 'Your account'}</strong>
            <span>{user.email}</span>
          </div>
          <Link role="menuitem" href="/account">Watchlist</Link>
          <Link role="menuitem" href="/account?tab=checks">Saved checks</Link>
          <Link role="menuitem" href="/account?tab=settings">Settings</Link>
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              await signOut();
              setOpen(false);
              router.push('/');
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Account links for the mobile sheet. */
export function AccountMobileLinks() {
  const { loading, user } = useAuth();
  if (loading) return null;
  if (!user) {
    return (
      <>
        <li><Link href="/login">Sign in</Link></li>
        <li><Link href="/signup">Create free account</Link></li>
      </>
    );
  }
  return (
    <>
      <li><Link href="/account">Your watchlist</Link></li>
      <li><Link href="/account?tab=checks">Saved checks</Link></li>
    </>
  );
}
