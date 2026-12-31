# Front Page: handoff and working notes

Read this first. It records what b wants, how the app works, and what's next. It was written on 2026-12-11, when Front Page moved from b's executive-assistant project into its own project.

## What this is

Front Page is b's personal Reddit replacement, Phase 1 of 2.

b left Reddit for good. They refused Reddit's ID and selfie age check, and several of their accounts were banned. Reddit's RSS died on Nov 13, 2026, its public API is being cut, and the site is going logged-in only. So **nothing here may pull from Reddit.**

Front Page gathers top stories from non-Reddit sources into "boards", each standing in for some of b's old subreddits, and shows the **real** discussion for each story.

- **Live:** https://clone9786.github.io/front-page/ (public GitHub Pages, rebuilt about every 30 minutes).
- **PC version:** `MyCodex\front-page\` on b's Windows PC. b starts it with `Open Front Page.cmd`, which serves http://localhost:8765. It runs from the same files and is behind the repo (v0.5 era).
  - Never overwrite b's `state.json`, `cache.json`, `phone_key.txt` or `ai_key.txt` there.
- **Phase 2 (later, not started):** a public version. Sketch doc: https://claude.ai/artifact/RN718DNJXRpUf2Pb3QCfsE
  - The plan is a reader plus a PieFed/Lemmy instance that b runs. It is not a Reddit clone.
  - Bots are kept out without asking for ID: a signup question, trust levels, invites, or a fee.
  - The open decision is whether b wants to be a site operator.

## b's rules and preferences

- **No fake users or personas, ever.** The comments shown are real people from the source thread, Hacker News, MetaFilter, a site's own readers, Lemmy or Bluesky.
- **Discussion quality matters most** (b, Dec 18): Hacker News-style depth is the gold standard, Lemmy is weaker; b also wants everyday fans' voices, but never Twitter/X and never anything paid. A labeled AI summary was allowed.
- **The AI take is off for good: b won't pay for an API key.** GitHub Models, the free option, was retired on July 30, 2026. The AI tab is hidden unless a take exists. Don't suggest paid keys.
- **A balanced front page.** b hated Reddit's dozen big subs taking over, and wants every board covered evenly.
  - Ranking is a weighted round-robin, by board and then by source (Latest).
  - Today ranks by **importance** within that fairness (PR 16, b asked: "not some rando's ramblings over actual important shit"). `frontpage.importance()` scores each story at build time (`imp` in stories.json) from free signals: how many outlets cover it (cluster + `buzz()`, which counts sources naming the same rising proper noun), a newsroom vs one person's post (`is_self_post`, `TRUSTED` domains, extendable with `trusted_domains` in config.json), real discussion (internal, never shown), and penalties for listicles/deals/"anyone else...?" titles. Today's lead and top four are the most important stories (one per board, ≤2 per section); every board still gets its front, and sections are ordered by their biggest story. Age counts less on Today (gravity 0.45) than in Latest (1.2).
  - On the front page, a section with more than 4 boards counts as 4 boards (`GROUP_CAP`).
- **No vote counts shown.** b's ▲▼ votes only reweight sources: the stored weight moves ×1.5 or ÷1.5, clamped to 0.15–4. Undo and reset live in Tune.
  - **Votes tilt, they never take over** (b, Dec 12: don't overbalance sources because I upvote). An outlet and its website count once (`rawWeight`: the stronger boost, or the demotion if either is below 1). Boosts are eased (`ease`: 1 + ½·log2 w, so at most 2× turns); demotions keep full effect. On Today a boost counts as its square root (≤ about 1.4×), and an upvoted story's own bonus is small (0.25). `tests/test_votes.py` checks this.
  - **Votes also teach topics** (b, Dec 16: "target concepts and stories and topics instead of a single source"). `topics.js` (loaded in parallel with the edition) finds the names a headline holds (people, teams, places, acronyms, checked against the rest of the edition; never half of another name) and a vote moves each ×1.25 or ÷1.25, held to 0.5–2 and stored as `STATE.weights["topic:<name>"]` (so Sync carries it). A story's topics together move it at most 1.5× in Latest (`TP.order`, by position), about 1.22× on Today, at least ½. Plain subjects ("tariffs") only when b adds them in Tune. Shown in the vote toast (with Undo), as ▲/▼ chips on the story page (tap a topic's name to search it), in "Why it's here" and in Tune. Your three strongest "more" topics with unread stories from the last 36 h show in Today's Following box (`TP.rows`), next to watch words. `tests/test_topics.py`.
- **Mobile matters.** b reads on their phone a lot. The layout has a 900px breakpoint and a bottom nav.
- **Iterate on your own.** b's words: "lets continue to reiterate flesh it out improve it both design and functionality and take from zero to one taking the next step and thinking beyond that to go to the next level".
  - Keep going round after round without waiting.
  - Send b short updates with before and after screenshots at real milestones, not for every PR.
  - b said Front Page is already "better functionality than reddit".
- **Standing approval:** merge your own Front Page PRs in this repo once tests pass, without asking. Report only notable results. Anything outside this repo needs b's OK.
- **Don't sign up for anything** or create accounts for b.
- **The site and board list are public** (b knows). Personal state stays in the browser's localStorage. Keep secrets out of the site: a test fails on any `sk-ant-…` pattern.
- **About b:** a Pittsburgh screenwriter who also codes. Their teams are the Steelers, Penguins, Pirates, Riverhounds, Pitt and Penn State. b has other interests too; see the boards.

## Working rules

- **Fine without asking:** branch, PR, merge your own Front Page PRs once CI is green, change sources and boards, redesign. Then tell b in one short line, or in a milestone update with screenshots.
- **Ask b first for:**
  - anything that costs money;
  - creating accounts or signing up for services;
  - posting anywhere public outside this site, or making something more public than it already is;
  - changes to other repos, including the Diamond Ledger repos (draft PRs only, and b merges);
  - removing a board b asked for.
- b is not technical. Explain results in plain words, lead with what changed for them, and make decisions yourself where you can. Use a decision card only for choices that change b's goals.
- Never scrape Reddit or route around its blocks, and never use content behind a login. Respect each source's terms and rate limits, and send an honest User-Agent (`FrontPage/x.y`).
- Never invent people, comments or quotes. Mark anything generated as generated.

## Product principles

1. **An edition, not an infinite feed.** Today is a finite, curated front page that you can finish. "You're caught up" is a feature.
2. **Breadth over virality.** Every board gets airtime. Nothing ranks just because it's big. Variety is the product.
3. **Real people, shown honestly.** Every comment links back to where it came from. No fake engagement, no counts as social proof.
4. **The reader is in control.** Votes, mutes, hides and boosts are personal, can be undone, and are explained (toast plus Tune). No dark patterns, no ads, no tracking, no analytics.
5. **Fast and calm.** Reading comes first. Few chrome elements, generous whitespace, serif headlines, and no badges screaming for attention.
6. **Durable and free to run.** Static hosting, a stdlib Python build, no servers and no paid APIs. If a source dies, the board survives on its other sources.

## Design system (as built; extend it, don't fork it)

**Color tokens** (CSS variables on `:root`; dark values in `prefers-color-scheme: dark`):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #f7f4ee | #121212 | page background |
| `--panel` | #fffdf9 | #1b1b1b | cards, sheets, modals |
| `--sunk` | #efebe3 | #242424 | segmented controls, image placeholders |
| `--line` | #e2dcd0 | #2c2c2c | hairlines |
| `--text` / `--dim` / `--faint` | #1c1a17 / #5f5a52 / #6e675c | #ece9e4 / #aaa49b / #968f85 | text levels |
| `--accent` | #c2410c | #fb923c | kickers, active tab, upvote |
| `--down` | #4b63c9 | #8ea2ff | downvote |
| `--link` | #1d4ed8 | #93b4ff | links |
| `--warn` / `--err` | #8a5a00 / #b42318 | #eab308 / #f97066 | "new account" tag, failed lookups |

Rules for color:

- Use tokens only. A new color needs a light and a dark value.
- Body text must reach at least 4.5:1 contrast with its background in both themes.

**Type:**

- Headlines use `--serif` (Iowan Old Style, Charter, Georgia). Interface text uses `--sans` (system-ui).
- Base size is 16px with a 1.5 line height.
- Scale: 11 (counts) · 12 (section labels, uppercase, .12em tracking) · 13 (meta) · 14 (controls) · 16 (body) · 17–19 (list and card headlines) · 27 (top story) · 34 (lead).
- Headlines get line-height 1.2–1.3. Keep to these sizes rather than adding new ones.

**Space and shape:**

- Spacing steps: 4 · 6 · 8 · 10 · 14 · 18 · 22 · 26 px.
- Corner radius: `--r` 12px for cards; 999px for pills, buttons and segmented controls; 16px for sheets.
- Shadow: `--shadow` in light mode only, used sparingly.

**Layout:**

- Desktop grid: the lead story, a 4-up `.topgrid`, then 3-column `.fronts`.
- Breakpoint at 900px. On phones, everything goes to one column, `nav.bottom` appears (Today, Latest, Sections, Saved, More), and the `#sheet` bottom sheets appear.
- Honor `env(safe-area-inset-*)`.

**Components (reuse these):**

