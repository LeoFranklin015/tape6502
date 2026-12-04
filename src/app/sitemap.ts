import type { MetadataRoute } from 'next';
import { CARTS } from '@/lib/engine/carts';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: `${SITE_URL}${path}`, changeFrequency: 'weekly', priority });
  return [
    page('/', 1), page('/games', 0.9), page('/tournaments', 0.9), page('/store', 0.8), page('/studio', 0.7), page('/llms.txt', 0.5),
    ...CARTS.map((c) => page(`/games/${c.id}`, 0.7)),
  ];
}
