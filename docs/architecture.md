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
