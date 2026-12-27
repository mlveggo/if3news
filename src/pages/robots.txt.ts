import type { APIContext } from 'astro';
import { u } from '../lib/site';
export const GET = (ctx: APIContext) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(u('/sitemap-index.xml'), ctx.site).href}\n`);
