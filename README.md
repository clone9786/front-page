# Front Page (personal Reddit, v0.6)

A Reddit-style front page with no accounts, no ID and nothing to ban: balanced stories from about 235 sources across 24 boards, with real comments from Hacker News, Lemmy and Bluesky.

It runs two ways from the same code:

- **Hosted (phone, anywhere):** https://clone9786.github.io/front-page/ . A GitHub Action fetches every feed about every 30 minutes and publishes a static site to GitHub Pages. No PC needs to be on.
- **On the PC:** double-click `Open Front Page.cmd` (http://localhost:8765). Same page, plus on-demand AI takes.

## Hosted copy
- **Public:** the page, this repo and the board list can be seen by anyone with the link. What you read, save, hide and mute stays in your browser's storage and is never uploaded.
- **Phone and PC in step:** press **Sync**, copy the sync link, and open it on the other device. It merges (nothing is lost). There's also a paste box and a backup file.
- **Comments:** the busiest stories on each board have their discussion pre-loaded at build time. Anything else is fetched live from Hacker News, Lemmy and Bluesky when you open it. If a site won't allow that, the thread link still works.
- **Edit boards:** change `config.json` here on GitHub. Saving it to `main` rebuilds the site.
- **Optional secrets** (repo Settings > Secrets and variables > Actions):
  - `ANTHROPIC_API_KEY`: turns on labeled AI takes for the busiest stories, capped by `hosted.ai_takes_per_day` in config.json (default 40, about 5 cents each). The key only lives in GitHub's secret store and is never written into the site.
  - `FP_BSKY_HANDLE` and `FP_BSKY_APP_PASSWORD`: turn on the Bluesky search sources (use an app password, never your main one).
- **How it's built:** `build.py` reuses the fetchers in `frontpage.py` and writes `site/`, and `.github/workflows/publish.yml` deploys it. No story data is committed, so the repo stays small; a small `cache.json` (last good copy per source) is carried between runs in the Actions cache.
- **Test:** `python3 -m unittest discover -s tests` (offline, no network).

## On the PC
**Start it:** double-click `Open Front Page.cmd`. A window opens (leave it open) and your browser goes to http://localhost:8765. The first fetch takes about 20 seconds.

**Check sources without the browser:** `python frontpage.py --fetch-only` prints which sources work.

## What's in it
- **Today** (the default): an edition, not a stream. A lead story, four top stories from different sections, then a short front for every section (a picture story plus three headlines), unread first. **Latest** is the plain balanced list. **Sections** groups the 24 boards like a newspaper. On a phone, these live in the bottom bar; the reading view is full screen.
- Pictures come from the feeds themselves (RSS media tags, Lemmy thumbnails, Bluesky link cards). Light and dark follow your phone or PC setting.
- **Boards** (like subreddits) defined in `config.json`.
- **24 boards, about 235 sources**, built from your old subreddits. Each board's `reddit` list in config.json notes which subs it replaces.
- **Source types:** `lemmy_topic` (finds the biggest Lemmy/PieFed communities for a word, so dead community names fix themselves), `lemmy`, `rss`, `news` (Google News search), `bsky_search` (Bluesky posts that share links, with their replies as comments), `hn_search`, `hn_front`.
- **Balanced front page:** every board gets a turn, and inside each board every source gets a turn, so no big feed drowns out the small ones. Popularity only decides order *within* one source. Vote counts are hidden.
- **Sorts:** Balanced, New, Top today, Top week, Most discussed. The same link from several places is merged into one story.
- **Your controls:** ▲ gives that source about 1.5x as many turns per vote, ▼ hides the story and gives its source fewer turns (a toast confirms each, with Undo). **Tune** lists every boosted or demoted source with reset buttons, plus muted words and sources. Save, hide. Stored in `state.json` on the PC or the browser on the hosted copy.
- **Discussion view:** real comments from the story's own thread, the same link discussed elsewhere (Hacker News, Lemmy, Bluesky), published takes from your RSS sources that link to it, and an optional **AI take** (paid API key, off by default; its tab is hidden unless a take exists) that is labeled as AI and built only from the real comments.
- New Lemmy accounts (under 2 weeks old) are flagged in comments.

## Turn on the AI take
1. On the PC, click **Settings**.
2. Follow the link to console.anthropic.com, sign in, add a few dollars of credit, and create an API key.
3. Paste the key, tick "Turn on the AI take", press **Save**, then **Test**.
Each take costs roughly 5 cents and is built only from the real comments on that story. The key stays in `ai_key.txt` on this PC.

## More real comments
News stories usually have no comment thread of their own, so the app now searches Hacker News and Lemmy for posts about the same story (matched by headline, not just by link) and pulls in up to three of those threads.

## If a site is down
Each source keeps its last good copy, so a dead feed or a dropped connection no longer empties a board. The Sources list marks those as "showing last good copy".

## Files
- `frontpage.py`: fetcher and local server (Python standard library only)
- `frontpage.html`: the reader page
- `static.js`, `build.py`, `.github/workflows/publish.yml`: the hosted copy
- `config.json`: boards and sources
- `state.json`, `cache.json`, `phone_key.txt`, `ai_key.txt`: created as you use it (keep these private)

## Bluesky (optional)
Bluesky search needs a login. If you have a Bluesky account, make an app password (Settings > Privacy and security > App passwords) and put your handle and that app password in `bluesky_login` in config.json. Without it, Bluesky sources show as "off", not failing.

## If the page looks out of date
`Open Front Page.cmd` now closes any older copy still running. If you ever see a red "older copy" banner, close every Front Page window and open it again.

## On your phone without the hosted copy
1. Start Front Page on the PC and click **Phone**. It shows a private link.
2. Send that link to your phone (text or email yourself) and open it while on home Wi-Fi.
3. Add it to your home screen (iPhone: Share > Add to Home Screen; Android: menu > Add to Home screen). It opens like an app.
4. First time only: if Windows asks to let Python use networks, choose **Private networks** and Allow.

**Away from home:** install Tailscale (free) on the PC and the phone and sign in to the same account. Restart Front Page; the Phone button then shows a second link that works anywhere. The PC must be on with Front Page running.

Only devices that opened the private link can get in. To lock out every phone, delete `phone_key.txt` and restart (a new link is made). To turn phone access off completely, add `"phone_access": false` to config.json.

## Keyboard (PC)
j / k next and previous story, o or Enter open, s save, h hide, / search, Esc close.
