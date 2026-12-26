import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Engagement rate calculator',
  description: 'Work out an engagement rate from followers, likes and comments, and see whether it is normal for an audience that size.',
  openGraph: {
    title: 'Engagement rate calculator · isshereal.com',
    description: 'Work out an engagement rate from followers, likes and comments, and see whether it is normal for an audience that size.',
    url: '/tools/engagement-rate',
    type: 'website',
  },
  alternates: { canonical: '/tools/engagement-rate' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
