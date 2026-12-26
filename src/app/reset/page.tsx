import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = {
  title: 'Choose a new password',
  description: 'Set a new password for your isshereal account.',
  alternates: { canonical: '/reset' },
  robots: { index: false, follow: true },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const sp = await searchParams;
  const token = one(sp.token);
  return (
    <div className="dh ih-page ih-page--tint">
      <div className="dh-wrap">
        <AuthForm mode="reset" token={token} />
      </div>
    </div>
  );
}
