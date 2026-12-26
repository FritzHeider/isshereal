import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Compare profiles',
  description: 'Put two profiles side by side. See real followers, fake followers, score and engagement rate for each, and which one is ahead.',
  openGraph: {
    title: 'Compare profiles · isshereal.com',
    description: 'Put two profiles side by side. See real followers, fake followers, score and engagement rate for each, and which one is ahead.',
    url: '/tools/compare',
    type: 'website',
  },
  alternates: { canonical: '/tools/compare' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
