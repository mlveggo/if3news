import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getArticles } from '../lib/data';
import { categoryName, ORIGINS, SITE, u } from '../lib/site';

export async function GET(ctx: APIContext) {
  return rss({
    title: SITE.name, description: SITE.description, site: new URL(u('/'), ctx.site).href, customData: '<language>en</language>',
    items: (await getArticles()).slice(0, 50).map((a) => ({ title: a.data.title, description: a.data.summary, pubDate: a.published.day, link: u(`/news/${a.id}/`), categories: [categoryName(a.data.category), ORIGINS[a.data.origin].name] })),
  });
}
