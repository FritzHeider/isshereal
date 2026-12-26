import type { Metadata } from 'next';
import { AccountView } from '@/components/account/AccountView';

export const metadata: Metadata = {
  title: 'Your account',
  description: 'Your isshereal watchlist, saved checks and settings.',
  robots: { index: false, follow: false },
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; welcome?: string | string[]; verified?: string | string[]; confirm?: string | string[] }>;
}) {
  const sp = await searchParams;
  const t = one(sp.tab);
  const tab = t === 'checks' || t === 'settings' || t === 'api' ? t : 'watchlist';
  return (
    <div className="dh ih-page">
      <div className="dh-wrap">
        <AccountView initialTab={tab} welcome={one(sp.welcome) === '1'} verified={one(sp.verified) === '1'} confirm={one(sp.confirm) === '1'} />
      </div>
    </div>
  );
}
