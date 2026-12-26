import type { Metadata, Viewport } from 'next';
import { ThemeProvider, THEME_BOOT_SCRIPT } from '@/components/ThemeProvider';
import './globals.css';
import { DirectHeader, DirectFooter } from '@/components/direct/DirectChrome';
import { ToastContainer } from '@/components/Toast';

const DESCRIPTION =
  'Free fake follower and fake profile checker for Instagram, TikTok, YouTube, X, dating apps, marketplaces and freelancers. No sign-up, nothing locked.';
const DEFAULT_TITLE = 'isshereal.com · Free fake follower checker';

export const metadata: Metadata = {
  metadataBase: new URL('https://isshereal.com'),
  title: {
    default: DEFAULT_TITLE,
    template: '%s · isshereal.com',
  },
  description: DESCRIPTION,
  applicationName: 'isshereal.com',
  openGraph: {
    title: DEFAULT_TITLE,
    description: DESCRIPTION,
    url: 'https://isshereal.com',
    siteName: 'isshereal.com',
    images: [
      {
        url: '/api/og',
        width: 1200,
        height: 630,
        alt: 'isshereal.com fake follower check: 33% real, 67% fake.',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DESCRIPTION,
    images: ['/api/og'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#ffffff',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script async src="https://www.googletagmanager.com/gtm.js?id=GTM-54X32QDS" />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`,
          }}
        />
      </head>
      <body>
        <a href="#main" className="skip-link">Skip to main content</a>
        <ThemeProvider>
          <DirectHeader />
          <main id="main" tabIndex={-1} className="dh">{children}</main>
          <DirectFooter />
          <ToastContainer />
        </ThemeProvider>
      </body>
    </html>
  );
}
