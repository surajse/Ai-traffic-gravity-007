import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Edge Policies — AI Traffic Gravity',
  alternates: {
    canonical: '/policies',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function PoliciesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
