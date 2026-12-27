import { getCollection } from 'astro:content';
import { getArticles, getResults } from '../lib/data';
import { categoryName, regionName, u } from '../lib/site';
import type { Doc } from '../lib/search';

export async function GET() {
  const docs: Doc[] = [
    ...(await getArticles()).map(({ id, body, data: a }) => ({ kind: 'Story', title: a.title, text: a.summary, more: [a.country, regionName(a.region), a.organization, a.sourceName, categoryName(a.category), body?.slice(0, 3000)].join(' '), url: u(`/news/${id}/`) })),
    ...(await getCollection('federations')).map(({ id, data: f }) => ({ kind: 'Federation', title: f.name, text: `National federation, ${f.country}`, more: [f.shortName, regionName(f.region)].join(' '), url: u(`/federations/${id}/`) })),
    ...(await getCollection('events')).map(({ id, data: e }) => ({ kind: 'Competition', title: e.name, text: [e.city, e.country, e.year].filter(Boolean).join(', '), more: e.groups.join(' '), url: u(`/calendar/#${id}`) })),
    ...(await getCollection('athletes')).map(({ id, data: a }) => ({ kind: 'Athlete', title: a.name, text: a.country, more: '', url: u(`/athletes/${id}/`) })),
    ...(await getResults()).map(({ data: r }) => ({ kind: 'Result', title: `${r.competition} ${r.year}`, text: [r.division, r.gender, r.ageCategory].filter(Boolean).join(', '), more: r.podium.map((p) => `${p.name} ${p.country}`).join(' '), url: u('/results/') })),
  ];
  return new Response(JSON.stringify(docs), { headers: { 'Content-Type': 'application/json' } });
}
