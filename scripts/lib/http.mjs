export const AGENT = 'IF3GlobalNewsBot';
const UA = `${AGENT}/0.1 (+https://github.com/Mlveggo/if3news)`;
const MAX = 6_000_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Longest matching rule wins; Allow wins a tie (RFC 9309). */
export function robotsAllows(txt, path, agent = AGENT) {
  const groups = [];
  let g, lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (!lastWasAgent) groups.push((g = { agents: [], rules: [] }));
      g.agents.push(m[2].toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (g && (key === 'allow' || key === 'disallow') && m[2]) g.rules.push({ allow: key === 'allow', path: m[2] });
    }
  }
  const me = agent.toLowerCase();
  const mine = groups.filter((x) => x.agents.includes(me));
  const rules = (mine.length ? mine : groups.filter((x) => x.agents.includes('*'))).flatMap((x) => x.rules);
  let best = { len: -1, allow: true };
  for (const r of rules) {
    const end = r.path.endsWith('$');
    const re = new RegExp('^' + r.path.replace(/\$$/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*') + (end ? '$' : ''));
    if (re.test(path) && (r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { len: r.path.length, allow: r.allow };
  }
  return best.allow;
}

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml, application/atom+xml, text/html;q=0.9, */*;q=0.5' }, signal: AbortSignal.timeout(20_000) });
  let size = 0;
  const parts = [];
  for await (const c of res.body ?? []) {
    if ((size += c.length) > MAX) throw new Error('response is larger than 6 MB');
    parts.push(c);
  }
  return { status: res.status, url: res.url, text: Buffer.concat(parts).toString('utf8') };
}

const robots = new Map(), last = new Map();

/** Fetch one page politely: robots.txt first, at most one request per host every `gap` ms. */
export async function politeGet(url, { gap = 3000 } = {}) {
  const u = new URL(url);
  const wait = async () => {
    const t = (last.get(u.host) ?? 0) + gap - Date.now();
    if (t > 0) await sleep(t);
    last.set(u.host, Date.now());
  };
  if (!robots.has(u.origin)) {
    await wait();
    const r = await get(u.origin + '/robots.txt');
    // 4xx means no rules; a server error means "assume disallowed".
    if (r.status >= 500) throw new Error(`robots.txt returned ${r.status}, skipping this site for now`);
    robots.set(u.origin, r.status < 300 ? r.text : '');
  }
  if (!robotsAllows(robots.get(u.origin), u.pathname + u.search)) throw new Error('robots.txt does not allow this address');
  await wait();
  const r = await get(url);
  if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
  return r;
}
