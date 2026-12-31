import { getCollection, type CollectionEntry } from 'astro:content';
import rulesFile from '../../data/rules.json';
import { parseRules } from './rules';
import { SITE } from './site';

export type Article = CollectionEntry<'articles'>;
export type Event = CollectionEntry<'events'>;

/** IF3's own documents, which we link to. The design preview shows none, because the rest of it is invented. */
export const rules = SITE.demo ? [] : parseRules(rulesFile);

export const today = () => new Date(new Date().toISOString().slice(0, 10));

export const getArticles = async () =>
  (await getCollection('articles', (a) => !a.data.draft)).sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id));

export const getFederations = async () => (await getCollection('federations')).sort((a, b) => a.data.country.localeCompare(b.data.country));

/** Newest first. Within a year: World Championships before national ones, and the senior class before age groups. */
const tier = (r: CollectionEntry<'results'>) => (r.data.level === 'world' ? 0 : r.data.level === 'national' ? 2 : 1);
const aged = (r: CollectionEntry<'results'>) => (r.data.ageCategory === 'Senior' ? 0 : 1);
export const getResults = async () =>
  (await getCollection('results')).sort((a, b) => b.data.year - a.data.year || tier(a) - tier(b) || aged(a) - aged(b) || a.data.competition.localeCompare(b.data.competition));

export async function getEvents() {
  const all = await getCollection('events');
  const now = today();
  const last = (e: Event) => +(e.data.end ?? e.data.start ?? 0);
  const dated = all.filter((e) => e.data.start).sort((a, b) => +a.data.start! - +b.data.start!);
  return {
    upcoming: dated.filter((e) => last(e) >= +now),
    past: dated.filter((e) => last(e) < +now).reverse(),
    awaiting: all.filter((e) => e.data.status === 'awaiting').sort((a, b) => a.data.year - b.data.year),
  };
}
