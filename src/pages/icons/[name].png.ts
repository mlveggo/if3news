import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Every home-screen icon is drawn from the favicon, so there is one mark to change.
const ICONS = { 'icon-192': [192, 1], 'icon-512': [512, 1], 'maskable-512': [512, 0.72], 'apple-touch-icon': [180, 0.86] } as const;
export const getStaticPaths = () => Object.keys(ICONS).map((name) => ({ params: { name } }));

export async function GET({ params }: { params: { name: keyof typeof ICONS } }) {
  const [size, scale] = ICONS[params.name];
  const inner = Math.round(size * scale), edge = Math.floor((size - inner) / 2);
  const mark = await sharp(await readFile('public/favicon.svg'), { density: 600 }).resize(inner, inner).png().toBuffer();
  const png = await sharp({ create: { width: size, height: size, channels: 3, background: '#ffd60a' } }).composite([{ input: mark, left: edge, top: edge }]).png({ palette: true }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
}
