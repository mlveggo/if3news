import { getEvents } from '../lib/data';
import { toIcs } from '../lib/ics';
import { SITE } from '../lib/site';

export async function GET() {
  const { upcoming, past } = await getEvents();
  const events = [...past, ...upcoming].map(({ id, data: e }) => ({ id, name: e.name, start: e.start!, end: e.end, status: e.status, place: [e.venue, e.city, e.country].filter(Boolean).join(', '), url: e.website ?? e.source?.url }));
  return new Response(toIcs(events, SITE.name, new Date()), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
}
