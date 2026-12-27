# IF3 Global News

Independent news on international functional fitness. Not affiliated with or endorsed by IF3.

Built with [Astro](https://astro.build) as a static site, hosted on GitHub Pages, edited through GitHub issues and pull requests.

## Publish the site

1. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions > Build and deploy site > Run workflow**.
3. The site appears at `https://mlveggo.github.io/if3news/`.

After that, every change to `main` is tested and published automatically.

Also turn on **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests**. Without it, approved stories wait on a branch and you get a link to open the pull request yourself.

## Daily editing

**A submission or collected story**

1. Open the issue. Check the source and edit the fields. Collected items need a summary in your own words.
2. Add the label `approved`.
3. A pull request with the finished story appears. Read it and merge to publish.

If something is missing, a comment says what, and the label is removed so you can try again.

**A story of your own:** add a file in `content/articles/`, copying an existing one. Set `lead: true` on the story that should top the homepage. The newest one wins, and it steps down once there is news more than three weeks newer.

**Data:** edit the files in `data/`. The build stops with an explanation if a rule is broken.

| File | Rule |
| --- | --- |
| `federations.json` | `membership` can be `verified` or `former` only with a `membershipSource` |
| `events.json` | A date or place needs a `source`. If the exact date is not set, use `"status": "awaiting"`, with `expected` for a rough period such as "November 2027" |
| `results.json` | Every podium needs a `source` |
| `athletes.json` | Every profile needs a `source`. No athletes under 18 |

A source is `{ "name": "...", "url": "https://...", "checkedOn": "2027-01-15" }`. Field lists are in `src/content.config.ts`, and complete examples are in `demo/`.

## Automatic news collection

1. Run **Actions > Check a news source** with a website address. It reports feeds, social links and news links.
2. Add the site to `data/sources.json` with `"enabled": true`. Use `"type": "rss"` with a feed address, or `"type": "page"` with a `linkPattern` (a regular expression matching the site's news links).
3. **Collect news** runs every six hours and opens one issue per new item.

The collector obeys robots.txt, waits between requests and stores only headline, link and date. It never publishes. Read a site's terms before enabling it.

## Work on the code

Needs Node 22.23.4 or later.

```bash
npm install
npm run dev         # the real site
npm run dev:demo    # full design with invented sample content
npm test
npm run typecheck
npm run build && npm run check:site
npm run collect     # shows what would be collected, changes nothing
```

```text
content/articles/   stories (Markdown)
data/               federations, events, results, athletes, news sources
demo/               invented sample content, never published
public/images/      photos you have permission to use
scripts/            collector, approval, site checks
src/                pages, components, styles
tests/              automated tests
.github/            workflows and submission forms
docs/               architecture and roadmap
```

## Settings

Optional repository variables, under **Settings > Secrets and variables > Actions > Variables**:

| Variable | Use |
| --- | --- |
| `SITE_URL`, `BASE_PATH` | Custom domain, for example `https://example.org` and `/` |
| `PUBLIC_CONTACT_EMAIL` | Editorial address shown on the site |
| `PUBLIC_SUBMIT_ENDPOINT` | Form service address. Replaces the GitHub link with a private form |
| `PUBLIC_GOATCOUNTER` | GoatCounter address for cookie-free statistics |
