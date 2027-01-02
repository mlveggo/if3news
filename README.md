# IF3 News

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

**Three times a day**, a scheduled Claude task reads new news issues. It checks each one against its source, writes the stories in English and opens one pull request with all of them. If there is nothing new, you get no pull request.

| Run | In winter | In summer | Reads |
| --- | --- | --- | --- |
| Morning | 08:30 | 09:30 | All open news issues, both collected news and what people send in |
| Afternoon | 14:30 | 15:30 | Only what the collector found in the last six hours |
| Evening | 20:30 | 21:30 | Only what the collector found in the last six hours |

The times are Swedish. They follow the collector, which does not change its clock in summer. A run that you start by hand reads all open news issues, unless you start it close to the afternoon or evening run.

1. Read the pull request. It says what to look at, what it left out and why.
2. Merge it to publish. The issues it covers are closed at the same time.

To drop a story, delete its file in the pull request before you merge, and close its issue. If you close the whole pull request, its stories are not suggested again unless you edit their issues. Do not add `approved` to an issue that is already in a pull request, or you get the story twice. To change the times or the instructions, or to pause it, open [the task on claude.ai](https://claude.ai/code/routines) with the account that made it.

The task can only open websites on a list. When you add a site to `data/sources.json`, also add its address under **Allowed domains** in the task’s cloud environment. If a site is missing there, the task does not write the story, and says which address it needs.

Podcast episodes have [rules of their own](docs/podcast-stories.md), which the task reads from `main`. Changing that file changes what the task does. For a podcast, the address to allow is the one of its feed. Stories built on independent news sites also have [rules](docs/outlet-stories.md), so that criticism is never written as fact.

**One story right away, without waiting for the next run**

1. Open the issue. Check the source and edit the fields. Collected items need a summary in your own words.
2. Add the label `approved`.
3. A pull request with the finished story appears. Read it and merge to publish.

If something is missing, a comment says what, and the label is removed so you can try again.

**A story of your own:** add a file in `content/articles/`, copying an existing one. `date` is the day the source published the news. The list goes by the day the story came out here, which the site reads from the Git history, and shows the date of the source next to it when the two differ. Set `lead: true` on the story that should top the homepage. The newest one wins, and it steps down once there is news more than three weeks newer.

**Data:** edit the files in `data/`. The build or `npm test` stops with an explanation if a rule is broken.

| File | Rule |
| --- | --- |
| `federations.json` | `membership` can be `verified` or `former` only with a `membershipSource`. See below for `numbers` |
| `events.json` | Only events that are run by IF3 or a national federation, or that one of them says it has sanctioned. A date or place needs a `source`. If the exact date is not set, use `"status": "awaiting"`, with `expected` for a rough period such as "November 2027". Put the event’s pages on Circle21 or Competition Corner in `listings`, each with a `label` and a `url`. Take dates from the federation or organizer, and never collect them from those services automatically, because their terms do not allow copying |
| `results.json` | Every podium needs a `source`. In junior classes, give only the name, country and place from the official results, and remove a name if the athlete or a parent asks. Spell a name the same way every time, or its medals are not added together. Set `federation` only on senior national championships, to show them on the federation’s page |
| `leaderboards.json` | Links to results we cannot copy. `on` says where they are, `foundOn` is the page that lists them. Add `only` if the page has just women, men or teams |
| `media.json` | The Watch page. Each video or episode needs a YouTube, Spotify or Apple Podcasts link and one line in our own words. A person’s role needs an official page as `proof` |
| `instagram.json` | Who to tag in posts on Instagram, see [below](#who-is-tagged) |
| `rules.json` | The page with IF3’s rules. Link to IF3’s page, never to the file, and describe each document in our own words. When IF3 publishes a new version, change `edition`, `pages`, `about` and `checkedOn`. Use `outdated` when IF3 has decided something newer than the document says |
| `sources.json` | Websites and podcasts to collect news from, see [below](#automatic-news-collection) |
| `results-pages.json` | Official pages to check for new results, see [below](#daily-check-for-new-results) |

A source is `{ "name": "...", "url": "https://...", "checkedOn": "2027-01-15" }`. Field lists are in `src/content.config.ts`, for `media.json` in `src/lib/media.ts`, for `rules.json` in `src/lib/rules.ts` and for `leaderboards.json` in `src/lib/results.ts`. Complete examples are in `demo/`, except for `leaderboards.json` and `rules.json`.

**Club and member numbers:** `numbers` in `federations.json` can hold `clubs`, `members` (people counted through their clubs) and `individuals` (people who are members of the federation itself).

- Each needs a `count`, a `source` and the source’s own words in `says`. Never estimate.
- `asOf` is the source’s own year or day. Leave it out if the source gives none.
- Set `"counted": true` if we counted the federation’s club list ourselves.
- If the number includes other sports, say which in `covers`. It is then marked and left out of the totals. If it is mostly other sports, leave it out.

## Automatic news collection

1. Run **Actions > Check a news source** with a website address. It reports feeds, social links and news links.
2. Add the site to `data/sources.json` with `"enabled": true`. Use `"type": "rss"` with a feed address, or `"type": "page"` with a `linkPattern` (a regular expression matching the site's news links). If those are short links that lead on to another address, add `"resolveLinks": true`.
3. **Collect news** runs every six hours and opens one issue per new item.

**Sites and shows about other sports:** add `"strict": true` if they only write about our sport now and then, as CrossFit media do. Then an item is collected only if IF3 or a federation is named in the headline, or at least three times in the text.

**Podcasts:** use `"type": "podcast"` with the address of the show’s feed. Only episodes whose title or show notes mention our sport are collected, such as IF3, a federation or a championship. YouTube does not allow its feeds to be read by robots, so new videos have to be added by hand.

A story about an episode or a video has `media` with `kind` (`podcast` or `video`), `language` and `seconds`. `sourceName` is the show, spelled as in `media.json`, and `sourceUrl` is where to play it. Its Instagram card says what it is. The show’s cover is added if `shows` in `media.json` has a `cover` for it, which needs a yes from the people who make the show. If the yes also covers pictures of single episodes, set `"episodes": true` in `cover`. The card then uses the episode’s own picture when the feed has one.

The collector obeys robots.txt, waits between requests and stores only headline, link and date. It never publishes. Read a site's terms before enabling it.

**When a site cannot be read:** web hosts sometimes turn GitHub’s computers away for a few hours. The run then shows a warning, and the next run tries again. If it lasts about a day, the run fails and GitHub sends an email. If no site at all can be read, the run fails at once. The daily check for new results works the same way.

## News from Instagram posts

Many federations have news on Instagram that never reaches their websites. The site must not read Instagram by itself, so you find the posts and the daily task writes the stories.

**Once:** follow the federations from the site’s Instagram account. The addresses are on each federation’s page on the site, and in `data/federations.json`.

**Once or twice a week:**

1. In Instagram, tap the logo at the top and choose **Following**. It shows the last 30 days from the accounts you follow, newest first.
2. When you find news, open the post. Check that it is on the account we list for that federation, and take a screenshot that shows the account, the date and the text. Keep it to yourself, because everything on GitHub is public.
3. Fill in the form [News from an Instagram post](https://github.com/mlveggo/if3news/issues/new?template=instagram-post.yml): the link, the country, the date and the sentences that carry the news, in their own language. Leave out names of anyone under 18.

The story comes in the next morning’s pull request, by [these rules](docs/instagram-stories.md). Changing that file changes what the task does. Open the post once more before you merge.

- The task writes only from posts that you send in yourself, with the account that owns this repository, because it cannot open Instagram. If someone else sends in a post, open it, fill in the form yourself and close theirs.
- To write the story yourself instead, use the form **Submit news** with your own text in English, and add the label `approved`. The site then names the source as “on Instagram” by itself.
- Stories that disappear after a day cannot be used, and neither can the post’s pictures.

**If a post changes after we have published**

- **Edited:** correct our story, and say what was wrong in `correction`.
- **Removed:** look for the same news in another official place, and link to that. If there is none, write in the story that the post has been removed.
- **Removed because it was wrong, or because it was about a person who wants it gone:** take our story down.

Our own post on Instagram does not change by itself. Edit or delete it there.

## Daily check for new results

**Check for new results** looks at the official pages in `data/results-pages.json` every morning. It opens one issue per page that has something new, with the label `data`. It never changes the results itself.

1. Open the issue and compare the page with `data/results.json`.
2. Add what is missing, then close the issue. The same lines are not reported again.

The issue says how many lines, links or articles are new and where to look. It repeats no headlines, links or names, because issues are public and keep old versions.

**To add a page:** give it an `id`, `name` and `url`, and one way to recognise results: `lines` (text on the page), `links` (addresses) or `feed` (title and text of the articles in an RSS feed). Each is a regular expression. Then run `npm run check:results -- --save`, so that what is already there does not count as new.

## Posts on Instagram

Off until you turn it on. When it is on, each new story is posted as a yellow text card after the site is published, with the headline, summary, source and the site’s address. **Merging a story then also means posting it.**

- Nobody can tap an address in a post, so the text points to the link in your profile. It should lead to the page `/instagram/` on the site, which shows the same cards in the order of your account. A tap on a card opens the story.
- After each post the site publishes itself once more, so that the page starts with the latest one. That takes a few minutes.
- If you publish the site by hand, with **Actions > Build and deploy site > Run workflow**, stories that are waiting are posted then too, as after a merge.
- Nothing is posted before your start date, not even stories marked `instagram: true`.
- At most three a day. The rest follow the next day, around noon.
- Only stories merged on or after your start date, with news from the last 60 days. A story that has waited a week is dropped.
- To post an older story too, add `instagram: true` to it. These are posted when there is room after the new ones, latest news first, however old they are.
- To keep a story off Instagram, add `instagram: false` to it before you merge.
- A story whose file you rename counts as an older one. It is posted only if it has `instagram: true`, and not if it was posted under its old name.
- If Instagram refuses a story’s picture or text, the other stories are still posted. The run is marked as failed, so GitHub emails you, and says which story it was. Each run tries it again until you change the story or add `instagram: false` to it.
- To post one story by hand, run **Actions > Post to Instagram > Run workflow**, paste its address on the site and tick **Post for real**. It goes out at once, even if the day’s three are used up, and counts as one of them. News older than 60 days needs `instagram: true` first. Without the tick you only see the post.
- To post a story that has been posted before, do the same and also tick **Post it again**. The site never repeats a story by itself.
- Athletes, federations, shows and IF3 are tagged when the story is about them, see [below](#who-is-tagged). They get a notification.
- Correcting a story on the site does not change the post. Edit or delete the post in Instagram.
- The closed issue **Instagram log** is how the site remembers what it has posted. Do not delete it.

**Set it up**

1. Make an Instagram account, and set it to a professional account (creator or business). The profile must say that it is independent and not run by IF3. Add `https://if3news.com/instagram/` as its link, because every post sends readers there.
2. [Register as a Meta developer](https://developers.facebook.com/docs/development/register) and [create an app](https://developers.facebook.com/apps/creation/) with the use case **Manage messaging & content on Instagram**. Connect it to a business portfolio, which Meta requires. The app’s name must not contain “Instagram” or “Facebook”.
3. In the app, open **Use cases > Manage messaging & content on Instagram > Customize > API setup with Unified login**. Under **Configure your app**, select **Create new configuration**. With **Edit permissions**, keep only `instagram_basic`, `instagram_content_publish` and `instagram_manage_messages`. The site never uses the last one, but Meta requires it. Check that the key never expires, and select **Use this configuration**.
4. Under **Generate access tokens**, select **Add account** and add only the site’s account. Accept the invitation on Instagram’s website, under **Settings > Website permissions > Apps and websites > Tester Invites**. Then select **Generate token**. It is shown only once. The app does not need Meta’s App Review, because it only posts to your own account.
5. Here on GitHub, under **Settings > Secrets and variables > Actions > Secrets**, save it as `INSTAGRAM_TOKEN`. Anyone with this key can post as you, so paste it nowhere else.
6. Run **Actions > Post to Instagram > Run workflow** with the box left empty. This is a dry run. It shows the pictures and texts, and the log says whether the key works.
7. To turn it on, add the variable `INSTAGRAM_FROM` with a start date, for example `2027-01-15`. Delete the variable to turn it off.

### Who is tagged

Tags are added by themselves. Federations are found through the Instagram address in `data/federations.json`, and everyone else through `data/instagram.json`. A name that is in neither is left untagged.

To add someone, write `name` as in our stories, `handle` without @, `proof` and `checkedOn`. For athletes, also write in `person` what they are known for. `proof` is a page that shows it is the right account, such as the federation’s or the athlete’s own. An Instagram profile with the same name is not enough, but one that links to the show itself is. Never add anyone under 18.

No athlete is tagged in a story that mentions a death, illness, injury, doping, sanction, disqualification, abuse or crime. One such word anywhere in the story is enough, so now and then an ordinary story loses its athletes too. Federations, shows and IF3 are still tagged. The words are in `src/lib/tags.ts`.

No word list catches everything. If a story is sensitive in another way, add `tagAthletes: false` to it before you merge. Check the tags in a dry run if you are unsure.

### Renew the Instagram key

A key from **Unified login** normally never expires. If it stops working, the run fails and GitHub sends an email. Then make a new one:

1. Open [your apps at Meta](https://developers.facebook.com/apps/), go to the same page as in step 4 above and select **Generate token** again.
2. Save it over the old `INSTAGRAM_TOKEN` on GitHub.

Older apps at Meta have **API setup with Instagram login** instead. Their keys work too, but last 60 days. An issue called **Renew the Instagram key** comes when you turn posting on, because the site cannot see how old the key is. Close it when the key is new. The next one comes 45 days later.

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
npm run instagram      # shows what would be posted to Instagram, posts nothing
```

```text
content/articles/   stories (Markdown)
data/               federations, events, results, videos and podcasts, IF3’s rules, news sources
demo/               invented sample content, never published
public/images/      photos you have permission to use
scripts/            collector, results check, approval, Instagram, site checks
src/                pages, components, styles
tests/              automated tests
.github/            workflows and submission forms
docs/               architecture, roadmap and rules for stories from podcasts and Instagram
```

## Settings

Optional repository variables, under **Settings > Secrets and variables > Actions > Variables**:

| Variable | Use |
| --- | --- |
| `SITE_URL`, `BASE_PATH` | Custom domain, for example `https://example.org` and `/` |
| `PUBLIC_CONTACT_EMAIL` | Editorial address shown on the site |
| `PUBLIC_SUBMIT_ENDPOINT` | Form service address. Replaces the GitHub link with a private form |
| `PUBLIC_GOATCOUNTER` | GoatCounter address for cookie-free statistics |
| `INSTAGRAM_FROM` | Turns on [posts on Instagram](#posts-on-instagram). The first day whose stories are posted, for example `2027-01-15` |
