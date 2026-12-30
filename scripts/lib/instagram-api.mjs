/**
 * Meta has two kinds of keys, and each works at its own address. Apps made since late 2026 only get
 * "Unified Login". Keys from the older "Instagram Login" start with IG and last 60 days.
 */
export const isOlderKind = (key) => key.startsWith('IG');
export const address = (key) => `https://graph.${isOlderKind(key) ? 'instagram' : 'facebook'}.com/v27.0`;
const pause = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000 * Number(process.env.WAIT_SCALE ?? 1)));

/** Instagram turned down one story, because of its picture or text. Any other error would hit the next story too. */
export class Refused extends Error {}
/** The fault can be in this story or at Instagram. */
class Unsure extends Refused {}
/** Error codes for the key and what it may do, for too many calls or posts, and for a closed account. From Meta's lists, December 2026. */
const hitsEveryStory = (code) => !code || [3, 10, 102, 190, 4, 17, 32, 341, 368, 613, 9, 25].includes(code) || (code >= 200 && code < 300) || (code >= 80000 && code < 80100);
/** Signs that Instagram itself is down. Meta's list has some of these for a single picture too. */
const maybeDown = (status, { code, is_transient: passing } = {}) => status >= 500 || passing === true || [1, 2, -1].includes(Number(code));

/**
 * Meta's official API for one Instagram account.
 * The key is sent in a header, never in an address, and is taken out of every error message:
 * both Node and Meta can repeat a key they do not like.
 */
export function instagram(key) {
  if (!/^[\x21-\x7e]+$/.test(key)) throw new Error('The secret INSTAGRAM_TOKEN has a space or line break in it, or a character that no key has. Save it again.');
  const api = process.env.INSTAGRAM_API_URL ?? address(key);
  const clean = (s) => String(s).replaceAll(key, '***').replace(/\w{40,}/g, '***').replace(/\s+/g, ' ');
  let doubts = 0;

  async function call(path, body) {
    let res, data;
    try {
      res = await fetch(api + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(60_000) });
      data = await res.json();
    } catch (e) {
      throw new Error(`Instagram gave no usable answer (${clean(e.name)}${res ? `, HTTP ${res.status}` : ''})`);
    }
    if (res.ok && !data.error) return data;
    const { error_subcode: sub, message, error_user_msg: more } = data.error ?? {}, code = Number(data.error?.code);
    throw new (hitsEveryStory(code) ? Error : maybeDown(res.status, data.error) ? Unsure : Refused)(code === 190
      ? 'The Instagram key has expired or been withdrawn. Make a new one and save it as the secret INSTAGRAM_TOKEN. The README says how.'
      : `Instagram said no: ${clean(more || message || `HTTP ${res.status}`)} (code ${code || '?'}${sub ? `/${Number(sub)}` : ''})`);
  }
  const id = (x) => { if (!/^\d+$/.test(x?.id ?? '')) throw new Error('Instagram answered without an id'); return x.id; };

  return {
    /** The account the key belongs to: { id, username }. */
    async account() {
      if (isOlderKind(key)) {
        const answer = await call('/me?fields=user_id,username');
        const me = answer.data?.[0] ?? answer;
        return { id: id({ id: String(me.user_id ?? '') }), username: String(me.username ?? '?') };
      }
      const { data = [] } = await call('/me/assigned_instagram_accounts?fields=id,username');
      // Never guess which account to post to. The log is public, so it does not name the others.
      if (data.length !== 1) throw new Error(`The Instagram key must reach exactly one account, but it reaches ${data.length}. Make a new key and choose only the account of this site.`);
      return { id: id(data[0]), username: String(data[0].username ?? '?') };
    },
    /** Captions of the newest posts. Meta's reference says that these keys may not get them, so expect an empty list. */
    captions: async (account) => ((await call(`/${account}/media?fields=caption&limit=50`)).data ?? []).map((m) => m.caption ?? ''),
    /** Hands over picture and text. Nothing is public yet. Returns once Instagram has fetched the picture. Throws Refused if the fault is in this story. */
    async prepare(account, post) {
      try {
        const container = id(await call(`/${account}/media`, post));
        // Meta asks for at most one check a minute for five minutes. Pictures are usually ready at once.
        for (const wait of [0, 5, 60, 60, 60, 60, 60]) {
          await pause(wait);
          const status = await this.status(container);
          if (status === 'FINISHED') return container;
          if (!status) throw new Error('Instagram answered without a status');
          if (status !== 'IN_PROGRESS') throw new Refused(`Instagram could not use the picture (${clean(status)})`);
        }
        throw new Unsure('Instagram was still working on the picture after five minutes');
      } catch (e) {
        // The second story in a run with such a fault means that it is Instagram, so the run stops there.
        // Only stories count, not the captions and addresses that the run can do without.
        if (e instanceof Unsure && ++doubts > 1) throw new Error(e.message);
        throw e;
      }
    },
    status: async (container) => (await call(`/${container}?fields=status_code`)).status_code,
    publish: async (account, container) => id(await call(`/${account}/media_publish`, { creation_id: container })),
    address: async (post) => (await call(`/${post}?fields=permalink`)).permalink,
  };
}
