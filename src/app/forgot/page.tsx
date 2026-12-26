import type { Metadata } from 'next';
import { AuthForm } from '@/components/account/AuthForm';

export const metadata: Metadata = {
  title: 'Reset your password',
  description: 'Get a link to reset your isshereal password.',
  alternates: { canonical: '/forgot' },
  robots: { index: false, follow: true },
};

export default function Page() {
  return (
    <div className="dh ih-page ih-page--tint">
      <div className="dh-wrap">
        <AuthForm mode="forgot" />
      </div>
    </div>
  );
}
