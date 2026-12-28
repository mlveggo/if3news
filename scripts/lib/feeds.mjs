import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: true, htmlEntities: true, isArray: (n) => ['item', 'entry', 'link'].includes(n) });
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', auml: 'ä', ouml: 'ö', aring: 'å', Auml: 'Ä', Ouml: 'Ö', Aring: 'Å', eacute: 'é', uuml: 'ü' };

export const plain = (v) => {
  const s = typeof v === 'object' && v !== null ? (v['#text'] ?? '') : (v ?? '');
  return String(s)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => {
      const c = d ? +d : h ? parseInt(h, 16) : 0;
      return c ? (c <= 0x10ffff ? String.fromCodePoint(c) : '') : (ENT[n] ?? m);
    })
    .replace(/\s+/g, ' ')
    .trim();
};

/** Absolute http(s) URL without tracking parameters, or undefined. */
export function cleanUrl(href, base) {
  try {
    const u = new URL(plain(href), base);
    if (!/^https?:$/.test(u.protocol)) return;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.href;
  } catch {}
}

const isoDay = (v) => { const d = new Date(plain(v)); return isNaN(d) ? undefined : d.toISOString().slice(0, 10); };

/** RSS 2.0, RSS 1.0 and Atom → [{ title, url, date }] */
/** `withText` adds the text of each article, for pages where the headline alone does not say enough. */
export function parseFeed(xml, base, withText = false) {
  const doc = parser.parse(xml);
  const items = doc.rss?.channel?.item ?? doc['rdf:RDF']?.item;
  const entries = doc.feed?.entry;
  if (!doc.rss && !doc['rdf:RDF'] && !doc.feed) throw new Error('not an RSS or Atom feed');
  const out = items
    ? items.map((i) => ({ title: plain(i.title), url: cleanUrl(plain(i.link?.[0]) || i.guid, base), date: isoDay(i.pubDate ?? i['dc:date']), ...(withText && { text: `${plain(i.description)} ${plain(i['content:encoded'])}` }) }))
    : (entries ?? []).map((e) => {
        const l = (e.link ?? []).find((x) => !x['@rel'] || x['@rel'] === 'alternate') ?? e.link?.[0];
        return { title: plain(e.title), url: cleanUrl(l?.['@href'], base), date: isoDay(e.published ?? e.updated), ...(withText && { text: `${plain(e.summary)} ${plain(e.content)}` }) };
      });
  return out.filter((i) => i.title && i.url);
}

const attr = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((x) => x !== undefined);

/** Links on a page whose address matches `pattern` (a regular expression). Short titles are mostly menus, so news pages skip them. */
export function extractLinks(html, base, pattern, minTitle = 12) {
  if (!pattern) throw new Error('page sources need a linkPattern');
  const re = new RegExp(pattern);
  const seen = new Map();
  for (const [, tag, inner] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const url = cleanUrl(attr(tag, 'href'), base);
    const title = plain(inner);
    if (!url || !re.test(url) || title.length < minTitle) continue;
    if (!seen.has(url)) seen.set(url, { title: title.slice(0, 200), url, date: undefined });
  }
  return [...seen.values()];
}

/** Feeds a page advertises in its <head>. */
export const findFeeds = (html, base) =>
  [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /application\/(rss|atom)\+xml/i.test(attr(t, 'type') ?? '')).map((t) => cleanUrl(attr(t, 'href'), base)).filter(Boolean);
