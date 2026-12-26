import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Check a profile',
  description:
    'Paste any Instagram, TikTok, YouTube, dating, marketplace or freelance profile. We read the public numbers and estimate how many of the followers are real and how many are fake. Free, no sign-up.',
  openGraph: {
    title: 'Check a profile · isshereal.com',
    description: 'Paste a profile and see how many of its followers are real.',
    url: 'https://isshereal.com/analyze',
  },
};

export default function AnalyzeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
