import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Hashtag checker',
  description: 'Paste the hashtags from a caption. Engagement-bait hashtags are flagged, and hashtags that are too broad or will not link are marked.',
  openGraph: {
    title: 'Hashtag checker · isshereal.com',
    description: 'Paste the hashtags from a caption. Engagement-bait hashtags are flagged, and hashtags that are too broad or will not link are marked.',
    url: '/tools/hashtags',
    type: 'website',
  },
  alternates: { canonical: '/tools/hashtags' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
