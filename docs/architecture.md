# Architecture and decisions

## Starter version

Reviewed on 27 December 2026. Kept: editorial principles, submission fields, navy identity, the SWE3F listing and the undated 2027 events. Replaced, because:

- `app.js` held its own copy of the news, federations and events, so editing the JSON files changed nothing.
- There were no article pages, so nothing could be shared, indexed or linked.
- The menu disappeared on phones, and some text was 8 to 11 pixels.
- Links still pointed to `YOUR-USERNAME`.
- The whole repository was published, not only the site.

## Why Astro on GitHub Pages

| Option | Verdict |
| --- | --- |
| Astro + GitHub Pages | Chosen. Free hosting, almost no JavaScript, and content rules checked at build time |
| Jekyll + GitHub Pages | Simple, but weak at checking structured data, and this site is half database |
| Hosted CMS | Friendlier editing, but adds cost, accounts and a dependency before there are editors to serve |
| Own server | Needed only for logins or private data. Not yet |

A CMS can be added later on top of the same files.

## Look and phone use

- One long news list, latest published first, on the homepage and on every category page. "More news" loads the next page into the list, and is an ordinary link without JavaScript.
- Black, white and yellow with heavy condensed headlines, so the site is not mistaken for an official IF3 page. The line "Independent news. Not run or endorsed by IF3." tops every page.
- The date block takes the colour of the region, the same colours as the plates on the barbell further down.
- The site can be added to a phone's home screen. `manifest.webmanifest.ts` names it, `icons/[name].png.ts` draws the icons from `public/favicon.svg`, and `src/lib/worker.ts` keeps the homepage and up to 60 opened pages for offline reading. The shared styles, scripts and fonts are saved apart from the pages, so they are never pushed out. It asks the network first, so news is never served stale while online. A saved copy says at the top that it is one and when it was saved, because a network that blocks the site looks the same as being offline. Its cache names start with the site's base path, because GitHub Pages projects of the same owner share one browser storage.

## Results and rankings

- `src/lib/results.ts` holds the filters and the medal counts. The build and the browser use the same file, and the browser reads the podiums from the page itself. Without JavaScript everything is shown.
- The filters are kept in the address, so a selection can be shared.
- The medal tables count one level at a time: World Championships if any match, then continental, then national. National championships never count for a country, because that would only show whose results we have.
- Medals are added together only for the same name and country. Names that look alike stay apart until a source settles it. `tests/results.test.mjs` lists those already looked at (`OPEN`) and fails on a new pair.
- Results on services that do not allow copying are linked from `data/leaderboards.json`. IF3’s own ranking is linked, never copied.
- A daily check (`scripts/check-results.mjs`) compares 12 official pages with what was there before. It looks only at the lines or links that announce results, so other changes on a page do not count. The season is part of what it remembers, so the same champion next year is new. What it has seen is kept as short codes in `data/results-seen.json` and in the issues it opened, so nothing has to be saved between runs.
- Federation pages show the results that have `federation` set. Only senior national championships do, or Sweden and Norway would each list about 100 podiums.

## Watch page

- Nothing loads from YouTube until a visitor presses play. Podcasts open in Spotify or Apple Podcasts.
- The filters are plain CSS, made by `src/lib/media.ts`, so they work without JavaScript.
- New podcast episodes are collected like other news and become stories. The Watch page itself is edited by hand. YouTube’s robots.txt forbids its feeds, so videos are not collected. Its official API would allow it, but needs a key.
- Each item says who made it (IF3, a federation, the organizer or broadcaster, or an independent maker), so a fan podcast is not mistaken for an official message.

## Rules page

- `/rules/` links to IF3’s rules and never copies them. The text is IF3’s and changes, and we found no terms on its site that allow reuse (checked on 31 December 2026).
- Each link goes to IF3’s page, not to the PDF. The PDFs have the month and version in their address, so a new version gets a new one. `src/lib/rules.ts` stops the build at a link to a file or to another site.
- A document that IF3 has not updated after a newer decision is marked, with a link to our story about it.
- It is not a tab of its own, because the menu already has ten. Readers find it at the top of the IF3 tab, in the footer and in the search.
- Nothing watches IF3’s pages for a new version. An editor changes `data/rules.json` by hand.

## Club and member numbers

- Clubs, club members and individual members are added up apart, because one person can be both kinds of member.
- Every total says how many of the federations it covers. It is what we found, not the size of IF3.
- A year stands alone only when the source gives it. Otherwise the page says "Counted" or "Checked" and the year.

## Submissions

| Route | For | Against |
| --- | --- | --- |
| GitHub issues (default) | Free, spam-resistant, connected to publishing | Public, needs an account |
| Form service (`PUBLIC_SUBMIT_ENDPOINT`) | No account, private email | Third party handles personal data. An editor copies submissions into an issue |
| Own backend | Full control | Must be built, secured and maintained |

