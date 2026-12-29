type IcsEvent = { id: string; name: string; start: Date; end?: Date; status: string; place: string; url?: string };
const esc = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '');

/** RFC 5545 lines are at most 75 bytes; continuation lines start with a space. */
function fold(line: string) {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' '; }
    cur += ch;
  }
  return [...out, cur].join('\r\n');
}

export function toIcs(events: IcsEvent[], name: string, stamp: Date) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IF3 News//Calendar//EN', `X-WR-CALNAME:${esc(name)}`];
  // The ids keep the old name of the site. New ones would show every event twice in calendars that already have them.
  for (const e of events) {
    const after = new Date(+(e.end ?? e.start) + 864e5); // DTEND is exclusive
    const status = { confirmed: 'CONFIRMED', cancelled: 'CANCELLED' }[e.status] ?? 'TENTATIVE';
    lines.push('BEGIN:VEVENT', `UID:${e.id}@if3-global-news`, `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${ymd(e.start)}`, `DTEND;VALUE=DATE:${ymd(after)}`, `SUMMARY:${esc(e.status === 'provisional' ? `${e.name} (provisional)` : e.name)}`, `STATUS:${status}`);
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
