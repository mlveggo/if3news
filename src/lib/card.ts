// Shared parts of the pictures drawn at build time: the share pictures and the Instagram pictures.
import { readFile } from 'node:fs/promises';
import satori from 'satori';

const dir = 'node_modules/@fontsource/archivo/files';
const fonts = await Promise.all(['latin', 'latin-ext'].map(async (set) => ({ name: set === 'latin' ? 'Archivo' : 'Archivo Ext', data: await readFile(`${dir}/archivo-${set}-800-normal.woff`), weight: 800 as const })));

export const el = (style: object, children?: unknown) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

export const img = (src: string, width: number, height: number) => ({ type: 'img', props: { src, width, height } });

/** The coloured weight plates of the site's logo. */
export const plates = (width: number, height: number, gap: number, borderRadius: number) =>
  el({ gap }, ['#1b5fc1', '#1d7d4a', '#c4202f', '#f2b90c', '#f6f8f9', '#6b3f98'].map((background) => el({ background, width, height, borderRadius })));

/** A yellow card filling the whole picture. */
export const page = (width: number, height: number, padding: number, children: unknown) =>
  el({ boxSizing: 'border-box', width, height, background: '#ffd60a', color: '#0d0d0e', padding, flexDirection: 'column', justifyContent: 'space-between', fontFamily: 'Archivo, Archivo Ext' }, children);

/** Leave out the height to get a picture as tall as its content. */
export const draw = (card: unknown, width: number, height?: number) => satori(card as never, { width, ...(height && { height }), fonts } as never);
