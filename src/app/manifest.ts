import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'isshereal.com · Free Fake Follower Checker',
    short_name: 'isshereal',
    description: 'Check if any social, dating, marketplace, or freelance profile is real in seconds.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#2457d6',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
    share_target: {
      action: '/analyze',
      method: 'GET',
      params: {
        title: 'title',
        text: 'handle',
        url: 'handle',
      },
    },
  };
}
