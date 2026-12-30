import { createHash } from 'node:crypto';
import { stringify } from 'yaml';
import { onInstagram, sourceAddress } from '../../src/lib/post-link.ts';

export const CATEGORIES = { 'IF3 International': 'if3-international', 'National Federations': 'national-federations', 'World Championships': 'world-championships', 'European Championships': 'european-championships', 'National Championships': 'national-championships', 'Media & Streaming': 'media-streaming', 'Interviews & Features': 'interviews-features' };
export const ORIGINS = { IF3: 'official-if3', 'National federation': 'federation', 'Competition organizer': 'organizer', 'Independent media': 'aggregated', 'IF3 News': 'independent' };
export const REGIONS = { Global: 'global', Europe: 'europe', Africa: 'africa', Asia: 'asia', 'North America': 'north-america', 'South America': 'south-america', Oceania: 'oceania' };

/** Text left in collected items until an editor writes the story. Approval fails while it is there. */
export const TODO = 'EDITOR: write a short factual summary in your own words here.';

export const hash = (url) => createHash('sha256').update(url).digest('hex').slice(0, 16);
const marker = (url) => `<!-- item:${hash(url)} -->`;
export const readMarker = (body) => body?.match(/<!-- item:([0-9a-f]{16}) -->/)?.[1];

// Titles come from other people's sites: keep them on one line, unable to open
// HTML or a heading, and unable to notify GitHub users through an @mention.
const inert = (s) => s.replace(/\s+/g, ' ').replace(/[<>]/g, '').replace(/@(?=\w)/g, '@\u200b').replace(/^#+\s*/, '').trim();

export function collectedIssue(item, source) {
  const title = inert(item.title);
  const fields = { Headline: title, 'Original publisher': source.origin, Organization: source.name, Category: source.category, Region: source.region, Country: source.country || '_No response_', 'Original source URL': item.url, 'Publication date': item.date ?? '_No response_', 'Article text or summary': TODO };
  return { title: `[Collected] ${title}`.slice(0, 200), body: marker(item.url) + '\n' + Object.entries(fields).map(([k, v]) => `### ${k}\n\n${v}`).join('\n\n'), labels: ['collected', 'needs-review'] };
}

/** GitHub issue-form body → { heading: value } */
export function parseForm(body) {
  const out = {};
  const parts = body.replace(/\r\n/g, '\n').split(/^### +(.+)$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const key = parts[i].trim(), v = parts[i + 1].trim();
    if (!(key in out)) out[key] = v === '_No response_' ? '' : v;
  }
  return out;
}

export const slugify = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');

// Submitted text becomes Markdown, which allows raw HTML and script links.
// Escaping "<" and "[" leaves headings, lists and plain web addresses working.
const safeMarkdown = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\u200b/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\[/g, '\\[').trim();

function firstSentences(text, max = 300) {
  const flat = text.replace(/^#+ .*$/gm, '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 60 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

/**
 * Approved issue → { slug, markdown }. Throws an Error listing every problem, worded for editors.
 * `federations` is data/federations.json. With it, a federation's own news also shows on that federation's page.
 */
export function toArticle(body, number, federations = []) {
  const f = parseForm(body);
  if ('Link to the post' in f) throw new Error('This is what an Instagram post says, not a finished story. Leave it open without the label, and the daily task writes it. To write it yourself, use the form "Submit news".');
  const get = (k) => (f[k] ?? '').replace(/\u200b/g, '').trim();
  const problems = [];
  const pick = (map, key) => map[get(key)] ?? void problems.push(`"${key}" must be one of: ${Object.keys(map).join(', ')}.`);
  const category = pick(CATEGORIES, 'Category'), origin = pick(ORIGINS, 'Original publisher'), region = pick(REGIONS, 'Region');
  const title = get('Headline').replace(/\s+/g, ' ');
  if (title.length < 5 || title.length > 140) problems.push('"Headline" must be 5 to 140 characters.');
  const organization = get('Organization');
  if (!organization) problems.push('"Organization" is empty.');
  const date = get('Publication date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toString() === 'Invalid Date' || new Date(date).toISOString().slice(0, 10) !== date) problems.push('"Publication date" must be a real date written YYYY-MM-DD.');
  const sourceUrl = get('Original source URL');
  const okUrl = URL.canParse(sourceUrl) && /^https?:$/.test(new URL(sourceUrl).protocol);
  if (!okUrl && !(origin === 'independent' && !sourceUrl)) problems.push('"Original source URL" must be a full web address starting with https://.');
  const source = okUrl && sourceAddress(new URL(sourceUrl).href);
  if (okUrl && !source) problems.push('"Original source URL" must go to one Instagram post, such as https://www.instagram.com/p/..., not to an account, a Story or a "share" link.');
  const text = get('Article text or summary');
  if (text.includes(TODO)) problems.push('The summary has not been written yet. Replace the EDITOR line with your own text.');
  else if (firstSentences(text).length < 20) problems.push('"Article text or summary" is too short.');
  if (problems.length) throw new Error(problems.join('\n'));
  const country = get('Country');
  const federation = origin === 'federation' && federations.find((x) => x.country.toLowerCase() === country.toLowerCase())?.id;
  const data = { title, summary: firstSentences(text), date, category, origin, region, ...(country && { country }), organization, ...(federation && { federation }), sourceName: source && onInstagram(source) ? `${organization} on Instagram` : organization, ...(source && { sourceUrl: source }) };
  return { slug: `${slugify(title) || 'story'}-${number}`, title, images: get('Images and permission'), markdown: `---\n${stringify(data, { lineWidth: 0 })}---\n\n${safeMarkdown(text)}\n` };
}
