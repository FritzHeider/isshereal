import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = {
  title: 'Create a free account',
  description: 'Create a free isshereal account: watch profiles, get alerts on sudden follower jumps, and keep your checks on every device.',
  alternates: { canonical: '/signup' },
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
        <AuthForm mode="signup" next={next} error={error} />
      </div>
    </div>
  );
}
