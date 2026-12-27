import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { GravityProvider } from '@/lib/store';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const SITE_URL = process.env.APP_URL || 'https://aitrafficgravity.com';

export const metadata: Metadata = {
  title: 'AI Traffic Gravity — Open-Source AI Traffic Control Plane',
  description:
    'Audit AI crawler access in seconds, track verified GPTBot, ClaudeBot, and PerplexityBot traffic, and route automated scrapers with HTTP 402 policies.',
  metadataBase: new URL(SITE_URL.startsWith('http') ? SITE_URL : 'https://aitrafficgravity.com'),
  openGraph: {
    title: 'AI Traffic Gravity — Open-Source AI Traffic Control Plane',
    description:
      'Measure, optimize, and route every AI agent touching your site with deterministic GEO audits and zero-PII edge telemetry.',
    type: 'website',
    siteName: 'AI Traffic Gravity',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AI Traffic Gravity — Open-Source AI Traffic Control Plane',
    description:
      'Track GPTBot, ClaudeBot & PerplexityBot crawls, generate llms.txt & JSON-LD, and enforce HTTP 402 policies.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        name: 'AI Traffic Gravity',
        url: 'https://aitrafficgravity.com',
        description: 'Open-source AI traffic control plane for crawler telemetry, deterministic GEO auditing, and HTTP 402 routing.',
      },
      {
        '@type': 'SoftwareApplication',
        name: 'AI Traffic Gravity',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'All',
        description:
          'Track verified AI crawlers, run deterministic 10-point Gravity Score audits, and enforce per-bot edge policies.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  };

  return (
    <html lang="en" className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#FAFAFB] text-[#0F172A] antialiased selection:bg-[#EFF6FF] selection:text-[#1D4ED8]" suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <GravityProvider>{children}</GravityProvider>
      </body>
    </html>
  );
}
