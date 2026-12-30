# Stories built on independent news sites

Rules for the daily news task, for issues where the news comes from someone else’s reporting and not from IF3 or a federation. Everything in the task’s own instructions still applies, and nothing here widens what the task may do.

## Which issues

An issue belongs here when its **Organization** is the `name` of a source in `data/sources.json` with `"origin": "Independent media"`, unless that source has `"type": "podcast"`. Podcasts have [their own rules](podcast-stories.md).

## Is it a story?

Only if the article is mainly about our sport: IF3, a national federation, their championships, rules or results. An athlete we know who competes in CrossFit, HYROX or the World Fitness Project is not enough. The collector only looks for words, so check.

If not, list the issue under “Not written”, with the reason.

## Look for the official source first

If IF3 or a federation has published the same news, use their page as `sourceUrl` and credit the outlet in the text for what it adds. If the two differ, follow the official page for what was decided, and say that the accounts differ.

## Say who says it

- Everything that only the outlet says is the outlet’s word: “The Barbell Spin reports that …”. This goes for the headline and the summary too.
- Criticism is always somebody’s view, never a fact. Say who criticises and what they say happened. Leave out the outlet’s own judgements, such as “a disaster”.
- Give the answer from those who are criticised, if the article or an official page has one. If you find none, say so in the pull request, not in the story.
- Never write from an outlet that a named person did something wrong. That needs an official notice or a published official report, and then the person’s own answer belongs in the story if there is one.
- Leave out what unnamed people say about a named person.

## Deaths, illness and injuries

- Write only what the family, a federation, IF3 or the authorities have confirmed.
- Give no cause of death unless a doctor or an authority has stated it publicly. Outlets often name one anyway. Say instead that no cause has been given.
- Leave out medical details, such as measurements and symptoms.
- Put “Read this one carefully” first in what the editor should look at.

## Write it in our own words

- Retell, never copy. Never repeat an open letter or a statement at length: say what it is about, and link.
- No pictures, and no videos or posts from the article.

## Front matter

Built on the outlet’s article:

- `origin`: `aggregated`.
- `sourceName` and `organization`: the outlet’s `name` in `data/sources.json`, spelled the same.

Built on an official page, with that page as `sourceUrl`:

- `origin`: `official-if3` or `federation`, whichever published the page.
- `sourceName` and `organization`: the publisher of that page, written as in our other stories from them. For IF3 that is `IF3` and `International Functional Fitness Federation (IF3)`. Never the outlet: credit it in the text, with a link.

In both cases:

- `category`, `region` and `country`: what the story is about. The ones in the issue are only a default for the whole site.

In the pull request, say that the story is built on an independent outlet, and whether you found an official source or an answer from those criticised.