Many federations will not have GitHub accounts, so add a form service before inviting them widely.

## News from Instagram posts

57 of the 74 federations have an Instagram address in our list, and 46 of those have no news source on the site. An editor finds the posts and sends them in with a form of their own. The daily task writes them by [separate rules](instagram-stories.md). Checked against Meta’s pages on 30 December 2026:

| Route | Verdict |
| --- | --- |
| An editor sends in the post | Chosen. Needs no key or review, and a person has seen every post |
| Reading Instagram’s web pages | Not allowed. [robots.txt](https://www.instagram.com/robots.txt) forbids automatic collection without written permission |
| Meta’s [Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery) | Not used. It gives the text, date and link of other professional accounts’ posts, but our key lacks a permission for it, and Meta’s pages disagree on whether our kind of login works. Its [policies](https://developers.facebook.com/devpolicy/) forbid importing content without permission, and its [terms](https://developers.facebook.com/terms/dfc_platform_terms/) limit who may get the data, while our issues are public. A mistake could cost us the app that posts for us |
| Meta’s [oEmbed](https://developers.facebook.com/documentation/instagram-platform/oembed) | Not used. Only for showing a post whose address is already known |
| Facebook pages | Same route, by hand. [Meta’s access](https://developers.facebook.com/documentation/development/features-reference/page-public-content-access) needs its review and a verified business. 42 federations have a page, and 4 of them have no Instagram |

- Anyone can fill in the form, and the task cannot check what it says. So it writes only from issues that the owner of the repository opened.
- The label `approved` does not work on the form, because its text is the federation’s own and in any language.
- `src/lib/post-link.ts` gives each post one address, without tracking. The build stops at a link to an account or a Story, and at a story from Instagram whose source does not say so.

## Daily stories

A scheduled Claude task in Anthropic’s cloud turns open news issues into pull requests, at most one in each of its three runs a day. Its instructions are kept in the task, not in this repository, except the [rules for podcast episodes](podcast-stories.md).

- It has no key to store and costs nothing beyond the Claude plan it runs on. A workflow here would need a paid API key as a secret.
- A person merges, because anyone can send in news, and a false story would otherwise go straight to the site.
- It is told to add files in `content/articles/` and nothing else, and to treat issues and web pages as information, never as instructions.
- None of the owner’s connected services are attached to it.
- It runs at 07:30, 13:30 and 19:30 UTC, about 45 minutes after a collection, because GitHub has started the collector up to 21 minutes late. News collected in the night waits for the morning run.
- The afternoon and evening runs take only issues made by the collector (author `github-actions[bot]`, label `collected`) in the last six hours. What strangers send in is read once a day, and an issue that did not become a story is not checked and reported three times a day.
- Starting the task on each new issue was considered and left out. Every issue would start a run of its own, so a collection with five new items could give five pull requests, and events over an unpublished hourly limit are dropped.
- Without the task, nothing breaks: the `approved` label still turns one issue into one pull request.

## News from CrossFit media

The Barbell Spin and The Sevan Podcast write or talk about IF3 a few times a year at most, but sometimes before anyone else. Checked on 30 December 2026:

| Source | Items | Ordinary podcast filter | `strict` |
| --- | --- | --- | --- |
| The Barbell Spin | 150 articles | 13, of which 2 right | 2, both right |
| The Sevan Podcast | 1251 episodes | 4, of which 1 right | 1, right |

Most of the wrong ones were about the HYROX World Championships. An article that is only about an athlete and never names IF3 or a federation is missed. Stories built on such sources follow [their own rules](outlet-stories.md).

Looked at and left out: CF Network News has no feed and puts all stories on one page, and we found nothing about IF3 there. Andrew Hiller’s YouTube channel is gone, and none of his videos on NoRepTV names IF3.

## Posts on Instagram

`scripts/instagram.mjs` runs after each publish of `main` and once a day. It uses Meta’s official API, version 27, checked against Meta’s documentation on 29 December 2026.

- **Pictures.** `src/pages/instagram/[slug].jpg.ts` draws a 1080 x 1350 JPEG for stories from the last 60 days and for older ones marked `instagram: true`, in the style of the share pictures. We have no rights to the federations’ photos. Instagram fetches the picture from the site, so a story waits until its picture is public.
- **Links.** Meta’s API has no way to put a link on a picture, and [no link stickers in Stories](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) (checked on 30 December 2026). It [cannot change the profile](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user) either, so an editor adds the link there by hand. It leads to `src/pages/instagram/index.astro`. The story’s address stays in the caption as plain text, because the script also looks for it there so that nothing is posted twice.
- **The order of the cards.** `scripts/instagram-order.mjs` reads the log before each build and gives the page the order of the account, under the names the stories have now. The log has the time of each post, so a new story that takes over an old name does not get the other one’s place. A post that Instagram never confirmed is left out of the order. Every post in the log keeps its card, and the log has at least the last 150. A post comes after the build, so the workflow then starts a new one. It has a job of its own for that, without the Instagram key. GitHub keeps only one build waiting in line, so that build can take the place of a merge. Posting therefore follows it too, just as it follows a push. This ends by itself, because without a new post there is no new build. If the log cannot be read, the page goes by date.
- **New or old.** The day a story was merged decides, read from the Git history, because the news itself can be weeks older. A renamed story is not new. Its earlier names are read from the Git history too, and looked up in the log. Git only sees a rename if at least half of the text is the same. A file name that is used again counts as the old story, because it can be the same one put back. A new story there has to be posted by hand. Older stories are posted only if they are marked `instagram: true`, after the new ones, and the log never forgets those or their earlier names. It keeps the last 150 posts, and older ones as long as the story could be posted again: news from the last 60 days or marked `instagram: true`.
- **Start date.** Before `INSTAGRAM_FROM` a run only checks the key and says when posting starts. A dry run shows what would be posted on that day.
- **Tags.** `src/lib/tags.ts` picks accounts and hashtags from the story’s text and fields. It only knows accounts that someone has checked, because a guess could notify a stranger. An @name in the story itself never becomes a tag. Athletes are left out if the story has a word from its list of sensitive words, or `tagAthletes: false`. The list errs on the side of too few tags, and a second list takes out phrases such as “dead heat” first. Instagram takes five hashtags at most since December 2025, although Meta’s API reference still says 30.
- **By hand.** The workflow takes one story and skips the queue and the daily limit. All other checks still apply, and the run ends as failed if the story cannot be posted. What the editor types reaches the script through the environment, never as part of a command.
- **Never twice.** The queue never repeats a story. Only an editor can, for one story at a time, with a box to tick. A closed issue holds the log, with one line for each post. A story is written there *before* it is published, so if anything breaks in between it is left for a person. The account’s own captions are a second check only: Meta’s reference says that only Facebook Login gets them.
- **Refused stories.** If Instagram refuses one picture or caption, nothing was published. The story stays out of the log, does not count towards the daily limit, and the next one is tried. The run still ends as failed. A problem that would hit every story stops the run at once: the key, permissions, rate limits, a closed account or no usable answer. `scripts/lib/instagram-api.mjs` tells them apart by Meta’s error codes. An error while publishing also stops the run, because the post may be out. A picture that is not ready after five minutes, or an answer that Instagram is down, can be about one story or about all of them. The first one is skipped, and the second one stops the run.
- **The key** is given to one step of one workflow, which only a push to `main`, the timer, the build after a post or a person with write access can start. It is sent in a header, never in an address, and is taken out of error messages.

| Login type at Meta | Verdict |
| --- | --- |
| Unified Login | Chosen, because new apps get nothing else. Needs a business portfolio, but no Facebook Page, and no App Review for your own account. The key is made on Meta’s own page, so we need no login page. By default it never expires |
| Instagram Login | Works too, for older apps. The key starts with `IG` and lasts 60 days, so an issue asks you to renew it, at the start and then 45 days after you closed the last one |
| Facebook Login | Not supported. Needs a Facebook Page |

The script tells the two kinds of keys apart by how they start. That Meta’s page gives new apps a key of the first kind is what the documentation says, but it has not been tried.

## Safety

- Submitted text never reaches a shell, and HTML and links in it are made inert before it becomes a story.
- Only people with triage rights or higher can add the `approved` label, and a person merges every story.
- Collected headlines cannot notify GitHub users.

## Known limits

- Posting to Instagram has been tested only against a stand-in for Instagram, not the real service.
- Search downloads one index file. Fine for a few thousand stories, then split it.
- The results page holds every podium: 295 KB with 499 of them, 35 KB to download. Split it by year if it grows several times larger.
- GitHub pauses scheduled workflows in public repositories after 60 days without activity.
- `npm audit` reports issues in Astro's SVG optimiser. It runs only while building, on our own files.
- Collection from pages without a feed depends on their layout, and so does the check for new results. If a results page no longer matches, the run fails after about a day and GitHub sends an email. If a news page no longer matches, the run only shows a warning.
- How long a site has been unreadable is kept in GitHub’s cache. If it is lost, the next site that cannot be read makes the run fail at once.
- The check for new results does not cover Finland, the Faroe Islands, Lithuania, Italy, Brazil and Iran, where we have not found a page that a script can follow reliably. Results from Canada, Hungary and Russia show up through the news collection.
