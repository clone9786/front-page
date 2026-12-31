"""Build the hosted (GitHub Pages) copy of Front Page.

Runs in GitHub Actions on a schedule. It reuses frontpage.py's fetchers, then
writes a static site to ./site:

  site/index.html            the same page as the PC version, plus static.js
  site/static.js             stands in for the PC server inside the browser
  site/data/stories.json     every story, balanced and clustered
  site/data/d/<id>.json      pre-built discussions for the top stories per board
  site/manifest.webmanifest, site/icon.png

Nothing is committed. cache.json (last good copy per source, matched Lemmy
communities, AI takes) is carried between runs with actions/cache.

Optional repository secrets:
  ANTHROPIC_API_KEY        turns on the AI take for top stories (also needs
                           "ai_take": {"enabled": true} in config.json)
  FP_BSKY_HANDLE, FP_BSKY_APP_PASSWORD   turns on Bluesky search sources
"""
import faulthandler
import hashlib
import json
import re
import urllib.parse
import urllib.request
import os
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import frontpage as fp
import anime
import ledger
import reading
import sideb
import weather
import tcg
import film
import kitchen
import mission
import sports
import bus
import town
import talk

OUT = os.environ.get("FP_OUT") or os.path.join(fp.HERE, "site")



KEY_SAFE = re.compile(r"^https?://[a-z0-9.-]+(/[A-Za-z0-9_~%+-]+(?:\.[A-Za-z0-9_~%+-]+)*)*/*$")

def key_from_url(u):
    """The story key the page can rebuild from the link (fillS does the same), or None when it can't."""
    if not u or not KEY_SAFE.match(u) or "%" in u:
        return None
    p = urllib.parse.urlsplit(u)
    host = p.netloc
    host = host[4:] if host.startswith("www.") else host
    host = host[2:] if host.startswith("m.") else host
    return host + p.path.rstrip("/")


def short_id(key):
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:16]


def board_slug(name):
    """A file name for a board: lowercase letters and digits, plus a short hash so two names never collide."""
    import re
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:24] or "board"
    return base + "-" + short_id(name)[:4]


def desk_data(cfg, now=None):
    """The Writer's desk deadline calendar: entries with dates still ahead, plus estimated windows. Logs stale ones."""
    d = cfg.get("desk") or {}
    today = time.strftime("%Y-%m-%d", time.gmtime(now or time.time()))
    items = []
    for it in d.get("items") or []:
        dates = [x for x in it.get("dates") or [] if x[1] >= today]
        if it.get("dates") and not dates:
            print(f"  DESK: every date for {it['name']} has passed; look up next year's on {it['url']}")
            continue
        if it.get("est") and it.get("checked", "") < time.strftime("%Y-%m-%d", time.gmtime((now or time.time()) - 120 * 86400)):
            print(f"  DESK: {it['name']} is still an estimate, checked {it.get('checked')}; see if dates are out on {it['url']}")
        row = {k: v for k, v in it.items() if k != "dates"}
        if dates:
            row["dates"] = dates
        items.append(row)
    return {"board": d.get("board", "Screenwriting"), "items": items} if items else None


ARCHIVE_DAYS = 30


def archive_update(arc, stories, skip_boards, now):
    """Search older stories: a rolling 30-day list of every headline that went by (time, title, link,
    source, board). It rides in cache.json between builds (actions/cache), never in the repository,
    so nothing piles up in git history."""
    for s in stories:
        if not s.get("title") or not s.get("boards") or any(b in skip_boards for b in s["boards"]):
            continue
        url = s.get("url") or s.get("thread_url")
        if not url or s["key"] in arc:
            continue
        b = next((x for x in s["boards"] if x not in skip_boards), s["boards"][0])
        arc[s["key"]] = [int(s.get("ts") or now), s["title"][:180], url, s.get("source") or "", b]
    cutoff = now - ARCHIVE_DAYS * 86400
    return {k: v for k, v in arc.items() if v[0] >= cutoff}


