import { SITE, u } from '../lib/site';

const icon = (file: string, size: number, purpose: string) => ({ src: u(`/icons/${file}.png`), sizes: `${size}x${size}`, type: 'image/png', purpose });

/** Lets phones add the site to the home screen as its own app. */
export const GET = () =>
  new Response(JSON.stringify({
    id: u('/'), name: SITE.name, short_name: SITE.shortName, description: SITE.description, lang: 'en',
    start_url: u('/'), scope: u('/'), display: 'standalone', background_color: '#ffd60a', theme_color: '#ffd60a',
    icons: [icon('icon-192', 192, 'any'), icon('icon-512', 512, 'any'), icon('maskable-512', 512, 'maskable')],
    shortcuts: [{ name: 'Results', url: u('/results/') }, { name: 'Calendar', url: u('/calendar/') }],
  }), { headers: { 'Content-Type': 'application/manifest+json' } });
