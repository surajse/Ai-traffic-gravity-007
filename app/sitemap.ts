import type { MetadataRoute } from 'next';
import { buildSitemapRoutes, getSiteBaseUrl } from '@/lib/geo-dogfood';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteBaseUrl();
  const routes = buildSitemapRoutes();

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date('2026-12-27T00:00:00Z'),
    changeFrequency: route === '' ? 'weekly' : route.startsWith('/bots/') ? 'monthly' : 'weekly',
    priority: route === '' ? 1 : route === '/bots' || route === '/docs' ? 0.9 : route.startsWith('/bots/') ? 0.8 : 0.7,
  }));
}
