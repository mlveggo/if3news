// The picture that scripts/instagram.mjs posts. 4:5 is the tallest shape Instagram's API takes, and it takes only JPEG.
import sharp from 'sharp';
import { draw, el, page, plates } from '../../lib/card';
import { getArticles } from '../../lib/data';
import { isRecent, label } from '../../lib/instagram';
import { SITE } from '../../lib/site';

const WIDTH = 1080, HEIGHT = 1350, PADDING = 80, INNER = WIDTH - 2 * PADDING, TEXT_HEIGHT = 900;

type Props = { title: string; summary: string; label: string };

export async function getStaticPaths() {
  return (await getArticles())
    .filter((a) => isRecent(a.data.date))
    .map((a) => ({ params: { slug: a.id }, props: { title: a.data.title, summary: a.data.summary, label: label(a.data) } satisfies Props }));
}

/** Headline and summary, with the largest headline that leaves room for both and breaks no word. */
async function text({ title, summary }: Props) {
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  let block;
  for (const fontSize of [108, 96, 88, 80, 72, 64, 56]) {
    block = el({ width: INNER, flexDirection: 'column', gap: 40, fontFamily: 'Archivo, Archivo Ext' }, [el({ fontSize, lineHeight: 1.02, letterSpacing: -3, wordBreak: 'break-word' }, title), el({ fontSize: 40, lineHeight: 1.3 }, summary)]);
    if (longest * fontSize * 0.65 > INNER) continue;
    const height = Number((await draw(block, INNER)).match(/height="([\d.]+)"/)?.[1]);
    if (height <= TEXT_HEIGHT) break;
  }
  return block;
}

export async function GET({ props }: { props: Props }) {
  const card = page(WIDTH, HEIGHT, PADDING, [
    el({ fontSize: 34 }, props.label),
    await text(props),
    el({ justifyContent: 'space-between', alignItems: 'center' }, [el({ flexDirection: 'column', gap: 6 }, [el({ fontSize: 40 }, SITE.name), el({ fontSize: 28 }, 'Independent. Not run by IF3.')]), plates(32, 104, 8, 6)]),
  ]);
  const svg = await draw(card, WIDTH, HEIGHT);
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).flatten({ background: '#ffd60a' }).jpeg({ quality: 90 }).toBuffer()), { headers: { 'Content-Type': 'image/jpeg' } });
}
