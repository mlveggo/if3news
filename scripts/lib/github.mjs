const api = process.env.GITHUB_API_URL ?? 'https://api.github.com';

/** One call to this repository's GitHub API, for example gh('/issues'). */
export async function gh(path, init = {}) {
  const res = await fetch(`${api}/repos/${process.env.GITHUB_REPOSITORY}${path}`, { ...init, headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' } });
  if (!res.ok) throw new Error(`GitHub API ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Every issue with this label, open and closed. */
export async function issuesWith(label) {
  const all = [];
  for (let page = 1; ; page++) {
    const issues = await gh(`/issues?labels=${label}&state=all&per_page=100&page=${page}`);
    all.push(...issues);
    if (issues.length < 100) return all;
  }
}

export const openIssue = (issue) => gh('/issues', { method: 'POST', body: JSON.stringify(issue) });
