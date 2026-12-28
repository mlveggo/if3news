# IF3 Global News

Independent news on international functional fitness. Not affiliated with or endorsed by IF3.

**Read the site: [mlveggo.github.io/if3news](https://mlveggo.github.io/if3news/)**

Built with [Astro](https://astro.build) as a static site, hosted on GitHub Pages, edited through GitHub issues and pull requests.

## Publish the site

1. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Open **Actions > Build and deploy site > Run workflow**.
3. The site appears at `https://mlveggo.github.io/if3news/`.

After that, every change to `main` is tested and published automatically.

Also turn on **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests**. Without it, approved stories wait on a branch and you get a link to open the pull request yourself.

## Daily editing

**Every morning** at 09:30 Swedish time, a scheduled Claude task reads the open news issues, both collected news and what people send in. It checks each one against its source, writes the stories in English and opens one pull request with all of them.

1. Read the pull request. It says what to look at, what it left out and why.
2. Merge it to publish. The issues it covers are closed at the same time.

To drop a story, delete its file in the pull request before you merge, and close its issue. If you close the whole pull request, its stories are not suggested again unless you edit their issues. Do not add `approved` to an issue that is already in a pull request, or you get the story twice. To change the time or the instructions, or to pause it, open [the task on claude.ai](https://claude.ai/code/routines) with the account that made it.

The task can only open websites on a list. When you add a site to `data/sources.json`, also add its address under **Allowed domains** in the task’s cloud environment. If a site is missing there, the task does not write the story, and says which address it needs.

**One story right away, without waiting for the morning**

1. Open the issue. Check the source and edit the fields. Collected items need a summary in your own words.
2. Add the label `approved`.
3. A pull request with the finished story appears. Read it and merge to publish.

If something is missing, a comment says what, and the label is removed so you can try again.

**A story of your own:** add a file in `content/articles/`, copying an existing one. Set `lead: true` on the story that should top the homepage. The newest one wins, and it steps down once there is news more than three weeks newer.

**Data:** edit the files in `data/`. The build or `npm test` stops with an explanation if a rule is broken.

| File | Rule |
| --- | --- |
| `federations.json` | `membership` can be `verified` or `former` only with a `membershipSource`. See below for `numbers` |
| `events.json` | A date or place needs a `source`. If the exact date is not set, use `"status": "awaiting"`, with `expected` for a rough period such as "November 2027" |
| `results.json` | Every podium needs a `source`. No age groups under 18. Spell a name the same way every time, or its medals are not added together. Set `federation` only on senior national championships, to show them on the federation’s page |
| `leaderboards.json` | Links to results we cannot copy. `on` says where they are, `foundOn` is the page that lists them. Add `only` if the page has just women, men or teams |
| `media.json` | The Watch page. Each video or episode needs a YouTube, Spotify or Apple Podcasts link and one line in our own words. A person’s role needs an official page as `proof` |
| `sources.json` | Websites to collect news from, see [below](#automatic-news-collection) |
| `results-pages.json` | Official pages to check for new results, see [below](#daily-check-for-new-results) |

A source is `{ "name": "...", "url": "https://...", "checkedOn": "2027-01-15" }`. Field lists are in `src/content.config.ts`, for `media.json` in `src/lib/media.ts` and for `leaderboards.json` in `src/lib/results.ts`. Complete examples are in `demo/`, except for `leaderboards.json`.

**Club and member numbers:** `numbers` in `federations.json` can hold `clubs`, `members` (people counted through their clubs) and `individuals` (people who are members of the federation itself).

- Each needs a `count`, a `source` and the source’s own words in `says`. Never estimate.
- `asOf` is the source’s own year or day. Leave it out if the source gives none.
- Set `"counted": true` if we counted the federation’s club list ourselves.
- If the number includes other sports, say which in `covers`. It is then marked and left out of the totals. If it is mostly other sports, leave it out.

## Automatic news collection

1. Run **Actions > Check a news source** with a website address. It reports feeds, social links and news links.
2. Add the site to `data/sources.json` with `"enabled": true`. Use `"type": "rss"` with a feed address, or `"type": "page"` with a `linkPattern` (a regular expression matching the site's news links). If those are short links that lead on to another address, add `"resolveLinks": true`.
3. **Collect news** runs every six hours and opens one issue per new item.

The collector obeys robots.txt, waits between requests and stores only headline, link and date. It never publishes. Read a site's terms before enabling it.

## Daily check for new results

**Check for new results** looks at the official pages in `data/results-pages.json` every morning. It opens one issue per page that has something new, with the label `data`. It never changes the results itself.

1. Open the issue and compare the page with `data/results.json`.
2. Add what is missing, then close the issue. The same lines are not reported again.

The issue says how many lines, links or articles are new and where to look. It repeats no headlines, links or names, because some pages list athletes under 18.

**To add a page:** give it an `id`, `name` and `url`, and one way to recognise results: `lines` (text on the page), `links` (addresses) or `feed` (title and text of the articles in an RSS feed). Each is a regular expression. Then run `npm run check:results -- --save`, so that what is already there does not count as new.

## Work on the code

Needs Node 22.23.4 or later.

```bash
npm install
npm run dev            # the real site
npm run dev:demo       # full design with invented sample content
npm test
npm run typecheck
npm run build && npm run check:site
npm run collect        # shows what would be collected, changes nothing
npm run check:results  # shows which results pages have something new, changes nothing
```

```text
content/articles/   stories (Markdown)
data/               federations, events, results, videos and podcasts, news sources
demo/               invented sample content, never published
public/images/      photos you have permission to use
scripts/            collector, results check, approval, site checks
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
