import sharp from 'sharp';
import { draw, el, page, plates } from '../../lib/card';
import { getArticles } from '../../lib/data';
import { ORIGINS, SITE } from '../../lib/site';

export async function getStaticPaths() {
  return [
    { params: { slug: 'default' }, props: { title: SITE.tagline, label: 'Independent functional fitness news' } },
    ...(await getArticles()).map((a) => ({ params: { slug: a.id }, props: { title: a.data.title, label: ORIGINS[a.data.origin].name } })),
  ];
}

export async function GET({ props }: { props: { title: string; label: string } }) {
  const card = page(1200, 630, 64, [
    el({ fontSize: 34, }, props.label),
    el({ fontSize: props.title.length > 80 ? 60 : 76, lineHeight: 1.05, letterSpacing: -2 }, props.title),
    el({ justifyContent: 'space-between', alignItems: 'center' }, [el({ fontSize: 38 }, SITE.name), plates(26, 84, 6, 5)]),
  ]);
  const svg = await draw(card, 1200, 630);
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).png({ palette: true }).toBuffer()), { headers: { 'Content-Type': 'image/png' } });
}
