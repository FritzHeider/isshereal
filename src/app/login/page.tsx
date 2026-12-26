import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = {
  title: 'Sign in',
  description: 'Sign in to your free isshereal account to see your watchlist and saved checks.',
  alternates: { canonical: '/login' },
  robots: { index: true, follow: true },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[]; error?: string | string[] }> }) {
  const sp = await searchParams;
  const next = one(sp.next);
  const error = one(sp.error);
  return (
    <div className="dh ih-page ih-page--tint">
      <div className="dh-wrap">
        <AuthForm mode="login" next={next} error={error} />
      </div>
    </div>
  );
}
