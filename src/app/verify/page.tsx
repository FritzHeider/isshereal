import type { Metadata } from 'next';
import { VerifyLink } from '@/components/account/VerifyLink';

export const metadata: Metadata = {
  title: 'Confirm',
  robots: { index: false, follow: false },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ purpose?: string | string[]; token?: string | string[] }> }) {
  const sp = await searchParams;
  const purpose = one(sp.purpose) === 'verify' ? 'verify' : 'magic';
  return (
    <div className="dh ih-page ih-page--tint">
      <div className="dh-wrap">
        <VerifyLink purpose={purpose} token={one(sp.token) ?? ''} />
      </div>
    </div>
  );
}