def archive_files(arc):
    """One small file per day (UTC), newest first in the index: {s: sources, b: boards, r: [[ts, title, url, si, bi]]}."""
    days = {}
    for v in arc.values():
        days.setdefault(time.strftime("%Y-%m-%d", time.gmtime(v[0])), []).append(v)
    files = {}
    for day, rows in days.items():
        rows.sort(key=lambda r: -r[0])
        srcs, bds = sorted({r[3] for r in rows}), sorted({r[4] for r in rows})
        si, bi = {x: i for i, x in enumerate(srcs)}, {x: i for i, x in enumerate(bds)}
        files[day] = {"s": srcs, "b": bds, "r": [[r[0], r[1], r[2], si[r[3]], bi[r[4]]] for r in rows]}
    index = [[d, len(files[d]["r"])] for d in sorted(files, reverse=True)]
    return index, files


def pick_prebuilt(stories, boards, per_board, max_age_h=24, mefi_max=25):
    """The stories most likely to be opened: the top few per board from the last day."""
    now = time.time()
    chosen, seen = [], set()
    for b in boards:
        pool = [s for s in stories if b in s["boards"] and now - s["ts"] < max_age_h * 3600]
        pool.sort(key=lambda s: -(s.get("norm", 0) + 0.15 * len(s.get("related") or []) + 0.02 * ((s.get("comments") or 0) + (s.get("ccount") or 0))))
        for s in pool[:per_board]:
            if s["key"] not in seen:
                seen.add(s["key"])
                chosen.append(s)
    # MetaFilter threads can't be read from the browser, so its recent posts are always pre-built.
    mefi = sorted((s for s in stories if s["id"].startswith("mefi:") and now - s["ts"] < 36 * 3600 and s["key"] not in seen),
                  key=lambda s: -s["ts"])
    return chosen + mefi[:mefi_max]


DATA_FILES = ("world.json", "flix.json", "puzzles.json", "almanac.json", "beats.json", "lessons.json")  # read by the rooms' pages; every .js file ships on its own


def lean(text, stamp):
    """The code as it's sent to phones: no comment lines, and every file address carries this build's stamp, so a page never pairs new code with an old copy a browser kept."""
    text = "\n".join(l for l in text.split("\n") if not l.lstrip().startswith("//"))
    text = re.sub(r"^\s*/\*[^\n]*\*/\n", "", text, flags=re.M)
    return text.replace('?v=" + VERSION', f'?v={stamp}"')


