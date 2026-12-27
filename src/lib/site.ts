export const SITE = {
  name: 'IF3 Global News',
  /** Shown under the icon on a phone's home screen, where long names are cut off. */
  shortName: 'IF3 News',
  tagline: 'One place for the global functional fitness community.',
  description:
    'Independent news on international functional fitness: championships, national federations, results, athletes and where to watch.',
  repo: 'https://github.com/Mlveggo/if3news',
  // Optional. A form service or backend URL that accepts a normal form POST.
  submitEndpoint: import.meta.env.PUBLIC_SUBMIT_ENDPOINT as string | undefined,
  // Optional. A public editorial address, shown on the About and Submit pages.
  email: import.meta.env.PUBLIC_CONTACT_EMAIL as string | undefined,
  // Optional. A GoatCounter endpoint (cookie-free analytics), e.g. https://CODE.goatcounter.com/count
  goatcounter: import.meta.env.PUBLIC_GOATCOUNTER as string | undefined,
  demo: import.meta.env.DEMO === '1' || process.env.DEMO === '1',
};

export const issueUrl = (template: string) => `${SITE.repo}/issues/new?template=${template}`;

/** Site-relative link that respects the GitHub Pages base path. */
export const u = (path = '/') => import.meta.env.BASE_URL.replace(/\/$/, '') + path;

export const REGIONS = [
  { id: 'europe', name: 'Europe' },
  { id: 'africa', name: 'Africa' },
  { id: 'asia', name: 'Asia' },
  { id: 'north-america', name: 'North America' },
  { id: 'south-america', name: 'South America' },
  { id: 'oceania', name: 'Oceania' },
] as const;
export const regionName = (id: string) => REGIONS.find((r) => r.id === id)?.name ?? 'Global';

export const CATEGORIES = [
  { id: 'if3-international', name: 'IF3 International', about: 'Decisions, rules and announcements from the international federation.' },
  { id: 'national-federations', name: 'National Federations', about: 'What national federations are deciding, organising and announcing.' },
  { id: 'world-championships', name: 'World Championships', about: 'Previews, selections, reports and results from the World Championships.' },
  { id: 'european-championships', name: 'European Championships', about: 'Previews, selections, reports and results from the European Championships.' },
  { id: 'national-championships', name: 'National Championships', about: 'National titles and qualifiers, country by country.' },
  { id: 'athletes', name: 'Athletes', about: 'Team selections, athlete stories and profiles.' },
  { id: 'media-streaming', name: 'Media & Streaming', about: 'Where to watch: livestreams, highlights and coverage.' },
  { id: 'interviews-features', name: 'Interviews & Features', about: 'Longer reads and conversations with people in the sport.' },
] as const;
export const categoryName = (id: string) => CATEGORIES.find((c) => c.id === id)?.name ?? id;

/** Who is speaking. Shown on every article so readers never mistake one for another. */
export const ORIGINS = {
  'official-if3': { name: 'Official IF3 announcement', note: 'This reports an announcement made by IF3. IF3 Global News is independent and is not run by IF3.' },
  federation: { name: 'National federation announcement', note: 'This reports an announcement made by a national federation.' },
  organizer: { name: 'Organizer announcement', note: 'This reports an announcement made by a competition organizer.' },
  independent: { name: 'Independent journalism', note: 'This is our own reporting. It is not an official announcement from any federation.' },
  aggregated: { name: 'News summary', note: 'This is our short summary of someone else’s reporting. Read the original for the full story.' },
  notice: { name: 'From the editors', note: 'This is a note about IF3 Global News itself.' },
} as const;
export type Origin = keyof typeof ORIGINS;

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o });
export const longDate = (d: Date) => fmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(d);
/** Day, month and, for other years, the year: the date block in the news list. */
export const shortDay = (d: Date) => ({
  day: d.getUTCDate(), month: fmt({ month: 'short' }).format(d),
  year: d.getUTCFullYear() === new Date().getUTCFullYear() ? undefined : d.getUTCFullYear(),
});
export const PAGE_SIZE = 24;
export const isoDate = (d: Date) => d.toISOString().slice(0, 10);
export const dateRange = (a: Date, b?: Date) =>
  b && +b !== +a ? fmt({ day: 'numeric', month: 'short', year: 'numeric' }).formatRange(a, b) : fmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(a);
