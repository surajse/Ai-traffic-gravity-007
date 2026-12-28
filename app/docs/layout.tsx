import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Documentation — Quickstart, API & Security | AI Traffic Gravity',
  description:
    'Quickstart guide, REST API reference, hourly D1 rollup schema, and SSRF/privacy guardrails for AI Traffic Gravity.',
  alternates: {
    canonical: '/docs',
  },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
