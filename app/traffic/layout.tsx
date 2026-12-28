import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AI Traffic — AI Traffic Gravity',
  alternates: {
    canonical: '/traffic',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function TrafficLayout({ children }: { children: React.ReactNode }) {
  return children;
}