def build():
    t0 = time.time()
    # A build takes 2 to 5 minutes. If one is still going after 10, print what every thread is waiting for.
    faulthandler.dump_traceback_later(600, exit=False)
    cfg = fp.load_json(fp.CONFIG_PATH, {})
    host = cfg.get("hosted", {})
    cached = fp.load_json(fp.CACHE_PATH, None)
    if cached:
        fp.CACHE.update(cached)
        if cached.get("version") == fp.VERSION:
            fp.RESOLVED.update(cached.get("resolved") or {})
        fp.AI_CACHE.update(cached.get("ai") or {})
    # Diamond Ledger forecasts download while the feeds do.
    lcfg = cfg.get("ledger") or {}
    def wx():
        try:
            return weather.fetch(cfg, lambda u: fp.get_json(u, timeout=20, tries=2))
        except Exception as e:  # weather is a nicety; never sink a build
            print("  weather:", type(e).__name__, e)
            return None
    tcg_old = fp.CACHE.get("tcg")
    acfg = cfg.get("anime") or {}
    books_dir = os.environ.get("FP_BOOKS") or os.path.join(fp.HERE, "books")
    def rd():
        try:
            return reading.fetch((cached or {}).get("reading"), books_dir, lambda u: fp.get_json(u, timeout=20, tries=2),
                                 lambda u: fp.http_get(u, 60, accept="text/plain", tries=2).decode("utf-8", "replace"),
                                 lambda: fp.fetch_rss({"url": "https://longreads.com/feed/", "name": "Longreads"}, cfg))
        except Exception as e:  # never sink a build
            print("  reading:", type(e).__name__, e)
            return (cached or {}).get("reading") or {}, []
    def tw():
        news = {"query": '(PennDOT OR "Turnpike Commission") "Allegheny County" (tunnel OR bridge OR parkway OR closure OR lane)', "name": "Roads", "limit": 40}
        try:
            return town.fetch((cached or {}).get("town"), lambda u: fp.get_json(u, timeout=40, tries=2),
                              lambda u: fp.http_get(u, 30, accept="text/plain", tries=2).decode("utf-8", "replace"), lambda: fp.fetch_news(news, cfg))
        except Exception as e:  # never sink a build
            print("  town:", type(e).__name__, e)
            return (cached or {}).get("town") or {}
    transit_dir = os.environ.get("FP_TRANSIT") or os.path.join(fp.HERE, "transit")
    def bs():
        def get(u, headers):   # not http_get: a 304 (nothing new) and the date it was posted both matter here
            with urllib.request.urlopen(urllib.request.Request(u, headers=dict({"User-Agent": fp.UA}, **headers)), timeout=60) as r:
                return fp.read_all(r, 240), r.headers.get("Last-Modified")
        url = (cfg.get("transit") or {}).get("gtfs")
        try:
            return bus.fetch((cached or {}).get("bus"), url, transit_dir, get) if url else {}
        except Exception as e:  # never sink a build
            print("  bus:", type(e).__name__, e)
            return (cached or {}).get("bus") or {}
    def fl():
        try:
            return film.fetch((cached or {}).get("film"), lambda u: fp.get_json(u, timeout=40, tries=2),
                              lambda u: fp.http_get(u, 30, accept="text/html,application/rss+xml", tries=2).decode("utf-8", "replace"))
        except Exception as e:  # never sink a build
            print("  film:", type(e).__name__, e)
            return (cached or {}).get("film") or {}
    def sp():
        try:
            return sports.fetch((cached or {}).get("sports"), lambda u: fp.get_json(u, timeout=40, tries=2))
        except Exception as e:  # never sink a build
            print("  sports:", type(e).__name__, e)
            return (cached or {}).get("sports") or {}
    def ms():
        try:
            return mission.fetch((cached or {}).get("mission"), lambda u: fp.get_json(u, timeout=60, tries=2),
                                 lambda u: fp.http_get(u, 30, accept="text/plain", tries=2).decode("utf-8", "replace"))
        except Exception as e:  # never sink a build
            print("  mission:", type(e).__name__, e)
            return (cached or {}).get("mission") or {}
    def kt():
        try:
            return kitchen.fetch((cached or {}).get("kitchen"), lambda u: fp.get_json(u, timeout=60, tries=2),
                                 lambda u: fp.http_get(u, 60, accept="*/*", tries=2).decode("utf-8", "replace"), kitchen.poster(fp.UA))
        except Exception as e:  # never sink a build
            print("  kitchen:", type(e).__name__, e)
            return (cached or {}).get("kitchen") or {}
    def sb():
        try:
            return sideb.fetch((cached or {}).get("sideb"), lambda u: fp.get_json(u, timeout=30, tries=2))
        except Exception as e:  # never sink a build
            print("  side b:", type(e).__name__, e)
            return (cached or {}).get("sideb") or {}
    with ThreadPoolExecutor(max_workers=12) as lx:
        ufut = lx.submit(bs)
        bfut = lx.submit(sb)
        kfut = lx.submit(kt)
        mfut = lx.submit(ms)
        sfut = lx.submit(sp)
        ffut = lx.submit(fl)
        cfut = lx.submit(tw)
        rfut = lx.submit(rd)
        lfut = lx.submit(ledger.fetch, cfg, lambda u: fp.get_json(u, timeout=30, tries=2))
        wfut = lx.submit(wx)
        tfut = lx.submit(tcg.fetch, lambda u: fp.get_json(u, timeout=20, tries=2), tcg_old)
        afut = lx.submit(anime.fetch, (cached or {}).get("anime"), fp.UA) if acfg.get("board") else None
        fp.refresh()
        games, ledger_errors = lfut.result()
        wx_now = wfut.result()
        tcg_now = tfut.result()
        read_now, shelf = rfut.result()
        town_now, film_now = cfut.result(), ffut.result()
        sports_now, mission_now, kitchen_now, sideb_now = sfut.result(), mfut.result(), kfut.result(), bfut.result()
        fp.CACHE["bus"] = ufut.result()
        ani, ani_err = afut.result() if afut else (None, None)
    if tcg_now:
        fp.CACHE["tcg"] = tcg_now
    fp.CACHE["reading"], fp.CACHE["town"], fp.CACHE["film"], fp.CACHE["sports"], fp.CACHE["mission"], fp.CACHE["kitchen"], fp.CACHE["sideb"] = read_now, town_now, film_now, sports_now, mission_now, kitchen_now, sideb_now
    if ani:
        fp.CACHE["anime"] = ani
    if games:
        fp.CACHE["ledger"] = {"games": games, "at": time.time()}
    elif ledger_errors and fp.CACHE.get("ledger"):  # keep the last good copy, minus games already played
        games = [g for g in fp.CACHE["ledger"]["games"] if g["t"] > time.time() - 4 * 3600]
    stories = fp.CACHE["stories"]
    boards = [b["name"] for b in cfg.get("boards", [])]
    ledger_hits = ledger.match(stories, games, lcfg.get("boards") or {})

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "data", "d"))

    # AI takes: only when a key is present and the config turns them on; capped per run.
    # The repository secret alone turns it on for the hosted copy (set "ai_takes_per_day": 0 to stop).
    ai_on = bool(fp.ai_key()) and int(host.get("ai_takes_per_day", 40)) > 0
    if ai_on:
        os.environ["FP_AI_ON"] = "1"
    today = time.strftime("%Y-%m-%d", time.gmtime())
    day = fp.CACHE.get("ai_day") or {}
    if day.get("date") != today:
        day = {"date": today, "count": 0}
    ai_budget = max(0, min(int(host.get("ai_takes_per_run", 8)),
                           int(host.get("ai_takes_per_day", 40)) - day["count"]))
    ai_min_comments = int(host.get("ai_min_comments", 8))

    gallery = [x["name"] for x in cfg.get("boards", []) if x.get("gallery")]
    pre = pick_prebuilt([s for s in stories if s["boards"][0] not in gallery], [x for x in boards if x not in gallery], int(host.get("prebuilt_per_board", 3)))

    def disc(s):
        try:
            return s, fp.discussion(s["key"], want_ai=False)
        except Exception as e:  # one bad lookup shouldn't sink the build
            return s, {"error": f"{type(e).__name__}: {e}"}

    with ThreadPoolExecutor(max_workers=4) as ex:
        results = list(ex.map(disc, pre))

    made = 0
    ai_made = 0
    prebuilt = {}
    for s, d in results:
        if d.get("error"):
            continue
        if ai_on and s["key"] not in fp.AI_CACHE and ai_made < ai_budget:
            n = sum(len(fp.flatten(t["comments"], 1000)) for t in d["threads"])
            if n >= ai_min_comments:
                res = fp.ai_take(s, d["threads"])
                if res.get("status") == "ok":
                    ai_made += 1
                    day["count"] += 1
                else:
                    print("  AI take:", res.get("text"))
        if s["key"] in fp.AI_CACHE:
            d["ai"] = fp.AI_CACHE[s["key"]]
        d.pop("ai_ready", None)
        d["built_at"] = time.time()
        sid = short_id(s["key"])
        fp.save_json(os.path.join(OUT, "data", "d", sid + ".json"), d)
        prebuilt[s["key"]] = sid
        made += 1

    # Best conversations: the pre-built discussions with the most real back-and-forth (talk.py).
    sep = [x["name"] for x in cfg.get("boards", []) if x.get("gallery") or x.get("layout")]
    tk = talk.pick([(s, d, prebuilt[s["key"]]) for s, d in results if s["key"] in prebuilt], time.time(), sep)
    fp.save_json(os.path.join(OUT, "data", "talk.json"), tk)
    rd = [t for s, d in results if not d.get("error") for t in d.get("threads", []) if t.get("comments") and (t["source"].endswith(" readers") or "MetaFilter" in t["source"] or t["source"] == "FanFare")]
    print(f"Readers' comments and MetaFilter: {len(rd)} threads with comments, {sum(len(t['comments']) for t in rd)} comments:",
          ", ".join(sorted({t["source"] for t in rd}))[:600])
    print(f"Best conversations: {len(tk['top'])} picked from {len(tk['n'])} discussions:",
          "; ".join(f"{x['b']}: {x['h'][:50]} ({x['n']} comments, {x['a']} people, score {x['v']})" for x in tk["top"]))

    # Published takes (news articles that link to a story) are worked out here,
    # so the browser never has to download every RSS item.
    by_link = {}
    for it in fp.CACHE.get("rss_items", []):
        for l in it.get("links", []):
            by_link.setdefault(l, []).append(it)
    def plain_host(u):
        h = urllib.parse.urlsplit(u or "").netloc.lower()
        return "" if not h.isascii() or "@" in h or ":" in h else (h[4:] if h.startswith("www.") else h)

    def slim(d, top=True):
        # Smaller stories.json for phones: no empty fields, whole-second times, short decimals, and nothing the
        # page can work out for itself (it fills these back in on load, `fillS`): thread_url when it's the url,
        # source_kind "rss", feed when it's the source, domain when it's the link's own host. Related reports
        # without discussion keep only what the page shows. The raw score is never used by the page.
        out = {}
        for k, v in d.items():
            if v is None or v == "" or (k == "thread_url" and v == d.get("url")):
                continue
            if top and (k in ("score", "cfeed", "ccount") or (k == "key" and v == key_from_url(d.get("url"))) or (k == "source_kind" and v == "rss") or (k == "feed" and v == d.get("source"))
                        or (k == "domain" and v == plain_host(d.get("url")))):
                continue
            if not top and (k == "score" or (k in ("id", "comments") and not d.get("comments") and "title" in d)):
                continue
            if k == "ts" and isinstance(v, float):
                v = int(v)
            elif isinstance(v, float):
                v = round(v, 3)
            elif k in ("related", "also", "takes") and isinstance(v, list):
                v = [slim(x, False) if isinstance(x, dict) else x for x in v]
            out[k] = v
        return out

    lite = []
    for s in stories:
        row = dict(s, body=(s.get("body") or "")[:400])
        n = fp.norm_url(s.get("url"))
        takes = [dict(t, links=None) for t in by_link.get(n, []) if fp.norm_url(t["url"]) != n][:10] if n else []
        for t in takes:
            t.pop("links", None)
        if takes:
            row["takes"] = takes
        if s["key"] in prebuilt:
            row["pre"] = prebuilt[s["key"]]
        if s["key"] in ledger_hits:
            row["lg"] = ledger_hits[s["key"]]
        lite.append(slim(row))

    # the 30-day archive for search (gallery boards left out: pictures, not headlines)
    fp.CACHE["archive"] = archive_update(fp.CACHE.get("archive") or {}, stories, set(gallery), time.time())

    # trim the AI cache to stories still in the feed
    live = {s["key"] for s in stories}
    fp.CACHE["ai_day"] = day
    fp.CACHE["ai"] = {k: v for k, v in fp.AI_CACHE.items() if k in live}
    fp.save_json(fp.CACHE_PATH, fp.CACHE)

    ok = sum(1 for h in fp.CACHE["health"] if h["ok"])
    data = {"version": fp.VERSION, "stories": lite, "health": fp.CACHE["health"],
            "refreshing": False, "fetched_at": fp.CACHE["fetched_at"], "boards": boards, "gallery": gallery,
            "separate": [x["name"] for x in cfg.get("boards", []) if x.get("gallery") or x.get("layout")],
            "newsroom": next((x["name"] for x in cfg.get("boards", []) if x.get("layout") == "news"), None),
            "subs": fp.CACHE.get("subs", []),
            "desk": desk_data(cfg),
            "heal": [e for e in fp.CACHE.get("heal_log", []) if e["t"] > time.time() - 14 * 86400][-20:],
            "hosted": True, "ai_on": ai_on, "prebuilt": made}
    if wx_now:
        data["weather"] = wx_now
    # This week's anime episodes and trending manga go in their own small file, read only when the
    # Anime & Manga board is open (or Today, when you follow a show), so the edition stays light.
    ani_now = anime.current(ani)
    if ani_now:
        data["anime"] = {"board": acfg["board"], "at": ani_now["at"]}
    if games:
        data["ledger"] = {"games": games, "boards": lcfg.get("boards") or {}, "teams": lcfg.get("teams") or {},
                          "base": lcfg["base"].rstrip("/") + "/"}
    # Faster phone load. stories.json is only the edition: the last day and a half of stories (what Today,
    # News and the board fronts show), each with the first 200 characters of its text. Everything else is
    # split by board and read only when it's looked at:
    #   data/b/<board>.json  older stories (and all of a picture board), for Latest, Unread, search, Saved
    #   data/x/<board>.json  the rest of each story's text and its published takes, read when one is opened
    edition_s = float(host.get("edition_hours", 36)) * 3600
    now = time.time()
    main, older, extras = [], {}, {}
    for row in lite:
        b0 = row["boards"][0]
        extra = {}
        body = row.get("body") or ""
        if len(body) > 160:
            extra["body"] = body
            row["body"] = body[:160]
        if row.get("takes"):
            extra["takes"] = row.pop("takes")
        if extra:
            extras.setdefault(b0, {})[row.get("key") or key_from_url(row.get("url"))] = extra
            row["x"] = 1
        if b0 in gallery or now - row["ts"] > edition_s:
            older.setdefault(b0, []).append(row)
        else:
            main.append(row)
    slug = {b: board_slug(b) for b in boards}
    parts = {}  # board -> the older-story files a full view of it needs (a story can sit on several boards)
    for b0, rows in older.items():
        for r in rows:
            for b in r["boards"]:
                parts.setdefault(b, set()).add(slug.get(b0, board_slug(b0)))
    os.makedirs(os.path.join(OUT, "data", "b"))
    os.makedirs(os.path.join(OUT, "data", "x"))
    for b0, rows in older.items():
        with open(os.path.join(OUT, "data", "b", slug.get(b0, board_slug(b0)) + ".json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    for b0, rows in extras.items():
        with open(os.path.join(OUT, "data", "x", slug.get(b0, board_slug(b0)) + ".json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False, separators=(",", ":"))
    arc_index, arc_files = archive_files(fp.CACHE.get("archive") or {})
    os.makedirs(os.path.join(OUT, "data", "a"))
    for day, body in arc_files.items():
        with open(os.path.join(OUT, "data", "a", day + ".json"), "w", encoding="utf-8") as f:
            json.dump(body, f, ensure_ascii=False, separators=(",", ":"))
    data["arch"] = arc_index  # [[day, stories], ...] newest first; archive.js reads the days only when you search them
    data["stories"] = main
    data["parts"] = {b: sorted(v) for b, v in parts.items()}
    data["slugs"] = slug
    data["edition_hours"] = edition_s / 3600
    with open(os.path.join(OUT, "data", "stories.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

    code = sorted(f for f in os.listdir(fp.HERE) if f.endswith((".js", ".css", ".html")) or f in DATA_FILES)
    stamp = hashlib.sha1(b"".join(open(os.path.join(fp.HERE, f), "rb").read() for f in code)).hexdigest()[:8]
    page = open(os.path.join(fp.HERE, "frontpage.html"), encoding="utf-8").read()
    page = (page.replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"')
                .replace('href="/icon.png"', 'href="icon.png"').replace('href="moods.css"', f'href="moods.css?v={stamp}"')
                .replace("<script>", f'<script src="static.js?v={stamp}"></script>\n<script>', 1))
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(lean(page, stamp))
    for name in code:
        if name.endswith(".js"):
            with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
                f.write(lean(open(os.path.join(fp.HERE, name), encoding="utf-8").read(), stamp))
    for name in ("icon.png", "moods.css") + DATA_FILES:
        shutil.copy(os.path.join(fp.HERE, name), OUT)
    town.write(town_now, OUT)
    print(town.say(town_now))
    print(bus.publish(transit_dir, OUT))
    film.write(film_now, town_now, OUT)
    print(film.say(film_now))
    mission.write(mission_now, cfg.get("weather"), OUT)
    print(mission.say(mission_now))
    kitchen.write(kitchen_now, cfg.get("weather"), OUT)
    print(kitchen.say(kitchen_now))
    sideb.write(sideb_now, OUT)
    print(sideb.say(sideb_now))
    print(sports.say(sports.write(sports_now, fp.CACHE.get("archive"), OUT)))
    rj = reading.write(read_now, shelf, OUT)
    print(f"Reading Room: {len(rj['books'])} novels ({', '.join(b['title'] + ' ' + str(b['n']) for b in rj['books'])}); poem: {(rj.get('poem') or {}).get('title')}; "
          f"long read: {(rj.get('long') or {}).get('title')}; art: {(rj.get('art') or {}).get('title')} ({len(read_now.get('art_pool') or [])} in the pool)")
    if tcg_now:  # Pokémon sets and card prices, read by tcg.js only when the Pokémon Cards board is open
        with open(os.path.join(OUT, "data", "tcg.json"), "w", encoding="utf-8") as f:
            json.dump(tcg_now, f, ensure_ascii=False, separators=(",", ":"))
        print(f"Pokémon cards: {len(tcg_now['sets'])} sets, {sum(len(s['chase']) for s in tcg_now['sets'])} priced chase cards, "
              f"as of {time.strftime('%Y-%m-%d %H:%M', time.gmtime(tcg_now['at']))} UTC")
    if ani_now:
        with open(os.path.join(OUT, "data", "anime.json"), "w", encoding="utf-8") as f:
            json.dump(ani_now, f, ensure_ascii=False, separators=(",", ":"))
    fp.save_json(os.path.join(OUT, "manifest.webmanifest"),
                 {"name": "Front Page", "short_name": "Front Page", "start_url": "./", "scope": "./",
                  "display": "standalone", "background_color": "#111317", "theme_color": "#111317",
                  "icons": [{"src": "icon.png", "sizes": "512x512", "type": "image/png"}]})
    open(os.path.join(OUT, ".nojekyll"), "w").close()

    print(f"{len(stories)} stories, {ok}/{len(fp.CACHE['health'])} sources OK, "
          f"{made} discussions pre-built, {ai_made} new AI takes, {time.time() - t0:.0f}s")
    sj = os.path.join(OUT, "data", "stories.json")
    if os.path.exists(sj):
        import gzip
        raw = open(sj, "rb").read()
        print(f"stories.json: {len(raw) / 1e6:.2f} MB ({len(gzip.compress(raw)) / 1e6:.2f} MB gzipped)")
        def size(sub):
            d = os.path.join(OUT, "data", sub)
            return sum(os.path.getsize(os.path.join(d, n)) for n in os.listdir(d)) / 1e6
        print(f"  {len(main)} stories in the edition; older stories by board {size('b'):.2f} MB, "
              f"full text and takes by board {size('x'):.2f} MB (both read only when looked at)")
        print(f"Archive for search: {sum(n for _, n in arc_index)} stories over {len(arc_index)} days, {size('a'):.2f} MB")
    subs = fp.CACHE.get("subs", [])
    weak = [r["sub"] for r in subs if r["status"] != "direct"]
    print(f"subreddits: {len(subs) - len(weak)}/{len(subs)} have a working direct replacement")
    print("  only covered by their board: " + ", ".join(weak))
    for g in gallery:
        print(f"Picture board {g}: {sum(1 for s in stories if s['boards'][0] == g)} pictures")
    news_board = next((x["name"] for x in cfg.get("boards", []) if x.get("layout") == "news"), None)
    if news_board:
        ns = [s for s in stories if news_board in s["boards"]]
        reach = sorted((len({s["source"], *(r["source"] for r in s.get("related") or []), *(a["source"] for a in s.get("also") or [])}), s["title"][:80]) for s in ns)[-5:]
        print(f"News: {len(ns)} stories; most covered:")
        for n, t in reversed(reach):
            print(f"  {n} outlets: {t}")
    if ani_now:
        print(f"Anime: {len(ani_now['shows'])} episodes this week, {len(ani_now['manga'])} manga"
              + (f" (AniList failed, kept the last copy: {ani_err})" if ani_err else ""))
        for g, l in ((ani_now.get("start") or {}).get("anime") or {}).items():
            print(f"  Start here, {g}: " + "; ".join(x["title"] for x in l[:4]))
    elif acfg.get("board"):
        print("Anime: no schedule", ani_err or "")
    print(f"Diamond Ledger: {len(games)} upcoming games, {len(ledger_hits)} stories matched to one")
    by_key = {s["key"]: s for s in stories}
    gname = {g["id"]: f'{g["a"]} at {g["h"]}' for g in games}
    for k, gid in list(ledger_hits.items())[:40]:  # so a wrong match is easy to spot in the log
        print(f'  {gname.get(gid, gid)}  <-  {by_key[k]["title"][:90]}')
    for e in ledger_errors:
        print("  ERR " + e)
    on_backup = [h for h in fp.CACHE["health"] if h.get("backup")]
    print(f"Feeds fixing themselves: {len(on_backup)} on a backup search")
    for h in on_backup:
        print(f"  BACKUP {h['board']} / {h['source']}: using news search '{h['backup']}'")
    for e in fp.CACHE.get("heal_log", [])[-10:]:
        print(f"  {time.strftime('%b %d %H:%M', time.gmtime(e['t']))} {e['what']}: {e['source']}" + (f" ({e['why']})" if e.get("why") else ""))
    for h in fp.CACHE["health"]:
        if not h["ok"] and not h.get("skipped"):
            print(f"  ERR {h['source']}: {h['error']}")
        elif h["ok"] and not h["count"] and "topic" not in h["source"]:
            print(f"  EMPTY {h['board']} / {h['source']}: worked but returned nothing")
    if ok == 0:
        print("Every source failed; not publishing an empty site.")
        sys.exit(1)


if __name__ == "__main__":
    build()
    faulthandler.cancel_dump_traceback_later()
