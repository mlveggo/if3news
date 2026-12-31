// Checks the built site: internal links resolve, articles carry the required
// parts, and no script can hide in article text.
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const dist = process.argv[2] ?? 'dist', base = (process.env.BASE_PATH ?? '/if3news').replace(/\/$/, '');
const files = (await readdir(dist, { recursive: true })).filter((f) => f.endsWith('.html'));
const problems = [];
const pages = new Map(await Promise.all(files.map(async (f) => [f, await readFile(join(dist, f), 'utf8')])));
const target = (p) => (p.endsWith('/') || p === '' ? join(p, 'index.html') : p);

for (const [f, html] of pages) {
  const bad = (m) => problems.push(`${f}: ${m}`);
  const here = new URL(`http://x${base}/${f.replace(/index\.html$/, '')}`);
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) bad('needs exactly one h1');
  if (!/property="og:image" content="https?:/.test(html)) bad('has no share image');
  if (/<img(?![^>]*\balt=)/.test(html.split('</head>')[1])) bad('has an image without alt text');
  if (/href="\s*(javascript|data|vbscript):/i.test(html)) bad('has a script link');
  for (const [, ref] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const u = new URL(ref.replaceAll('&amp;', '&'), here);
    if (u.host !== 'x') continue;
    if (!u.pathname.startsWith(base + '/')) { bad(`link leaves the site’s base path: ${ref}`); continue; }
    const path = target(decodeURIComponent(u.pathname.slice(base.length + 1)));
    if (!existsSync(join(dist, path))) bad(`broken link: ${ref}`);
    else if (u.hash && pages.has(path) && !pages.get(path).includes(`id="${u.hash.slice(1)}"`)) bad(`broken anchor: ${ref}`);
  }
  if (/^news\/(?!\d+\/|index)/.test(f)) {
    for (const need of ['<time datetime=', 'class="facts"', 'application/ld+json', 'article:published_time']) if (!html.includes(need)) bad(`article is missing ${need}`);
    const prose = html.split('<div class="prose">')[1]?.split('<aside class="source-box"')[0] ?? '';
    if (/<(script|iframe|object|embed|form)\b|<[a-z][^>]*\son\w+=/i.test(prose)) bad('article text contains active HTML');
  }
}
// Instagram turns down any other format or shape, and files over 8 MB.
const pictures = (await readdir(join(dist, 'instagram')).catch(() => [])).filter((f) => f !== 'index.html').map((f) => join(dist, 'instagram', f));
await Promise.all(pictures.map(async (f) => {
  const { format, width, height } = await sharp(f).metadata();
  if (format !== 'jpeg' || width !== 1080 || height !== 1350 || (await stat(f)).size > 8e6) problems.push(`${f}: is not a picture Instagram accepts`);
}));
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`${files.length} pages and ${pictures.length} Instagram pictures checked, no problems.`);
