import { getCollection, type CollectionEntry } from 'astro:content';
import rulesFile from '../../data/rules.json';
import { history } from '../../scripts/lib/story-history.mjs';
import { latestFirst, published, type Published } from './published';
import { parseRules } from './rules';
import { SITE } from './site';

export type Article = CollectionEntry<'articles'> & { published: Published };
export type Event = CollectionEntry<'events'>;

/** IF3's own documents, which we link to. The design preview shows none, because the rest of it is invented. */
export const rules = SITE.demo ? [] : parseRules(rulesFile);

export const today = () => new Date(new Date().toISOString().slice(0, 10));

let files: ReturnType<typeof history> | undefined;
/** When a story came to the main branch. A story that is not in Git yet is being written now. */
function merged(id: string) {
  if (SITE.demo) return undefined;
  try {
    files ??= history(`${process.cwd()}/content/articles`);
  } catch (e) {
    console.warn(`Stories go by the date of their source. ${(e as Error).message}`);
    files = {};
  }
  if (!Object.keys(files).length) return undefined;
  const file = files[`${id}.md`];
  // The first name counts, so a renamed story does not come back to the top.
  return file ? file.names[0][1] : Date.now();
}

/** Latest on the site first. data.date is the date of the source, and published is when the story came out here. */
export const getArticles = async (): Promise<Article[]> =>
  (await getCollection('articles', (a) => !a.data.draft)).map((a) => ({ ...a, published: published(a.data.date, merged(a.id)) })).sort(latestFirst);

/** The date of the source, if a story came out here on a later day. Our own stories have no source with a date. */
export const sourceDate = ({ data: a, published: p }: Article) =>
  a.origin !== 'independent' && a.origin !== 'notice' && +p.day !== +a.date ? a.date : undefined;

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
