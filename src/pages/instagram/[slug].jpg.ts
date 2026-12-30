// The picture that scripts/instagram.mjs posts. 4:5 is the tallest shape Instagram's API takes, and it takes only JPEG.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import media from '../../../data/media.json';
import sources from '../../../data/sources.json';
import { parseFeed } from '../../../scripts/lib/feeds.mjs';
import { politeGet } from '../../../scripts/lib/http.mjs';
import { draw, el, img, page, plates } from '../../lib/card';
import { getArticles } from '../../lib/data';
import { label, short, whyNot } from '../../lib/instagram';
import { describe, parseMedia } from '../../lib/media';
import { SITE, u } from '../../lib/site';

const WIDTH = 1080, HEIGHT = 1350, PADDING = 80, INNER = WIDTH - 2 * PADDING, TEXT_HEIGHT = 900;

const COVER = 270, PLAY = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 24"><path d="M0 0v24l20-12z" fill="#ffd60a"/></svg>')}`;

type Media = { kind: string; show: string; about: string; url?: string };
type Props = { title: string; summary: string; label: string; media?: Media };

const { shows } = parseMedia(media);

export async function getStaticPaths() {
  return (await getArticles())
    .filter((a) => !whyNot(a.data))
    .map((a) => ({ params: { slug: a.id }, props: { title: a.data.title, summary: a.data.summary, label: label(a.data), media: a.data.media && about(a.data.sourceName, a.data.media, a.data.sourceUrl) } satisfies Props }));
}

function about(show: string, m: Parameters<typeof describe>[0], url?: string): Media {
  const [kind, ...rest] = describe(m).split(/ (?=in )|, /);
  return { kind, show, about: rest.join(', ').replace(/^./, (c) => c.toUpperCase()), url };
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The episode's own picture from the show's feed if there is one, otherwise the show's cover. Nothing without a yes from the show. */
async function picture({ show, url }: Media) {
  const cover = shows.find((s) => same(s.name, show))?.cover;
  if (!cover) return;
  const square = (file: Buffer) => sharp(file).resize(COVER * 2, COVER * 2).png().toBuffer();
  const feed = cover.episodes && sources.find((s) => s.type === 'podcast' && same(s.name, show))?.url;
  if (feed) {
    try {
      const { text, url: base } = await politeGet(feed);
      const image = parseFeed(text, base, true).find((i: { url: string; image?: string }) => i.url === url)?.image;
      if (image) return await square(Buffer.from(await (await fetch(image, { signal: AbortSignal.timeout(20_000) })).arrayBuffer()));
    } catch (e) {
      console.warn(`Used the cover of ${show}, because the picture of the episode could not be fetched: ${(e as Error).message}`);
    }
  }
  return square(await readFile(`public${cover.src}`));
}

/** What kind of media it is, the show and its length, next to the show's cover if we may use it. */
async function heading(m: Media) {
  const { kind, show, about } = m, file = await picture(m);
  return el({ gap: 36, alignItems: 'center' }, [
    ...(file ? [img(`data:image/png;base64,${file.toString('base64')}`, COVER, COVER)] : []),
    el({ flexDirection: 'column', alignItems: 'flex-start', gap: 16, width: INNER - (file ? COVER + 36 : 0) }, [
      el({ background: '#0d0d0e', color: '#ffd60a', padding: '12px 24px', gap: 16, alignItems: 'center', fontSize: 36 }, [img(PLAY, 25, 30), kind]),
      el({ fontSize: 48, lineHeight: 1.1 }, show),
      el({ fontSize: 34 }, about),
    ]),
  ]);
}

/** Headline and summary, with the largest headline that leaves room for both and breaks no word. */
async function text({ title, summary, media }: Props) {
  const top = media ? [await heading(media)] : [];
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  let block;
  for (const fontSize of [108, 96, 88, 80, 72, 64, 56]) {
    block = el({ width: INNER, flexDirection: 'column', gap: 40, fontFamily: 'Archivo, Archivo Ext' }, [...top, el({ fontSize, lineHeight: 1.02, letterSpacing: -3, wordBreak: 'break-word' }, title), el({ fontSize: 40, lineHeight: 1.3 }, summary)]);
    if (longest * fontSize * 0.65 > INNER) continue;
    const height = Number((await draw(block, INNER)).match(/height="([\d.]+)"/)?.[1]);
    if (height <= TEXT_HEIGHT) break;
  }
  return block;
}

export async function GET({ props, site }: { props: Props; site: URL }) {
  const card = page(WIDTH, HEIGHT, PADDING, [
    el({ fontSize: 34 }, props.label),
    await text(props),
    el({ justifyContent: 'space-between', alignItems: 'center' }, [el({ flexDirection: 'column', gap: 6 }, [el({ fontSize: 40 }, `${SITE.name} · ${short(new URL(u('/'), site))}`), el({ fontSize: 28 }, 'Independent. Not run by IF3.')]), plates(32, 104, 8, 6)]),
  ]);
  const svg = await draw(card, WIDTH, HEIGHT);
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).flatten({ background: '#ffd60a' }).jpeg({ quality: 90 }).toBuffer()), { headers: { 'Content-Type': 'image/jpeg' } });
}
