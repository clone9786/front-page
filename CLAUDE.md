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

- **No fake users or personas, ever.** The comments shown are real people from the source thread, Hacker News, Lemmy or Bluesky. A labeled AI summary was allowed.
- **The AI take is off for good: b won't pay for an API key.** GitHub Models, the free option, was retired on July 30, 2026. The AI tab is hidden unless a take exists. Don't suggest paid keys.
- **A balanced front page.** b hated Reddit's dozen big subs taking over, and wants every board covered evenly.
  - Ranking is a weighted round-robin, by board and then by source.
  - On the front page, a section with more than 4 boards counts as 4 boards (`GROUP_CAP`).
- **No vote counts shown.** b's ▲▼ votes only reweight sources: ×1.5 or ÷1.5, clamped to 0.15–4. Undo and reset live in Tune.
- **Mobile matters.** b reads on their phone a lot. The layout has a 900px breakpoint and a bottom nav.
- **Iterate on your own.** b's words: "lets continue to reiterate flesh it out improve it both design and functionality and take from zero to one taking the next step and thinking beyond that to go to the next level".
  - Keep going round after round without waiting.
  - Send b short updates with before and after screenshots at real milestones, not for every PR.
  - b said Front Page is already "better functionality than reddit".
- **Standing approval:** merge your own Front Page PRs in this repo once tests pass, without asking. Report only notable results. Anything outside this repo needs b's OK.
- **Don't sign up for anything** or create accounts for b.
- **The site and board list are public** (b knows). Personal state stays in the browser's localStorage. Keep secrets out of the site: a test fails on any `sk-ant-…` pattern.
- **About b:** a Pittsburgh screenwriter who also codes. Their teams are the Steelers, Penguins, Pirates, Riverhounds, Pitt and Penn State. b has other interests too; see the boards.

## Architecture

| File | What it does |
|---|---|
| `frontpage.py` | Stdlib-only fetchers and the local server (PC version). See the notes below the table. |
| `build.py` | The hosted build. Runs every fetcher, writes the static site to `FP_OUT`, pre-builds discussions for the top 3 stories per board into `data/d/<hash>.json`, and writes `data/stories.json` (stories, health, `subs` coverage). Exits 1 if every source fails. |
| `frontpage.html` | The whole UI, one file, used by both versions. See the notes below the table. |
| `static.js` | The hosted shim. Fakes `/api/*` in the browser (`window.FP_SHIM`), keeps state in localStorage (`fpState`), and runs Sync links (`#sync=` gzip/base64url, merged by union). Fetches live HN, Lemmy and Bluesky threads from the browser. Also the hosted Settings modal. |
| `config.json` | The boards. Each has `name`, `reddit` (the old subs it replaces) and `sources`. Also holds the `hosted` build limits. Edit it to add, fix or remove sources. |
| `.github/workflows/publish.yml` | Runs on cron `7,37 * * * *`, on dispatch, and on push to main. Concurrency groups are set per job. `cache.json` carries between runs through actions/cache (`fp-cache-<run_id>`). Deploys a Pages artifact and never commits data. A `next` job sleeps 25 minutes and re-dispatches, but only if no newer run exists, because the cron is unreliable. |
| `.github/workflows/tests.yml` | Runs unittest and `node --check static.js` on PRs and on pushes to main. |

Notes on `frontpage.py`:

- Source types: `rss`, `news` (Google News RSS search, `site:` works), `lemmy` (exact community), `lemmy_topic` (finds the biggest matching communities; `optional:true` skips quietly when none exists), `hn_front`, `hn_search`, `bsky_search` (needs a Bluesky login, off by default).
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
- Sources that keep failing:
  - Cardiac Hill: connection reset.
  - National Parks Traveler: 503.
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

## Backlog (in rough order)

1. **Check the first build after PRs 8 and 9.** Prune or fix any failing feeds among the new Philosophy, team and league sources:
   - Philosophy: Aeon, Psyche, Daily Nous, SEP, 3 Quarks Daily, The Point, PhilPapers, Philosophy Bites, Partially Examined Life, New Work in Philosophy.
   - Teams: Steelers Depot, Pirates Prospects, Black Shoe Diaries.
   - Leagues: ProFootballTalk, Guardian Football.
   - Lemmy topics: pennstate, collegebasketball.
   - Riverhounds has only news searches; look for a better source.
   - Also confirm the build got faster with Lemmy home servers. It took about 414 seconds before.
2. **A Gambling / Sports betting board** (b asked on 12-11). b followed r/gambling. Possible sources: Action Network, Covers, VSiN, Lemmy, and news searches on lines and odds.
3. **Tie it to Diamond Ledger**, b's own sports forecast site.
   - Viewer repo: `clone9786/diamond-ledger`, on GitHub Pages, refreshed about every 30 minutes from `clone9786/diamond-ledger-engine`.
   - The viewer publishes static JSON under `preview/data/`, for example `nfl.json`, `nba.json`, `college-football.json`, `joint-nfl.json`/`joint-nhl.json`, `headlines-*.json`, `home-summary.json`, `desk.json` and `mlb-results.json`. Check the exact published Pages paths before using them.
   - Ideas:
     - Show the Ledger's current forecasts and picks for upcoming games on the betting board and on team and league boards.
     - Link stories about a matchup to its Ledger page.
     - Add a "Ledger" card on Today.
   - Front Page's build can fetch that JSON. Don't change the ledger repos unless a tiny change is clearly needed, and then only as a draft PR for b.
4. **Leftover subs.** About 52 subs are covered only by their board, not by a direct source. Tune lists them. Find real replacements where any exist.
5. **Faster builds and better photos.** Image extraction exists; check that photos show up live.
6. **Bring the PC copy in MyCodex up to date** with the repo, or tell b the hosted site replaces it.
7. **Phase 2** when b asks.
