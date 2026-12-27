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

- One long news list, newest first, on the homepage and on every category page. "More news" loads the next page into the list, and is an ordinary link without JavaScript.
- Black, white and yellow with heavy condensed headlines, so the site is not mistaken for an official IF3 page. The line "Independent news. Not run or endorsed by IF3." tops every page.
- The date block takes the colour of the region, the same colours as the plates on the barbell further down.
- The site can be added to a phone's home screen. `manifest.webmanifest.ts` names it, `icons/[name].png.ts` draws the icons from `public/favicon.svg`, and `src/lib/worker.ts` keeps the homepage and up to 60 opened pages for offline reading. The shared styles, scripts and fonts are saved apart from the pages, so they are never pushed out. It asks the network first, so news is never served stale while online. Its cache names start with the site's base path, because GitHub Pages projects of the same owner share one browser storage.

## Submissions

| Route | For | Against |
| --- | --- | --- |
| GitHub issues (default) | Free, spam-resistant, connected to publishing | Public, needs an account |
| Form service (`PUBLIC_SUBMIT_ENDPOINT`) | No account, private email | Third party handles personal data. An editor copies submissions into an issue |
| Own backend | Full control | Must be built, secured and maintained |

Many federations will not have GitHub accounts, so add a form service before inviting them widely.

## Safety

- Submitted text never reaches a shell, and HTML and links in it are made inert before it becomes a story.
- Only people with triage rights or higher can add the `approved` label, and a person merges every story.
- Collected headlines cannot notify GitHub users.

## Known limits

- Search downloads one index file. Fine for a few thousand stories, then split it.
- GitHub pauses scheduled workflows in public repositories after 60 days without activity.
- `npm audit` reports issues in Astro's SVG optimiser. It runs only while building, on our own files.
- Collection from pages without a feed depends on their layout.