- `.lead`, `.card`, `.mini` and `.row` (story types)
- `.mast` (a board's masthead) and section moods in `moods.css`: a new section needs a mood there, light and dark
- `.front` and `.front-h` (a board's block on Today), `.group-h` (section label)
- `.kicker` (board label above a headline)
- `.meta` (source · age · comments)
- `.btn` (pill button), `.seg` (segmented control), `.tab`/`.dtabs` (tabs)
- `.reader` and `#detail` (story page), `.c` (comment, with a colored-initial avatar from `hue()`)
- `.card2` (Elsewhere/Takes item), `.modal`, `#sheet`, `toast()`
- Images go through `img()`, which uses no-referrer and removes itself if it fails to load.

**Interaction:**

- Every action gets visible feedback (a toast with Undo).
- Keyboard: j and k move, o opens, s saves, h hides, / searches, Esc closes.
- Touch targets are at least 40px on phones.
- No hover-only features.

## Quality bar (every PR)

- **Tests:** `python3 -m unittest discover -s tests` and `node --check static.js` pass. Add a test for any new fetcher or ranking logic. The test that keeps secrets out of the site must stay.
- **Look at it:** render a local build with Playwright at desktop 1300×900 and iPhone 13. Use the real cache if you have one, otherwise fake data.
  - Check: no horizontal overflow on the phone, no `pageerror`, no overlapping text, and dark mode checked too.
  - Screenshots for b at milestones use deviceScaleFactor 2.
- **Accessibility:** semantic elements (buttons are `<button>`, headings in order), visible focus, `alt`/aria labels on icon buttons, works with `prefers-reduced-motion`, contrast as above.
- **Performance budgets:**
  - `index.html` plus `static.js` under 145 KB **as shipped** (a test measures it; 144.97 KB on Dec 31: **full**, trim before adding). The build ships code without its whole-line comments (`build.lean`), so comments cost readers nothing; write them.
  - `stories.json` (the edition, loaded first) under about 2.5 MB (see 49 for what's left out and rebuilt by `fillS`). Live Dec 14 after the split: 2.47 MB (0.56 MB gzipped, was 3.63 / 0.82), 2,212 of 3,411 stories. Older stories and full text live in per-board files (see 39). Next trim: `related`/`also` details.
  - First render under 1 second on a mid-range phone after the data arrives.
  - Load no third-party scripts or fonts.
  - The build should finish in under 10 minutes; the timeout is 20.
- **Sources:**
  - Watch the health list after any source change, and fix or drop sources that keep failing.
  - Keep `optional:true` for best-guess Lemmy topics.
  - Tag subreddit replacements with `covers:[sub]` so coverage stays honest.

## Architecture

```
 every ~30 min (cron + self-chaining "next" job)
 ┌──────────────────────── GitHub Actions: publish.yml ────────────────────────┐
 │ restore cache.json ─► build.py ─► frontpage.py fetchers (threaded, per-host │
 │  (actions/cache)        │          limits, retries) ─► RSS / Google News /   │
 │                         │          Lemmy (home servers) / HN / Bluesky        │
 │                         ├─► rank + cluster + images + sub coverage            │
 │                         ├─► data/stories.json, data/d/<hash>.json (threads)   │
 │                         └─► index.html (+ static.js shim) ─► Pages artifact   │
 └──────────────────────────────────────────────────────────────────────────────┘
                     │ static files on github.io
                     ▼
 browser: frontpage.html ── window.FP_SHIM (static.js) ── localStorage state
          (ranking, Today, Tune)   └─ live HN/Lemmy/Bluesky threads fetched client-side
                                   └─ Sync link (#sync=…) merges state across devices

 PC: frontpage.py serves the same frontpage.html + real /api/* on :8765 (state.json on disk)
```

| File | What it does |
|---|---|
| `frontpage.py` | Stdlib-only fetchers and the local server (PC version). See the notes below the table. |
| `build.py` | The hosted build. Runs every fetcher, writes the static site to `FP_OUT`, pre-builds discussions for the top 3 stories per board into `data/d/<hash>.json`, and writes `data/stories.json` (stories, health, `subs` coverage). Exits 1 if every source fails. |
| `frontpage.html` | The whole UI, one file, used by both versions. See the notes below the table. |
| `weather.py` | Build-time weather from Open-Meteo for the place in `config.json` → `weather`; written to `stories.json` as `weather`. |
| `tcg.py` / `tcg.js` | Pokémon sets and chase-card prices from TCGdex at build time (`data/tcg.json`), drawn on the Pokémon Cards board by the lazily loaded `tcg.js`. |
| `play.js` / `world.json` | The Game Room tab (see 62), loaded on demand. |
| `reading.py` / `read.js` | The Reading Room tab (see 64): build-time fetchers and the page, loaded on demand. |
| `town.py` / `town.js` | The Around Town tab (see 65): Pittsburgh's public records at build time, and the page. |
| `bus.py` / `bus.js` | Your commute, at the top of Around Town (see 77). |
| `sports.py` / `sports.js` / `blackgold.json` | The Sports Desk tab (see 67). |
| `mission.py` / `mission.js` / `puzzles.json` | The Mission Control tab (see 68). |
| `kitchen.py` / `kitchen.js` / `almanac.json` | The Kitchen Table tab (see 69). |
| `sideb.py` / `sideb.js` / `beats.json` | The Side B tab (see 70). |
| `lingo.js` / `lessons.json` | The Passport tab, languages (see 71). |
| `desk.js` | Writer's desk deadline calendar and Tune, loaded on demand. |
| `private.js` | The Private section (sources, fetchers, stream), loaded on demand. Shares the page's globals. |
| `swipe.js` | The Swipe tab: Private's sources one post at a time, learning taste. Loaded on demand after private.js. |
| `rooms.js` | Shared by the room tabs: the shortcuts row and keeping the keyboard's place (see 75). |
| `versus.js`, `curve.js`, `finder.js` | Private's This or that, Curveball, and suggestions + story search (see 61). |
| `sw.js` | Offline reading (network-first service worker, hosted copy only). |
| `static.js` | The hosted shim. Fakes `/api/*` in the browser (`window.FP_SHIM`), keeps state in localStorage (`fpState`), and runs Sync links (`#sync=` gzip/base64url, merged by union). Fetches live HN, Lemmy and Bluesky threads from the browser. Also the hosted Settings modal. |
| `anime.py` / `anime.js` | Anime & Manga. `anime.py` reads AniList's public GraphQL API at build time (one request every 2 hours for this week's episodes and trending manga; ten small requests once a day for the "Start here" guide) into `data/anime.json`, never from the browser. Adult titles and the Ecchi/Hentai genres are excluded in every query and again in `safe()`. `anime.js` is loaded only on the Anime & Manga board, or on Today when you follow a show. |
| `ledger.py` | Reads Diamond Ledger's public forecasts at build time (`<base>/data/nfl.json`, `college-football.json`, `nba.json`, `nhl.json`), keeps the next 4 days of games in a small form, and matches a story to a game only when its headline names both teams, on a board mapped to that sport (`config.json` → `ledger.boards`). Failure never sinks a build; the last good copy is kept in `cache.json`. |
| `config.json` | The boards. Each has `name`, `reddit` (the old subs it replaces) and `sources`. Also holds the `hosted` build limits. Edit it to add, fix or remove sources. |
| `.github/workflows/publish.yml` | Runs on cron `7,37 * * * *`, on dispatch, and on push to main. Concurrency groups are set per job. `cache.json` carries between runs through actions/cache (`fp-cache-<run_id>`). Deploys a Pages artifact and never commits data. A `next` job sleeps 25 minutes and re-dispatches, but only if no newer run exists, because the cron is unreliable. |
| `.github/workflows/tests.yml` | Runs unittest and `node --check static.js` on PRs and on pushes to main. |

Notes on `frontpage.py`:

- Source types: `mefi` (a MetaFilter RSS feed; see 57), `rss`, `news` (Google News RSS search, `site:` works), `lemmy` (exact community), `lemmy_topic` (finds the biggest matching communities; `optional:true` skips quietly when none exists), `hn_front`, `hn_search`, `bsky_search` (needs a Bluesky login, off by default), `fourchan` (pictures from a worksafe 4chan board; see PR 19).
- `http_get` retries 429, 502, 503 and Lemmy's HTTP 400 `rate_limit_error`, with backoff.
- At most 2 connections at a time go to lemmy.world.
- Lemmy communities are read from their home server first and fall back to lemmy.world. A failed home server is skipped for an hour.
- `sub_coverage()` maps each old subreddit to the sources that replace it, either through `covers:[sub]` or by matching the name.

Notes on `frontpage.html`:

- Today shows a lead story, then 4 top stories from different boards, then one "front" per board, grouped under section headings.
- Other views: Latest, Unread and Saved, plus Sections (`GROUPS`) and story detail with tabs: Discussion, Elsewhere, Takes, and AI only when a take exists.
- Tune covers boosted and demoted sources, mutes, and "Where your subreddits went".
- Paper-and-ink palette with a dark mode.
- **When you add a board, add it to `GROUPS`.** Otherwise it lands in "More".

## Build and test

```
python3 -m unittest discover -s tests        # offline: fake fetchers, real build.py
node --check static.js
FP_OUT=/tmp/site FP_CACHE=/tmp/cache.json python3 build.py   # real build (needs network)
```

- The build log on Actions prints the source health, "subreddits: X/Y have a working direct replacement", and the subs covered only by their board. In a cloud session, read it with `gh api repos/clone9786/front-page/actions/jobs/<id>/logs`.
- Cloud sessions can't reach github.io, so check the live site through the build log, or render it locally with Playwright from a build.
- The last full build before handoff (before the Philosophy and sports PRs) had 2,551 stories, 299 of 323 sources OK, and 177 of 229 subs with a direct replacement.
- First build after PRs 8 and 9 (Dec 11): 3,015 stories, 340/373 sources OK (the rest are optional Lemmy topics that found nothing), 182/237 subs direct, **116 s** (down from ~414 s thanks to Lemmy home servers).
- The build log also prints `Diamond Ledger: N upcoming games, M stories matched to one`.
- Cloud sessions can't download Actions artifacts or reach github.io, so for screenshots build locally with fake fetchers (see `tests/test_build.py`) and, for the Ledger, read `clone9786/diamond-ledger-engine/web/data/*.json` (fresh every run) instead of the network.
- Sources that kept failing and were swapped (PR 11): Cardiac Hill (connection reset) and National Parks Traveler (503) now use `news` `site:` searches; New Work in Philosophy (Substack 403 to runners) and PhilPapers (404) were dropped.
  - ESPN RSS returns nothing to GitHub runners, so it was swapped for `news` `site:espn.com` searches.

## History (PRs)

1. Hosted version.
2. Blocked feeds moved to news searches; builds chain themselves.
3. Votes made meaningful, plus Tune.
4. Concurrency fix.
5. About 90 sources mapped from b's subs, and "Where your subreddits went".
6. Lemmy rate-limit backoff.
7. Full redesign (Today, sections, phone nav).
8. Philosophy board; AI tab hidden.
9. Sports split into Pittsburgh teams and Leagues; Lemmy read from home servers.
10. CLAUDE.md handoff.
11. Betting & Odds board (replaces r/gambling); failing sources fixed; desktop header no longer runs off screen at laptop widths.
12. Diamond Ledger forecasts: an "Upcoming games" strip on Betting & Odds and league boards, "Next up" on team boards, a "Model: Jaguars 63%" note on matched stories, and a "The matchup" card on the story page. Always labeled as the Ledger model's forecast, never as a person, and not betting advice.
13. About 20 more old subreddits mapped to real sources.
14. Ledger matching needs exactly the two teams of one game; matchup card underline fix.
15. Private section (b asked for NSFW images and GIFs, Dec 11). Was off by default and turned on in Tune; always on since PR 37. Lemmy/PieFed communities b adds (by address or from a server's community list) are fetched by the browser straight from their server and saved only in `localStorage.fpPrivate` (not in `fpState`, so Sync doesn't carry it). Never on Today, never remembered as the start view, previews blurred until opened, screen veiled when the app is hidden.
    - **Rule:** GitHub's acceptable use policy bans pornographic content, and the site is on b's GitHub account. So no adult source, community name or cached media may ever go in `config.json`, the build, `stories.json` or the repo. `tests/test_private.py` guards this. b approves every source by adding it themselves.
16. Today ranked by importance (see b's rules above): no more dad jokes or one-person rambles as the lead.
17. Private section sources (b, Dec 11): paste links one per line, import or export a .txt list. Each link is detected as Lemmy, Bluesky profile or feed (public API), Mastodon profile or tag, RedGifs user/niche/tag, or any other URL, which is read as an RSS/Atom feed or as a page whose links become picture or story cards. Text stories open in an in-app reader. Sites that block cross-site reading (CORS) show "Can't load" unless b sets up their own free relay (a Cloudflare Worker; code and steps are in the section, b makes the account). Sync links now carry the private list, inside the link only. Private sits in the section tabs and the Sections sheet when on. b said not to add more privacy guards for now (Dec 11).
18. Private opens to one mixed stream (b, Dec 11): whole pictures and GIFs at full size (no cropping, up to 85% of the screen), clips playing in place while on screen, stories as text with a reader, more loading as you scroll (Lemmy pages, Bluesky and Mastodon cursors, RedGifs pages). Lemmy posts that only link to a RedGifs or imgur page get the media itself. Filters: Everything, Pictures, Clips, Stories. On the regular boards, lead and card pictures and the story page picture now show whole too.

19. Wallpapers board (b, Dec 12): full-size pictures from 4chan /wg/ in their own tab, as a grid of whole (uncropped) thumbnails; tap one for full size. A board marked `"gallery": true` in config.json never appears on Today, Latest, Unread, front-page search or unread counts, and gets no pre-built discussions.
    - 4chan's API rules are followed: at most one request a second, `If-Modified-Since` on every request (bodies remembered, slimmed, in cache.json), the catalog plus 6 threads per build, and the tab credits 4chan with a link. Pictures are linked from 4chan's image server, never copied.
    - /wg/ threads run for weeks, so the source sets its own `max_age_days` (45); any source can override the global age limit this way.
    - Only boards in `CHAN_WORKSAFE` can be read (GitHub's rules); a test checks it, and that any `fourchan` source sits on a gallery board.

20. News tab (b, Dec 12: "a bloomberg TOP page"): a top-level view (Today · News · Latest; on phones it takes Saved's place in the bottom bar, and Saved moves to More). It shows only the News board: about 30 feeds from major newsrooms (Reuters and AP through news searches; BBC, NYT, NPR, PBS, Axios, CBS, ABC, The Economist, Guardian, Al Jazeera, WSJ, Politico, Bloomberg, FT). Each source sets `outlet` (so one paper counts once), `desk` (top, world, us, politics, business, tech) and `max_age_days: 2`.
    - Ranking: how many separate outlets cover a story (cluster + also), plus `imp`, over (age+2)^0.6. Page: lead with "How others have it" (other outlets' own headlines, linked), a numbered top 10, desks, then Latest with times. Near-duplicate events are folded client-side.
    - Boards with `layout` or `gallery` are "separate" (`DATA.separate`): kept off Today, Latest, Unread and front-page search. A story that is also on a normal board still shows there. Clusters of two newsroom (rss) stories may grow to 10, not 6.

21. Offline reading, "new since you last looked", sturdier feeds (Dec 12).
    - `sw.js`: a network-first service worker on the hosted copy. It keeps the last edition and the last 150 opened threads, same-site only, and shows a toast when offline.
    - On return, stories published since your previous visit get a small accent dot, with a "N new since you last looked" line on Today. The dots are hidden when more than 40% of stories are new. Coming back after more than 20 minutes away reloads the data in place.
    - `xml_repair()` retries a broken feed after fixing bare `&`, HTML-only entities and control characters (fixes Partially Examined Life). Pirates Prospects, Cardiac Hill and National Parks Traveler searches came back empty and were replaced with broader news searches.
    - Tests now `node --check` the inline script in frontpage.html, because a syntax error there blanks the whole app.

22. Today polish: the "N new since" line is a pill that opens Unread, and card meta lines stay on one line.
23. "Your teams" on Today: the Pittsburgh teams' next games (Steelers, Penguins, Pitt, Penn State) from the Ledger, across sports, below the top four.

24. Lighter app: the paused Private section's code moved to `private.js`, which loads only when Private is opened (the PC server serves it too). Main page plus shim went from about 147 KB to about 113 KB. The build log prints the size of stories.json.

25. Story page: a **Coverage** timeline (every outlet's own headline with its time, oldest first, "first" marked, 5 shown and the rest folded) replaces the folded "Also covered by" list. A plain **"Why it's here"** line gives the board, how many outlets cover the story, whether you boosted the source, a Ledger game, and whether it's new since your last visit. Related entries now carry `ts`. The News layout stacks into one column while a story is open on desktop.

26. Weather on Today (Dec 12): Pittsburgh's temperature, sky, high and a rain or snow chance (when 40% or more) on Today's top line, fetched at build time from Open-Meteo (free, no key, CC BY 4.0, credited in the footer). Place is set in `config.json` → `weather`. Hidden when older than 3 hours; a failure never sinks a build.

27. Votes eased (see b's rules); saved stories are kept in the browser (`localStorage.fpKept`) after they roll off the 4-day window, until unsaved; Saved now also lists News and Wallpapers stories.

28. Smaller stories.json: no empty fields, whole-second times, rounded scores, `thread_url` left out when equal to `url` (the page fills it back in on load).
29. **Follow a story** (b, Dec 12: "go crazy with new features"): `+ Follow` on the story page. Followed stories live in `localStorage.fpFollow`, are found again in later editions by any shared link (clusters re-form), and sit in a **Following** box at the top of Today with "N new reports" since you last opened them; the Coverage list marks new reports. Dropped after 7 days without new coverage. **Watch words:** a search can be kept (`+ Watch these words`, `localStorage.fpWatch`); unread matches from the last 36 hours show in Following with a count and the top headline, and tapping runs the search. **Writer's desk sources:** news searches for contests and fellowships, the Writers Guild, and filming in Pittsburgh on the Screenwriting board. **Game day:** under each of your teams' Ledger games on Today, the two most important stories matched to that game.

30. Private: a 4chan board address (`boards.4chan.org/<board>/`) is a Private source (b, Dec 14). Pictures and clips from the board's most active threads (newest activity first, 4 threads per page), linked from 4chan's image server with each item linking to its thread. 4chan's API only allows browser reads from 4chan itself, so these go **only through b's relay** (`pvFetch` sends a.4cdn.org straight to it); `pvChanGet` keeps every 4chan request at least 1.1 s apart across boards. Board names are b's own input and never go in the repo. Feed reader now offers `*/*` and retries 403/406/415 once with a browser-style Accept (WordPress firewalls).

31. **College basketball from the Ledger** (`cbb.json`, sport `cbb`): Pitt and Penn State hoops games in Your teams and on their boards, the College Basketball board and Betting & Odds. The file uses short school names, so `config.json` → `ledger.short_names.cbb` maps them to the full team names; its page link is plain `cbb.html`. **Faster first load:** stories.json carries the first 200 characters of each story's text; the rest goes in `data/bodies.json`, read after the page draws (`DATA.bodies`). **Discussion:** "best" now ranks top-level comments by substance (length, replies, links; votes count a little) and shows one-liners with no replies on one line at the bottom (`substance`, `isQuip`; tested in `tests/test_votes.py`).

32. Private: a source that can't be read here (the site blocks readers, even through the relay) shows as a one-tap "open in browser" link at the top of Private (`pvDirectHTML`). b dropped the /d/ and /aco/ page (Dec 14): 4chan's API refuses the relay, and adult boards never go on the public site.
33. Private: picture-board ("booru") links are sources. A Gelbooru-style list page (`index.php?page=post&s=list&tags=…`) reads the site's public API for full-size files, or its list page's thumbnails when the API is off (`gbooru`); a Danbooru-style `/posts?tags=…` page reads `posts.json` (`dbooru`). Detection is by address shape only, so no site names are in the repo.
34. Private requests are paced: at most two at a time per site (`pvSlot`), 429 answers wait and retry up to three times, and a picture board's API is probed once per visit (`PV_API`). Fixes 38 links on one booru host all failing with 429.
35. Private, round 2 (b, Dec 14: "expand all the functionality"): the list and ♥ Saved items sync across devices through b's relay when it has a KV binding named `LIST` (`?list=1` GET/PUT, newest `updated` wins; `pvPull` once per visit, `pvPush` debounced); the same picture under several tags or sites shows once (`pvKey`); ♥ on each item with a Saved filter (`PV.fav`, up to 1,000); a Source picker; preview-only booru items load their full file from the post page when opened (`pvFull`); swipe left or right in the viewer.
36. Private loads progressively: items show as soon as the first sources answer (about 1 second), and slower or rate-limited sources are added at the end as they finish, without redrawing. b's relay now has its `LIST` KV binding (namespace `fp-list`), so list sync is on.
37. Private is always on (b, Dec 14: "remove the turn on functionality… just keep private to the private tab"): no switch in Tune or in the section. A sync link that carries a Private list or relay reloads the page once, and import never stamps the list newer than the relay's copy, so the relay's list wins.
38. An empty Private shows **Already set up on another device?**: paste the relay address and Connect, and the list and ♥ Saved load from the relay (the sync link didn't stick in b's iPhone Safari). A device with an empty list always takes the relay's list, never pushes an empty list over it, and saving or connecting a relay never stamps the list as new. Pull errors are shown in plain words.

39. **Faster phone load** (b, Dec 14, PR 46). `stories.json` is only the edition: stories from the last `hosted.edition_hours` (36) on normal boards, body cut to 200 characters, no takes. Older stories and whole picture boards go in `data/b/<slug>.json` per primary board; full text and takes in `data/x/<slug>.json`. `DATA.parts` maps each board to the files a full view needs (a story can sit on several boards); `DATA.slugs` maps board to file. The page (`partsFor`, `needMore`, `storyExtras`) reads board files for Latest, Unread, Saved, Hidden, search and picture boards, and a board's extras when a story is opened. Today and News never wait on them. `bodies.json` is gone. The PC server still sends everything, so none of this runs there.

40. **Your briefing** on Today (b, Dec 14, PR 47): "Good morning / afternoon / evening", the weather (tomorrow's after 5 PM; `weather.py` now fetches 2 days, `tm`), the most-covered News story plus the most important new story from up to 3 other boards since you last looked (or the last 12 hours), skipping what Today already leads with, and Your teams: the latest result headline per Pittsburgh team board (last 20 h, `RESULT` regex: a score or a who-won verb) plus a game today from the Ledger; a result must name the team (`TEAM_WORDS`) and not be a preview, minor-league or roundup piece (`NOT_RESULT`), the team must sit within 4 words of the result word, and on game day the game replaces any result ("win over" headlines then are previews). Headlines are shown verbatim and the box says "Nothing here is written by AI." Done hides it until 4 AM (`localStorage.fpBriefDone`), with Undo. It replaces the "N new since" pill and the weather line while showing. Phones show 3 headlines. `tests/test_briefing.py`.

41. **Read later, offline** (b, Dec 14, PR 48). Saving a story (☆) also stores an offline copy in Cache Storage `fp-read-v1` (`rlSave`): the discussion and, when the site allows reading it (directly, or through b's relay from `fpPrivate.relay`), the article's text as plain paragraphs (`rlExtract`: the block with the most paragraph text; needs 150+ words, so paywalls fall back to discussion only). Saved shows "Ready offline · N min read"; a saved story opens on an **Article** tab from the copy, and uses the stored discussion when the network fails. Unsaving deletes the copy; on start, copies of unsaved stories are dropped and up to 20 saved stories without one are fetched. `sw.js` never clears `fp-read-*`. Note: Safari Private Browsing forgets all of this when the tab closes.

42. **Pokémon Cards board** (b, Dec 15: "a Pokemon card section could be good"), in Play: PokeBeach (a `site:` search; its feed returns 500 to runners, and a PokeGuardian search came back empty, both dropped Dec 15), Pokémon TCG news, new sets, card values and TCG Pocket news searches, and optional Lemmy topics. `reddit` is empty because b didn't name old subs for it.
43. **Anime & Manga** (b, Dec 15: "some kind of manga or anime implementations… think outside the box… my fan-ness is held back by my lack of knowledge"). A board in Screen with anime and manga newsrooms (ANN, MyAnimeList, Anime Corner, Anime Herald, Anime Trending, Anime UK News, Comics Beat manga, Crunchyroll news search) and real discussion from ani.social (`anime@`, `manga@`). Above the stories, four tabs from AniList (`anime.py`, `anime.js`): **Start here** (finished, short, widely watched, non-sequel series by genre; tap a cover for AniList's synopsis, studio, director and head writer, source, and where to stream), **This week** (episodes out in the last day and due in the next week, in your time; ☆ follow a show, stored in `localStorage.fpShows`, and its new episodes appear as **Your shows** on Today), **Manga** (trending, or finished classics), **Words** (a plain-English glossary written for Front Page). Lemmy posts marked NSFW, or from NSFW communities, are now dropped on every board.
44. **Newest sets · top pulls** on the Pokémon Cards board (PR 56). `tcg.py` reads TCGdex (free, open, no key) at build time: the 4 newest main-series sets (TCG Pocket ids start with a capital and promo ids end in `p`, both skipped), and per set its chase cards (numbered past the official count, or the whole set if it has none), priced from each card's `pricing` (TCGplayer market USD, highest variant; Cardmarket trend EUR; 7-day vs 30-day average as "▲ 14% lately" when 5%+). Top 10 per set go in `data/tcg.json` (not stories.json); re-read every 12 h, last good copy kept in cache.json, never sinks a build. `tcg.js` (lazy, like private.js, via `loadJS`) draws a set picker, a set line (series, release date, cards + secret rares) and card tiles linking to TCGplayer; 6 shown on desktop with "Show all", a swipe row on phones. Hosted copy only. Not in TCGdex: upcoming sets (the news searches cover them). TCGdex has a GraphQL endpoint but it has no prices and errors on null rarity, so use REST. The binder followed in 45.
45. **Binder and wishlist** on the Pokémon Cards board (b, Dec 15: picked "both, tracker first", then "go ham"). The board's top section has three tabs (`localStorage.fpTcgTab`): **New sets** (the tracker, with + Have / ♡ on each card and a **Checklist** of every card in a set: tap to mark owned, progress bar), **My binder** (search any card by name, quantities with −/+, total worth, ▲/▼ since you added the cards, grouped by set with % of the set and a checklist link, export/import a CSV whose first column is the TCGdex card id, "Update prices now"), **Wishlist** (cost to get one of each, price now vs when added, biggest drops first, "Got it" moves a card to the binder). Search, set lists and prices are read in the browser from TCGdex (`api.tcgdex.net`, CORS open, at most 4 requests at a time); prices are kept a day in `localStorage.fpTcgPx`, set names a week in `fpTcgSets`. Binder and wishlist live in `fpState.binder` / `fpState.wish` (`{q, p, a, t}` / `{on, p, a, t}`; removals stay as `q:0` / `on:0`), and static.js `merge()` combines them card by card, newest `t` wins, so the Sync link carries them. Local screenshots mock TCGdex with Playwright routes (the cloud can't reach it).

42. **Writer's desk deadline calendar** (b, Dec 15, picked "deadline calendar"). `config.json` → `desk.items`: contests, labs and fellowships with dates copied from each official page (`url`, `checked`), or `est` text when the next dates aren't out (shown with an "Estimate" tag, never as a date). `build.desk_data()` drops passed dates and prints `DESK:` warnings in the build log when an entry has run out of dates or an estimate is over 120 days old: **update those by hand from the official page each year.** On the Screenwriting board, `desk.js` (lazy) shows a deadlines card: next deadline with a countdown, later ones, "I'm entering" picks (`localStorage.fpDesk`), related headlines, and an .ics calendar file with reminders a week and a day before. The briefing (`deskBrief`) adds a Writer's desk line for a picked deadline within 14 days (any deadline within 7 when none are picked). Tune (`deskPrefs`, `healHTML`, `subsHTML`) moved into `desk.js` too, to stay under the 150 KB budget.
43. **Feeds fix themselves** (b, Dec 15, picked "self-healing"). In `frontpage._refresh`, an RSS feed that errors or comes back empty (unless it filters by keywords) `HEAL_AFTER` (3) updates in a row switches to a backup: a news search `site:<its domain>` (`backup_for`; set `"backup": "<query>"` or `false` per source). Backup items keep the source's name, so votes and mutes still apply. The feed is retried every `HEAL_RETRY` (4) updates and switches back by itself. State in `cache.json` `heal`; events in `heal_log` (30 days) → `stories.json` `heal` → Tune's "Feeds that fixed themselves". The build log prints `BACKUP` lines. `tests/test_heal.py`.

45. **Section moods** (b, Dec 15: "I don't like calm", each section its own mood, Private "especially ya know"). `moods.css` (loaded after the inline styles, so its tokens win) gives every section in `GROUPS` an accent with light and dark values (`[data-mood=<slug>]`, slug = section name lowercased, non-letters to `-`), and a board's page opens with a `.mast` masthead in that section's style: Screen a cinema spotlight, Pittsburgh black and gold (teams in heavy caps with a gold bar), Leagues a field with yard lines, Science & tech graph paper, Money & ideas salmon pages, Play an arcade gradient, Odd slightly crooked, Home linen. On Today, section labels, kickers and the rule over each board take their section's color (`kick()`, `moodOf()`). Private is always after dark (deep plum, rose glow, italic serif), in either system theme. `<html data-mood>` is set in `renderList`. Moods only change looks, never ranking. `tests/test_moods.py`. The dead "Generate AI take" UI was removed to make room.

46. **Read here** (Dec 15): every story with an article link gets a "Read here" tab on its page: the article's own words as plain paragraphs (`rlExtract`), without the site's ads, pop-ups, autoplay or "you might also like". Fetched only when the tab is tapped (`readHere`, remembered per visit in `READ`), straight from the site or through b's relay. Sites that block it show a plain "Open it" link. A−/A+ sets the reading size (`localStorage.fpArt`, 15–25 px).

47. **Background from Wikipedia** (Dec 15): a story page lists up to 3 folded "Background" cards for the people, places and things its headline names (what it is, two sentences, a picture, a link). `context.js` (lazy, loaded when a story opens) finds names in the headline (`ctxNames`: runs of capitalized words, quoted titles; in Title Case headlines only parts of multi-word runs; first words, months and shouty words like WATCH skipped), looks them all up in **one** request to Wikipedia's API from the browser (`origin=*`, `Api-User-Agent: FrontPage/x`), and drops missing pages, disambiguation pages, name/year pages and the board's own subject. Cached per story per visit (`window.CTXH`). Labeled "from Wikipedia · check it's the same one". The cloud can't reach Wikipedia, so screenshots mock it. `tests/test_context.py`.

48. **Bait-y headlines rank lower** (Dec 15; b: Front Page beats social media because it doesn't engagement-bait or try to influence). `frontpage.bait(title)` flags **rage-bait** (`RAGE_RE`: "slams/rips/blasts <Someone>", "fires back", "sparks outrage", "furious", "unhinged"…; the verb must be followed by a capitalized name, so "car slams into" or "storm rips through" don't count) and **teasers** (`TEASE_RE`: "you won't believe", "here's why", "goes viral", "shocking"…, or shouting: two ALL-CAPS words of 5+ letters, "!!", "?!"). Sports verbs like "torches", "stuns", "shreds" are left alone. `importance()` takes 0.9 (rage) or 0.6 (teaser) off; stories.json carries `bait`, the meta line shows "rage-bait headline" / "teaser headline", and "Why it's here" says it ranks lower. Nothing is hidden. Tests in `tests/test_importance.py`.

49. **Lighter edition** (Dec 15; stories.json was 2.99 MB live, over budget). `build.slim` leaves out what the page can work out again and `fillS` (frontpage.html) puts it back on load: `source_kind` "rss", `feed` equal to `source`, `domain` equal to the link's own host (`plain_host`; ASCII hosts without a port only), `thread_url` equal to `url` (as before), the unused raw `score`, and `id`/`comments` on related reports with no discussion. A story's `key` is left out too when the page can rebuild it exactly from the link (`build.key_from_url`: lowercase ASCII host, plain path, no query, port or `%`; `tests/test_slim.py` runs the page's own `fillS` under node to check it matches `norm_url`), and the edition's text preview is 160 characters (was 200). Live: 2.99 MB → 2.80 MB after the first part. The PC server still sends everything. Also: at laptop widths (≤1380 px) the search box and sort menu are narrower, so Latest's header no longer pushes Refresh off screen.

50. **Anime: "If you like this, try"** (Dec 15). Every title in the Start here guide carries `like`: up to 3 of AniList members' top recommendations of the same kind (`anime.fetch_likes`: one `id_in` query per 50 titles, once a day with the guide; adult titles and blocked genres dropped by `safe()`; a failure leaves the guide without them). The explainer shows them as covers: ones in the guide open their own explainer, others link to AniList. `STARTER_VERSION` 5.

51. **Votes teach topics** (b, Dec 16): see b's rules above. PC-only AI settings moved from the main page into `desk.js` to make room (main page + shim 148.2 KB). Toasts wrap instead of cutting off.
52. **Search older stories** (Dec 16). Every headline that goes by is kept for 30 days in `cache.json` → `archive` (`build.archive_update`: time, title, link, source, board; first sighting wins; gallery boards left out), so it rides in actions/cache and never in git. Each build publishes one file per UTC day (`data/a/<day>.json`, `build.archive_files`) and lists them in `stories.json` → `arch` (`[[day, count]]`, newest first). A search shows **Older stories** under its results: a button the first time ("Search older stories too"), then `archive.js` (lazy) reads the days newest first, four at a time, showing matches as they come (links to the story, source, board, time), skipping anything already above (same link or headline). Later searches that visit reuse the loaded days. Hosted copy only. The build log prints `Archive for search: N stories over D days, X MB`. `tests/test_archive.py`.
53. **Discussion, together** (Dec 16). When a story is talked about in more than one place (its own thread, related reports, Hacker News or Lemmy threads found by link or headline), the Discussion tab opens on **Together**: every place's comments in one list, sorted by the usual best/new/old, each top comment saying where it's from (linked). Pills switch to one place (`DPLACE`, reset per story). Main page + shim 149.7 KB: **no room left**; anything new must go in a lazy file, or trim first.
54. **Private is newest first** (b, Dec 18: "sorted by upload date otherwise I'm just getting repeats of all the same stuff"). The stream is sorted by posting time, not taken in turns by source, and sources are asked for their newest posts (Lemmy `sort=New`, RedGifs `order=new`). A post shows only once no source with more pages could still have something newer (`pvEdge`: the newest of each such source's oldest loaded post), so "load more" fetches the next page from the 6 sources holding that line and only ever adds older posts at the end (`pvRelease`, tested in `tests/test_private.py`). Posts with no date (plain pages, preview-only picture boards) are dated by when this browser first saw them (`localStorage.fpPvSeen`, 30 days, `est`, no age shown), so they're new once and then sink. (The "Older than your last visit" line was removed Dec 18; b found it unneeded.) A source that answers late adds its newer posts at the top if you're still near the top, otherwise behind a sticky "N newer posts ↑" button.
55. **Private: picture boards keep their place** (b, Dec 18). List-page boards with no API carry no dates, so their posts sank under every dated source in the newest-first stream (b saw nothing from them). `pvBooruDates` reads the "Posted:" date of a few posts (kept in `localStorage.fpPvDates`) and places the rest between them by post number, one site at a time. Danbooru-style boards' pictures refuse requests that send no referrer, so their items carry `ref` and load with `referrerpolicy="origin"` (clips were fine).

56. **Conversations** (b, Dec 18: "the comments were always the best part of reddit"; b doesn't want a Lemmy account or to post anywhere, so this is the reading side). `talk.py` scores every pre-built discussion at build time for real back-and-forth: comments with 25+ words, replies to a *different* person, people and places, all on a log scale, never votes; rage-bait/teaser headlines and separate boards are left out. `data/talk.json` holds up to 8 picks (one per board) with a verbatim top comment and its best reply from someone else, plus `n` (comment count per pre-built discussion). `talk.js` (lazy, hosted only, through `tk()` in the page) draws **Best conversations** on Today under the top four (3 on phones, "More conversations"), with **Back to your conversations** above them: threads you've read (`localStorage.fpTalk`, `{key: {t, n}}`, 10 days) that have 3+ new comments. On a story page, comments posted since you last read it are marked **new** with a "N new comments since you read this" line and Jump; ☆ on any comment saves it to `fpState.ckept` (Sync carries it; `merge()` treats it like binder/wish, unsaved = `{off:1}`), listed under **Saved comments** in Saved. Comments carry `data-ts` so talk.js can find them. Build log prints `Best conversations:`. `tests/test_talk.py`. Five long code comments in frontpage.html were cut to stay under budget (149.5 KB).

57. **Better voices in the discussion** (b, Dec 18: Lemmy commenters feel like "reddit outcasts"; Hacker News discussion is "soooo much better"; b also misses the everyday "normie" voice, but never Twitter/X, and won't pay for anything). Places now count by quality: `talk.place_weight` (Lemmy ½, Bluesky 0.7, else 1) in Best conversations and its highlight, and Lemmy comments count half in Together's "best" sort (`substance`, via `c.from`). **MetaFilter** (`mefi` source type, `fetch_mefi`): front page and Ask MetaFilter on Curious & World, FanFare (TV/film talk) on Film & TV, and tag feeds on Pittsburgh, Philosophy, Books & History, Space & Nuclear. Front-page posts link to their article (so they cluster with news on the same link) and carry `mefi:<site>:<id>`; comments come from `<site>.metafilter.com/<id>/rss` at build time only (no CORS), so recent MeFi posts are always pre-built (`pick_prebuilt` `mefi_max` 25); at most 2 connections to MetaFilter. **Readers' comments:** any RSS item with `wfw:commentRss` (WordPress fan blogs etc.) gets `cfeed`/`ccount` (never `comments`, so clustering and ranking don't change; both left out of stories.json), and its discussion adds a "<source> readers" thread (`feed:<url>`), pre-built only. Comment feeds are read through `comment_feed_tree` (flat, oldest first, the post itself skipped, cached 80 min in `cache.json` → `cfeeds`, kept 4 days). Flat threads count a comment that names an earlier commenter as a reply (`talk.flat_exchanges`). The build log prints `Readers' comments and MetaFilter:`. `tests/test_mefi.py`. Not done: Tildes (no official feeds; would need page scraping), Bluesky reply search (needs a login).
**Update (Dec 18, first live build): MetaFilter blocks GitHub's servers** (403 on www.metafilter.com tag feeds and every thread's comment feed; only rss.metafilter.com post lists answered), so its sources were taken out of config.json. We don't route around blocks. The `mefi` fetcher stays in case that changes. Readers' comments work: the first build found 13 threads (Steelers Depot, Hackaday, Literary Hub, Marginal Revolution, Old House Dreams readers).
58. **Best conversations, spread out** (Dec 18): the first live pick was all Hacker News tech threads, so talk.json now carries up to 14 picks and `talk.js` shows one per section (`groupOf`) before repeating a section.
56. **Private: every source shows up** (b, Dec 18: only 6 of 65 sources in the picker). The Source picker lists every source that has sent posts, and picking one shows all of its posts, not only those already released into the stream. A site that refused a direct read once goes straight to the relay for the rest of the visit (`PV_VIA_RELAY`, halves requests for 33 links on one site); a 429 asking to wait more than 10 s fails instead of holding a place in line; picture-board dates give up after 12 s; a first page with nothing readable counts as can't-load, so it gets a tap-to-open link.
57. **Private: hide a post** (b, Dec 18). ✕ on every post's meta line hides it where it stands, with Undo (`pvHide`). Hidden posts are kept by picture (`pvKey`, so the same picture stays hidden under any tag or site) in `PV.hid` (newest 5,000), saved in `fpPrivate` and synced through the relay with the list. They stay in `PV_LIST` as empty hidden slots so positions line up when more load, and the viewer's arrows and swipes skip them. Not shown in ♥ Saved.
58. **Swipe** (b, Dec 18: the swipe deck "as its own tab"; Private itself stays exactly as it is). A **Swipe** button in Private's own tab row (after Everything, Pictures, Clips, Stories, ♥ Saved; b: "its own tab, within private") opens a full-screen, always-after-dark deck (`swipe.js`, lazy, after private.js) of the pictures and clips from b's Private list, read by its own loader (seeded from what Private already loaded this visit; never touches Private's stream). Drag right or double-tap = ♥ (also added to Private's ♥ Saved), left = less of this, up = skip; ← → ↑, z to undo, Esc; buttons for all of it plus Undo and Original. Clips autoplay muted (tap for sound). Every swipe nudges the post's source (×1.2), creator (×1.35) and tags (×1.15), held to 0.25–4, in `localStorage.fpSwipe` (this browser only, not synced); the deck picks the best-scoring post (tags count as a group, newer first, about 1 in 7 picks at random, never one source three times running). **Your taste** lists everything learned with +, −, Mute, forget, "forget all" (Undo) and "show swiped posts again". Batches of 50 with a pause card. Swiped posts are remembered (newest 5,000) so they don't come back. private.js items now carry `tags` and `by` where the source gives them (picture-board APIs, RedGifs, Lemmy, Bluesky, Mastodon), unseen in Private. `tests/test_swipe.py`. Main page + shim 149.6 KB.
59. **Swipe, round 2** (b, Dec 18). **No haptics** (b asked; a test checks). **Lean back** (▶ in the top bar, or l): hands-free; pictures hold 6 s with a thin timer line, clips play through once (up to 45 s), then the next fades in; passing marks a post seen but never teaches taste; one tap stops it. **Ambient glow:** two huge blurred copies of the current post behind everything, cross-faded, so the screen takes on its colors (no pixel reading, so no CORS trouble). **Mixes:** a named set of sources, creators and tags (`fpSwipe.mixes`, `mix`); while one is on, the deck deals only posts with at least one of them, still by taste, and loads pages from the mix's sources first. Picked from the top bar's menu ("+ New mix…") or the Mixes list in Your taste (Play, delete with Undo). b also asked for simulated people to chat with in Private (a fake group chat); declined: no made-up people (b's own rule), no sexual chat personas, and it would need a paid AI service. b turned down a read-only Lounge of real Lemmy comments ("no lemmy chat"). Don't re-pitch either.
60. **Swipe, round 3** (b, Dec 18: "optimize or enhance it however you want"; b said no to syncing taste across devices and to faster clip loading). **More like this:** the source, creator and tags on a card are buttons (`data-swf`); tapping one deals only posts that share it (`FOCUS`, a pill on the card with ✕), on top of any mix. **♥ Saved as a deck** ("♥ Saved (n)" in the mix menu, `SAVED`/`SQ`): your favorites newest first; swiping there never marks them seen or changes what's saved. **Recently passed** (the last 30, in Your taste): tap one to bring it back to the top. **Hold to look closer** (380 ms still press): the post fills the screen without caption or buttons until you let go. `.sw` uses `overflow:clip` so focusing a button can't scroll the deck.

61. **Private's other decks and finders** (b, Dec 23). All lazy, all browser-only, buttons in Private.
    - **This or that** (`versus.js`): eight posts, winners meet winners, one is left. Each choice moves only the features the two posts didn't share (`learn`), in its own store `fpVersus`, never Swipe's (b: "swipe's taste should be different"). Neither, undo, hold to look closer, Winners strip. Decks skip each other's seen posts (`SW.elsewhere`).
    - **Curveball** (`curve.js`): the deck that challenges b. swipe.js runs it as mode `curve` (own store `fpCurve`, Swipe's taste only read). `near(tag)` compares how common a tag is in b's sources and ♥s with those sites at large; `scout` searches the same tag-searchable sites (picture boards, RedGifs) for foreign tags; `reach` goes up with a ♥ and down with a left swipe. Cards say "Not your usual: #…". Muted things stay out. **Always include** (b, Dec 29; in Curveball's Taste panel): a list of words in `PV.must` (saved in `fpPrivate`, synced through the relay with the sources), searched on every tag-searchable site (`stock`); one card in every `T.every` (default 5) comes from it, entries taking turns (`due`), the second card of each visit at the latest, whatever b swipes. "a / b" is one entry with two spellings. Those cards don't move `reach`, and `PV_BAR` words are refused. b's words never go in the repo.
    - **Swipe:** All / Pics / GIFs / Clips (`T.show`, `kindOf`: a GIF is a .gif or a clip the site marks silent). `DRY` stops a filter that finds nothing from paging forever.
    - **Wall view** (`PV_WALL`), whole pictures in rows. The stream is still the default.
    - **More like my ♥s** and **Search stories** (`finder.js`). ♥s now keep `tags`/`by`; older ones are filled in from their sites. Story search: comma = and, slash = or, word stems; checks titles and descriptions, then reads stories 40 at a time (two at once per site) and keeps word counts in Cache Storage `fp-read-stories`. Extra index pages in `fpStoryPages`.
    - **Tag search for stories** (b, Dec 23): b's story site has coarse codes, but a separate site lets readers tag its stories finely. Its page pasted under Search stories is recognized by shape (`siteFrom`: `servers/GetTagList.php`, then the story address from its script) and kept as a source line ending in `#tags`, so it syncs. Tags are tapped to include, twice to leave out; `tagged()` intersects the per-tag lists (capped near 1,000 by the site) plus its own whole matches, and words can narrow further by reading. `TAG_BAR` removes tags involving minors from the picker, and stories carrying one from every result; if those lists can't be read, the search fails. Keep that.
    - **Gallery indexes** (b, Dec 24): addresses with `f_search`/`f_cats` are kind `gallery` (`pvGalleries`: cover, title, tags, date; before, the page reader took a 16 px icon). These sites ban fast readers and the relay's address is shared, so one page at a time, 3 s apart, first pages kept an hour in `localStorage.fpPvGal`, and a ban page stops all asking until it expires. Don't work around the ban. The search always adds `PV_GAL_NOT`, because list pages show only part of a gallery's tags.
    - **`pvOK` / `PV_BAR`:** anything tagged or titled as involving minors is dropped everywhere in Private. Never remove it.
    - b said no to a session length and a story shelf; collections maybe later; creator pages: explain first. Don't write b's search words or site names in the repo.

62. **The Game Room** (b, Dec 24, ideas 89 to 94: "all a new section"). Its own tab (view `room`, `play.js`, lazy; `world.json` is a public-domain Natural Earth outline read only by the map game). **Real or Onion** (ten headlines from the 30-day archive: The Onion vs UPI's odd news, the "Odd news" source on Weird Internet), **The news quiz** (`quizDeal`: a name that two or more outlets' headlines share, or a number, blanked out of a real headline; covers the 7 days before a Friday and changes on Fridays), **Put it in order** (Wikipedia's On this day, five events 12+ years apart, none with a year in the text), **Where on Earth** (three of `PLACES` a day; photo and text from Wikipedia), **Call your shot** (predictions in `fpState.calls`, so Sync carries them; one line on Today, from talk.js, when a day comes) and **The random door** (`DOORS`, hand-picked). Deals are seeded by date, so everyone's day is stable. No streaks, no leaderboards, no nagging: keep it that way. `tests/test_play.py`. The PC-only phone window moved to desk.js to make room.
63. **b's picks from the 100 ideas** (Dec 24; the list is https://claude.ai/artifact/3QGVfPunMC3qY9keGTRthh): built in rounds. What b picked, and the notes on each, are in project memory `front-page-100-ideas.md`.
64. **The Reading Room** (b, Dec 24, ideas 40, 41, 42, 45, 48). A tab (view `read`, `read.js` lazy, `reading.py` at build time → `data/read.json`). `ROOMS` in frontpage.html lists each room's view, name and file, and each file sets `window[view] = {open}`.
    - **The novel** (b: "fuck yeah"): 12 public-domain books (`SHELF`) from Project Gutenberg, cut at chapters into about 2,200-word installments (`installments`), served as `data/n/<book>/<i>.json`. Each book is asked for once, three per build at most, and kept in `books/` (git-ignored) with **its own actions/cache entry** (`fp-books-*`), not in cache.json. Never change the `path` of the `fp-cache-` step: that would lose the 30-day archive. List a book in `BOOK_VERSION` to have it cut again (its installment numbers may move). Your place is `fpState.novel` (Sync carries it); reading ahead is always allowed; Today shows one line only while you're mid-book and haven't read today's. No streaks.
    - **Art:** the Cleveland Museum of Art's open access API (CC0 highlights with the museum's own story), plus Wikipedia on the artist and movement. (The Art Institute of Chicago's image server refuses other sites, so not that one.) **No pottery or tableware** (`POTS`, `ART_TYPES`; b's rule). "Before you read" (`LOOK`) and the big questions (`QUESTIONS`, one a week, both sides, a Stanford Encyclopedia link) were written by Claude; the page says so for the questions.
    - **Long read:** Longreads' feed, one each Sunday. **Poem:** PoetryDB, 30 lines at most, one a day.
    - The build log prints `Reading Room:` and `novel:` lines. `tests/test_reading.py`.
65. **Around Town** (b, Dec 24, ideas 17, 18, 19, 20, 22, 23, 24). A tab (view `town`, `town.js` lazy, `town.py` at build → `data/town.json`). Everything is a public record or calendar, no keys: events (Downtown Partnership's WordPress API and WQED's calendar), street closures, 311 and kitchen inspections (WPRDC open data), transit alerts (PRT's official alerts feed, the plain-text `?debug` form), air (Open-Meteo) and smells (Smell PGH), council agendas (Legistar), and PennDOT headlines for tunnels and bridges.
    - Council titles are shortened **by rule** (`plain`), never by AI, and the official wording is always one tap away. 311 leaves out police, homeless and other private matters (`PRIVATE`). Kitchens list only closures and consumer alerts, say when a place later passed, and say so plainly when the county's file is more than 60 days old (it stopped July 28, 2026).
    - Each part has its own refresh hours in `fetch` and keeps its last good copy in cache.json. Your lines and neighborhood are in `localStorage.fpTown`, this browser only. The build log prints `Around Town:`. `tests/test_town.py`.
    - Room tabs are listed in `ROOMS` in frontpage.html: `[view, name, file]`.

66. **At the Movies** (b, Dec 24, ideas 1, 2, 4, 5, 6). A tab (view `film`, `film.js` lazy, `film.py` at build → `data/film.json`), plus one closed "Screenplays to read" shelf at the bottom of the Screenwriting board (`scriptShelf` in desk.js; reads film.json only when opened).
    - **Big screen:** Row House Cinemas' own dated pages (two theaters, eight days, one request a second, every 8 hours); the Harris Theater's films come from Around Town's calendar. Their site also has a ticketing API: don't use it. **AMC, Cinemark and Phoenix are links only**: AMC refuses programs, Phoenix's robots.txt closes its theater pages, and AMC's API needs a key. b asked for their showtimes; don't work around it.
    - **Money:** films from Wikipedia's "List of American films of <year>" (this quarter and last), gross and budget from each film's infobox, a week's change from our own daily copies (`hist`), and the weekly number one. 2.5× budget is a labeled rule of thumb.
    - **Awards:** `SHOWS` lists each award with its possible Wikipedia page names; `read_award` reads picture, director and screenplay, won or nominated. A show with no page yet is just missing.
    - **Taste trainer:** `flix.json` (188 movies, 105 shows; one-word descriptions written by Claude and labeled so). Two titles, tap the one you like more; learns only from what the two don't share. After 8 choices: a double feature (one you know, one you don't) and picks. State is `fpState.flix`, synced. Posters from Wikipedia and TVmaze in the browser.
    - The build log prints `Movies:`. `tests/test_film.py`. Rooms' view names now come from `ROOMS` (`RM`), so a new room needs only its `ROOMS` entry, an `<option>` in `#view`, a mood, and its files in build.py and frontpage.py.
67. **The Sports Desk** (b, Dec 24, ideas 30 to 34). A tab (view `sports`, `sports.js` lazy, `sports.py` at build → `data/sports.json`).
    - **What's on:** read live in the browser from ESPN's public scoreboards (one request per league per day shown; again each minute only while games are on and the tab is visible). b's teams first; college slates show ranked and national TV games, then "Show all". Forecasts come from `LG()`: ESPN ids are the Ledger's ids. Always labeled as the model's.
    - **Playoff math:** runs the Ledger's own `playoff-sim.js` and `league-sim.js` with its `nfl-playoffs.json` / `nhl-playoffs.json`, read from `DATA.ledger.base` in a Web Worker. If the Ledger changes those, the card hides itself.
    - **This day:** `blackgold.json` has dated moments (written by Claude, dates checked against Wikipedia) and every Steelers score since 1999 (nflverse, CC BY 4.0; add each finished season by hand). Past Penguins seasons are read four per build and then kept in cache.json (`sports.pens`).
    - **The future:** Steelers first and second years (ESPN), Penguins 24 and under (NHL API, no CORS so build only), Pirates rookies, farm and new draftees (MLB Stats API, a few dozen small requests a day; keep it light, their terms bar bulk use). Order is a plain formula stated on the page, never called a scout's view. Headlines naming a player come from the 30-day archive. No contract source for the Penguins or Pirates, so only drafted Steelers show how long they're signed.
    - The build log prints `Sports Desk:`. `tests/test_sports.py`.
    - A room's "Show all" button may use class `more`; the page's own handler is limited to `.c .more` (it used to remove any `.more` button, which broke Movies and Around Town).
68. **Mission Control** (b, Dec 24, ideas 52, 53, 54, 57, 59, 60, 61). A tab (view `mission`, `mission.js` lazy, `mission.py` at build → `data/mission.json`).
    - **The sky** is computed in the browser for the weather place: planets from JPL's approximate elements, the Moon from a short series, station passes from CelesTrak's orbit data with a Kepler + J2 propagator (within about 11 km of SGP4 for five days). `tests/test_mission.py` checks them against JPL Horizons and SGP4; keep those numbers. Passes are only listed when it's dark here, the station is in sunlight, and it climbs past 20 degrees. Meteor showers are a fixed yearly list.
    - **Launches:** Launch Library 2 (free, 15 requests an hour per address; we ask every 2 hours). **Probes:** JPL Horizons, one at a time, once a day; the page ticks the distance forward. "On the phone right now" is NASA's public Deep Space Network feed, read live.
    - **AI scoreboard:** LMArena's published leaderboards on Hugging Face. The page says people vote blind, says when it's too close to call, and says that Claude is a contestant and built the page. Keep that line.
    - **Who got hacked:** Have I Been Pwned (CC BY 4.0, credited). Sensitive sites are left out (`breaches`). **Update your stuff:** CISA's list of holes under attack plus endoflife.date versions; b's devices are in `localStorage.fpStuff`, this browser only.
    - **Python puzzle:** `puzzles.json`, 48 written by Claude, one a day, no streaks. A test runs every one and compares the answer.
    - The build log prints `Mission Control:`.
69. **The Kitchen Table** (b, Dec 24, ideas 62, 63, 67, 69, 74, 77). A tab (view `kitchen`, `kitchen.js` lazy, `kitchen.py` at build → `data/kitchen.json`). Not to be confused with `kitchens`, the restaurant inspections in town.py.
    - **Prices** (b: "we could lowkey become our own source for pittsburgh inflation"): AAA's daily gas average for seven cities (four state pages once a day, 10 s apart because their robots.txt asks; never more), kept day by day in cache.json `kitchen.gas.h` as our own record; Zillow's monthly rent index for all eight, Athens, Ohio included; BLS average grocery prices, US only because the Northeast series stopped; BEA goods price levels through FRED (Cleveland's code changed and has no series). BLS allows 25 requests a day without a key: one is used.
    - **Your basket:** b's own price notes in `fpState.basket` (synced; a removal stays as `{off:1}`). `index()` gives a personal Pittsburgh inflation number once three things have been noted twice, 30+ days apart. No other people's prices, no invented ones.
    - **Numbers to watch:** 2027 dates in `almanac.json`, copied from BLS, BEA, Census and Fed calendars. **Each December, add the next year** (`year` and every `d`); the section hides when it runs out.
    - **Scams:** FTC alerts and the Attorney General's posts (WordPress API). The "how it opens" lines are Claude's examples, matched by subject, and say so.
    - **Garden:** 24 half-month entries; seed dates from Phipps's Pittsburgh calendar. **Trout:** the Fish and Boat Commission's own schedule page, eight counties, once a day; 2027 opening dates are `SEASON` in kitchen.js (update yearly). **Workout:** `fpState.moves`, a log with no streaks.
    - The build log prints `Kitchen Table:`. `tests/test_kitchen.py`.
70. **Side B** (b, Dec 24, ideas 78, 80, 83, 84, 85, 86). Music and video games: a tab (view `sideb`, `sideb.js` lazy, `sideb.py` at build → `data/sideb.json`).
    - **Where the beat came from:** `beats.json`, 49 pairs picked by Claude and checked against Wikipedia's page for each song. Previews are Apple's (public search from the browser; `match()` insists on the right title and artist, else a YouTube search link). Never host audio.
    - **New from your artists:** `fpState.artists` (Apple artist ids, synced), looked up in the browser twice a day at most and cached in `localStorage.fpMusic`; Apple allows about 20 lookups a minute.
    - **Free games:** GamerPower, only Epic, Steam, GOG and itch.io, NSFW dropped, plus Epic's own "next" date. **Deals:** CheapShark, half price or less, 5,000+ reviews, 85%+ liked.
    - **Still playing?** Steam's live player counts for `PLAY` (each day's high kept a week); leave out games whose servers have closed. **Records:** speedrun.com (CC BY-NC), 42 games once a day, 0.7 s apart.
    - **Backlog picker:** `fpState.games`, picked by `choose()`. The build log prints `Side B:`. `tests/test_sideb.py`.
71. **Passport** (b, Dec 24, idea 51: "lets gamify it a bit more might be worth its own tab"). Languages: a tab (view `lingo`, `lingo.js` lazy, `lessons.json`; nothing at build time).
    - Six languages (Italian, Spanish, Slovenian, German, Japanese, French), each a train line of ten city stops. A stop is ten words, three sentences and one tip, the same ten subjects in every language. All written by Claude and labeled so. In `lessons.json` a word row is `[english, it, es, sl, de, ja, fr]`; Japanese cells are `text~how it sounds`; word and sentence cells may list other right answers after ` / ` (accepted, never taught, never offered as a wrong option; for Japanese they go in the sound part). To add a language, add a column and a `langs` entry in the same place, and `LN` in lingo.js if Wiktionary calls it something else.
    - A ride mixes reading, pairs, sentences, listening and typing; missed ones come back until right; finishing stamps the passport (filled in with one miss or none). Every stop is open from the start. **Rush hour** is a one-minute round. Words come back after 1, 3, 7, 14, 30 and 60 days (`WAIT`), offered as "Freshen up", never pushed. No streaks, no hearts, no reminders: keep it that way.
    - Speech is the device's own voice (`speechSynthesis`), only ever when tapped; no voice for a language means no listening questions. "Read something real" is the stop's Wikipedia article in that language, and a tapped word's meaning comes from Wiktionary.
    - State is `fpState.lang` (synced): `it:3` = stop 4 (`s` stamp, `b` boxes, `d` due days), `it:rush`, `on`. `tests/test_lingo.py`.
    - Fixed alongside: in every room tab, Enter, j, k, s or h used to act on a story left over from Today (`CURRENT` is now emptied there), and Enter on a focused button no longer also opens a story.

72. **Quality round on the new tabs** (Dec 24, no new features).
    - **Main page trimmed** from 149 to 134 KB: `build.lean` drops whole-line comments, and Private's full-screen viewer moved to `private.js`. Older notes above that say there's no room are out of date.
    - **One stamp for all code:** the build hashes every code file and puts it on `static.js`, `moods.css` and each lazy file (`?v=<stamp>`), so a new page never runs with an old cached file. Every `.js` file is copied by itself; a new JSON data file must be added to `DATA_FILES` in build.py.
    - **Jump row** (`.jump`): on phones, a room with four or more `<section>`s that have a `.kicker` gets shortcuts to them under its masthead, built by the page itself. Passport opts out. The active tab is centered in the tab strip.
    - Scam blurbs end at a sentence (`kitchen.short`), transit dates read as words (`town.dates`), joke record categories are skipped, and Passport accepts other right answers.

73. **Source check** (Dec 24). Read the logs of builds across Dec 14 to 24 for sources that never recover.
    - Swapped: Otaku USA (the magazine closed) for Anime Trending; Project Gutenberg's daily feed (always empty) for Standard Ebooks' new releases; the Cushvlog news search (never found anything) for the Chapo Trap House podcast feed, which is Matt Christman's show.
    - A `news` source with `max_age_days` over 3 now searches that far back, for subjects that are quiet most days (contests, 80s design, trout).
    - Lemmy topic lookups are kept 3 to 9 days, a different length for each topic, and an old answer is used when a lookup fails. They used to run out together, so one build a day hit the server's rate limit and took 11 to 13 minutes.
    - Blog of the APA answers runners with 429 or times out on some days; its backup search covers it.
    - About 27 "not OK" sources in the count are optional Lemmy topics with no community. That's expected.
    - Checked Dec 30: 294 of 298 builds since then finished, 2 to 8 minutes each, so the daily slow one is gone. Three hung until the 20-minute limit. `read_all` now gives up on a site that trickles its answer (a likely cause, not proven), and a build still going after 10 minutes prints what each thread is waiting for: look for "Thread 0x" in its log.
    - **Cause found** Dec 31, when it hung again: Google News was turning searches away, and all 130 waited and retried in line. Once a site has refused or timed out on `HOST_GIVE_UP` (4) requests, the rest of that build's are skipped, those sources show their last good copy, and the log says `GAVE UP on <site>`.

74. **Easier to read** (Dec 25; the sections from before Dec 24, polish only).
    - **Contrast:** `--faint` (source, age, counts, notes: most small text) was 3.2:1 to 4.2:1; now 4.6:1 or better on `--bg`, `--panel` and `--sunk`. Undo in the toast was the accent on the inverted background (1.9:1 in dark mode); it now takes the toast's own color. `tests/test_access.py` checks tokens and every mood in both themes.
    - **Headlines are links** (`hla`): use it for any new headline. A tap or Enter opens the story here; a new-tab click opens the source. Board names and the logo are buttons.
    - **Focus:** `keepFocus` puts the keyboard back on the same button after a redraw; opening a story focuses `#detail`, closing it returns to where you were (`OPEN_AT`). `overlay(el)` makes the page behind a sheet or dialog inert. Any `body > .modal` gets a name, a ✕ and focus from one observer (not in Private).
    - **Phones:** 40px targets for older sections come from one rule in the 900px block; it leaves Private out. Replies no longer indent under the avatar. In lists the board has its own line above source, age and comments. A long story text folds with "Show all of it" instead of scrolling in a small box.
    - `cut()` ends previews on a whole word. Latest, Unread, Saved, Hidden and search have a heading (`.pg-h`); Wallpapers has the Pictures masthead.

75. **Easier to read, the Dec 24 tabs** (Dec 25, polish only; same checks as 74).
    - `rooms.js` loads with the first room opened. It draws the `.jump` row (moved out of the page) and keeps the keyboard's place: rooms redraw parts of themselves, so after a tap it goes to the button's new copy, to the first new line after "Show all", or to the part's heading. A room can still place focus itself; this only acts when focus was lost.
    - Links inside a sentence are underlined in every room, by one rule at the end of `moods.css` (add a new room's class there); list headlines stay plain.
    - Right and wrong answers in Passport and the Game Room carry ✓ and ✗. In Passport they were both blue-green.
    - Folded lists in the Kitchen Table and Side B show their arrow again (a `display:flex` summary hides it).
    - **j and k** walk the list as it stood when you started reading (`WALK`, `stepTo`), because a read story moves.

76. **Live check** (Dec 30), in the built-in browser on b's PC, desktop and phone sizes: every tab opened, no errors, nothing off screen, no broken pictures. Two fixes: a running match page ("Aston Villa vs Liverpool LIVE") had been Today's lead, so `MATCH_LIVE_RE` takes 1.5 off its importance; Around Town drops listings whose only name is a date (`DATE_ONLY`). When one of its two calendars refuses a build, that calendar's events are kept from the last copy and it is asked again within the hour (`part`); before, half the list vanished for six hours.

77. **Your commute** (b, Dec 31: "tell me when to catch the bus in the morning and when to leave work"). The first card in Around Town, plus one line at the top of Today from two hours before you'd leave until your latest, and from 75 minutes before the end of work to an hour after (`busSlot`, `BUS.today`). `bus.py` at build, `bus.js` lazy.
    - **Timetable:** Pittsburgh Regional Transit's GTFS zip (about 20 MB; `config.json` → `transit`), asked for every 12 hours with `If-Modified-Since`, turned into one small file per line in `data/bus/`. The files live in `transit/` (git-ignored) with their own actions/cache entry (`fp-transit-*`). A broken download never replaces good files. Build log: `Bus times:`.
    - **License:** b accepted the agency's Developer License Agreement on Dec 31, 2026. It asks for its notice wherever the data shows (`NOTICE`, "About these times"), no agency logos, and no altering of the data. Keep all three.
    - **Live arrivals:** the TrueTime GTFS-realtime feeds (no key) refuse cross-site reads, so they come through b's own relay, only while a ride is within an hour and the page is on screen. `decode()` reads the protocol buffer. Trip ids match the timetable's; the T's live feed numbers some stops differently, so a stop's place in line is the fallback. Predictions reach about 30 minutes ahead. No relay means timetable only, and the card says so.
    - **Settings** are in `localStorage.fpTown.commute`, this browser only, and move by a setup link (`#commute=…`, handed on by static.js, checked by `clean()`). **b's stops, workplace and hours never go in this repo, the site's data or this file.**
    - Several ways to get there sit side by side, each walked or driven to. No transfers yet. A saved stop id can disappear when the agency changes its service (the timetable names its own last day); the card then says no rides, and b picks the stop again. `tests/test_bus.py`.

## Backlog (in rough order)

1. ~~**Check the first build after PRs 8 and 9.**~~ Done Dec 11 (see Build and test). Still open: Riverhounds has only news searches; the new Blog of the APA and Legal Sports Report feeds need a look in the next build log.
   Original notes: Prune or fix any failing feeds among the new Philosophy, team and league sources:
   - Philosophy: Aeon, Psyche, Daily Nous, SEP, 3 Quarks Daily, The Point, PhilPapers, Philosophy Bites, Partially Examined Life, New Work in Philosophy.
   - Teams: Steelers Depot, Pirates Prospects, Black Shoe Diaries.
   - Leagues: ProFootballTalk, Guardian Football.
   - Lemmy topics: pennstate, collegebasketball.
   - Riverhounds has only news searches; look for a better source.
   - Also confirm the build got faster with Lemmy home servers. It took about 414 seconds before.
2. ~~**A Gambling / Sports betting board**~~ Done as Betting & Odds (PR 11). b followed r/gambling. Possible sources: Action Network, Covers, VSiN, Lemmy, and news searches on lines and odds.
3. ~~**Tie it to Diamond Ledger**~~ Done in PR 12. Next steps: ~~a Ledger card on Today~~ (PR 27, "Your teams"); ~~college basketball~~ (PR 35); MLB in season (`desk.json`). The live Ledger is built by the engine's `tools/cloud_refresh.py`; the viewer repo's `preview/` folder is a stale October copy, so never read it.
   Original notes:
   - Viewer repo: `clone9786/diamond-ledger`, on GitHub Pages, refreshed about every 30 minutes from `clone9786/diamond-ledger-engine`.
   - The viewer publishes static JSON under `preview/data/`, for example `nfl.json`, `nba.json`, `college-football.json`, `joint-nfl.json`/`joint-nhl.json`, `headlines-*.json`, `home-summary.json`, `desk.json` and `mlb-results.json`. Check the exact published Pages paths before using them.
   - Ideas:
     - Show the Ledger's current forecasts and picks for upcoming games on the betting board and on team and league boards.
     - Link stories about a matchup to its Ledger page.
     - Add a "Ledger" card on Today.
   - Front Page's build can fetch that JSON. Don't change the ledger repos unless a tiny change is clearly needed, and then only as a draft PR for b.
4. ~~**Leftover subs.**~~ PR 13 added about 20 real replacements (news searches, fact checks, HN) and honest `covers` on existing feeds. What's left is mostly joke and meme subs (baneposting, iamverysmart, CrazyFuckingVideos…) with no real non-Reddit equivalent; leave them board-only unless a real community appears.
   Original note: About 52 subs are covered only by their board, not by a direct source. Tune lists them. Find real replacements where any exist.
5. **Faster builds and better photos.** Image extraction exists; check that photos show up live.
6. **Bring the PC copy in MyCodex up to date** with the repo, or tell b the hosted site replaces it.
7. **Phase 2** when b asks.

## Next-level ideas (past the backlog; pick by value to b)

- **Story pages that understand the story.**
  - ~~Group coverage of one event across sources with a timeline~~ (PR 29).
  - ~~Show "what's new since you last looked" for developing stories~~ (Follow, PR 33).
- **A morning edition.** An optional daily digest page (or a PWA notification, with no accounts) built from the boards b reads most. b has to say yes to notifications.
- **Better discussion.**
  - ~~Rank comment threads by substance; collapse jokes into one line~~ (PR 35).
  - ~~Show where the same link is being discussed across platforms side by side~~ (PR 53, Together).
  - ~~Best conversations, new comments since you looked, saved comments~~ (56). b said no to replying through Lemmy (Dec 18); don't re-pitch accounts.
- **Personal signal without a feed algorithm.**
  - "More like this" and "less like this" at the topic level, not only the source level.
  - Show why each story is on the page ("because you boosted X").
  - Keep it transparent and easy to reset.
- **Offline and speed.**
  - ~~A service worker that caches the last edition~~ (PR 25).
  - Split `stories.json` by board so phones load less.
- ~~**Search over the archive.**~~ (PR 52.) Next: full text, not just headlines.
- **Saved → reading list.** Save comments too, add read-later with notes, and export.
- **Screenwriter-specific.** A writers' desk board with contests and fellowship deadlines from public feeds, and loglines and trades (Deadline, Variety, The Black List blog) when legal feeds exist.
- **Phase 2 bridge.** Let b post a comment through a PieFed/Lemmy account b controls, but only after b creates the account themselves and asks for this.
