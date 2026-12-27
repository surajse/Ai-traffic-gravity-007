import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.APP_URL?.startsWith('http')
    ? process.env.APP_URL
    : 'https://aitrafficgravity.com';

  const routes = ['', '/bots', '/docs', '/dashboard', '/traffic', '/audit', '/policies', '/settings'];
  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date('2026-12-27T00:00:00Z'),
    changeFrequency: route === '' ? 'weekly' : 'monthly',
    priority: route === '' ? 1 : 0.7,
  }));
}
