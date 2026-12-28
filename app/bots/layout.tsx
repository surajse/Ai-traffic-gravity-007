import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI Bot Directory — Verified Crawler Reference | AI Traffic Gravity',
  description:
    'Canonical reference of 16 major AI crawler User-Agents, vendor IP/rDNS verification methods, and copy-paste robots.txt directives.',
  alternates: {
    canonical: '/bots',
  },
};

export default function BotsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
