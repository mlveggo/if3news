import { readFile } from 'node:fs/promises';
import satori from 'satori';
import sharp from 'sharp';
import { getArticles } from '../../lib/data';
import { ORIGINS, SITE } from '../../lib/site';

const dir = 'node_modules/@fontsource/archivo/files';
const fonts = await Promise.all(['latin', 'latin-ext'].map(async (set) => ({ name: set === 'latin' ? 'Archivo' : 'Archivo Ext', data: await readFile(`${dir}/archivo-${set}-800-normal.woff`), weight: 800 as const })));

export async function getStaticPaths() {
  return [
    { params: { slug: 'default' }, props: { title: SITE.tagline, label: 'Independent functional fitness news' } },
    ...(await getArticles()).map((a) => ({ params: { slug: a.id }, props: { title: a.data.title, label: ORIGINS[a.data.origin].name } })),
  ];
}

const el = (style: object, children?: unknown) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

export async function GET({ props }: { props: { title: string; label: string } }) {
  const plates = ['#1b5fc1', '#1d7d4a', '#c4202f', '#f2b90c', '#f6f8f9', '#8a5cb8'];
  const card = el({ boxSizing: 'border-box', width: 1200, height: 630, background: '#10283c', color: '#fff', padding: 64, flexDirection: 'column', justifyContent: 'space-between', fontFamily: 'Archivo, Archivo Ext' }, [
    el({ fontSize: 34, color: '#c3d0da' }, props.label),
    el({ fontSize: props.title.length > 80 ? 60 : 76, lineHeight: 1.05, letterSpacing: -2 }, props.title),
    el({ justifyContent: 'space-between', alignItems: 'center' }, [el({ fontSize: 38 }, SITE.name), el({ gap: 6 }, plates.map((background) => el({ background, width: 26, height: 84, borderRadius: 5 })))]),
  ]);
  const svg = await satori(card as never, { width: 1200, height: 630, fonts });
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).png({ palette: true }).toBuffer()), { headers: { 'Content-Type': 'image/png' } });
}
