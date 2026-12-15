"""Anime & Manga data from AniList's public API (free, no key, non-commercial use allowed; credited on the page).

Two parts, both fetched at build time (never from the reader's browser), in a few small requests:
  this week   episodes out in the last day or due in the next week, and trending manga (every 2 hours)
  start here  a newcomer's guide: finished, short, widely watched series by genre, and finished manga
              people love, with who made them and where to watch or read legally (once a day)

Safe for a public site: AniList's adult titles are excluded in every query (isAdult:false), and so are the
Ecchi and Hentai genres; anything that slips through is dropped again here.
"""
import json
import re
import time
import urllib.request

API = "https://graphql.anilist.co"
EVERY = 2 * 3600          # AniList asks apps not to hoard; a schedule doesn't change faster than this
STARTER_EVERY = 24 * 3600  # the newcomer's guide barely changes
STARTER_VERSION = 5        # bump to rebuild the guide at the next build after changing how it's picked
BLOCK = {"Ecchi", "Hentai"}
NO_ADULT = 'isAdult: false, genre_not_in: ["Ecchi", "Hentai"]'

BASE = ("id siteUrl isAdult genres format countryOfOrigin popularity title { english romaji } coverImage { large color }"
        " description(asHtml: false) seasonYear source studios(isMain: true) { nodes { name } }"
        " externalLinks { site url type }")

QUERY = """
query ($since: Int, $until: Int) {
  airing: Page(perPage: 50) {
    media(type: ANIME, status: RELEASING, %(na)s, sort: POPULARITY_DESC) { ...F episodes nextAiringEpisode { airingAt episode } }
  }
  aired: Page(perPage: 50) {
    airingSchedules(airingAt_greater: $since, airingAt_lesser: $until, sort: TIME_DESC) { airingAt episode media { ...F episodes } }
  }
  manga: Page(perPage: 16) {
    media(type: MANGA, %(na)s, sort: TRENDING_DESC) { ...F chapters status }
  }
}
fragment F on Media { %(base)s }
""" % {"na": NO_ADULT, "base": BASE}

# Start here. Finished TV series of at most 30 episodes (one or two seasons), watched by many, best-rated
# first, never a sequel. One list per genre.
STARTER_GENRES = ["Drama", "Mystery", "Psychological", "Sports", "Comedy", "Sci-Fi", "Romance", "Action", "Slice of Life"]
STAFF = " relations { edges { relationType node { type format } } } staff(perPage: 12, sort: RELEVANCE) { edges { role node { name { full } } } }"
STARTER = """
query ($genre: String) {
  Page(perPage: 50) {
    media(type: ANIME, format: TV, status: FINISHED, %(na)s, genre: $genre, episodes_lesser: 31,
          popularity_greater: 50000, sort: SCORE_DESC) { %(base)s episodes%(staff)s }
  }
}
""" % {"na": NO_ADULT, "base": BASE, "staff": STAFF}
STARTER_MANGA = """
query {
  Page(perPage: 20) {
    media(type: MANGA, status: FINISHED, %(na)s, popularity_greater: 40000, sort: SCORE_DESC) { %(base)s volumes chapters%(staff)s }
  }
}
""" % {"na": NO_ADULT, "base": BASE, "staff": STAFF}

# "If you like this, try": what AniList members recommend most for each title in the guide, read for all of
# them at once (id_in, 50 a page) once a day. Adult titles are filtered out with safe(), like everywhere else.
RECS = """
query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids) { id type recommendations(perPage: 6, sort: RATING_DESC) { nodes { mediaRecommendation {
      id type isAdult genres title { english romaji } coverImage { large color } siteUrl } } } }
  }
}
"""

# The roles a newcomer (and a screenwriter) cares about. "Series Composition" is the anime head writer.
ROLES = {"Director": "Directed by", "Series Composition": "Written by", "Original Creator": "Created by",
         "Original Story": "Created by", "Story & Art": "Created by", "Story": "Written by", "Art": "Art by"}
SOURCES = {"MANGA": "manga", "LIGHT_NOVEL": "light novel", "NOVEL": "novel", "ORIGINAL": "an original story",
           "VIDEO_GAME": "video game", "VISUAL_NOVEL": "visual novel", "WEB_NOVEL": "web novel", "WEB_MANGA": "web manga"}


def post(query, variables, ua, timeout=25):
    req = urllib.request.Request(API, data=json.dumps({"query": query, "variables": variables}).encode(),
                                 headers={"Content-Type": "application/json", "Accept": "application/json",
                                          "User-Agent": ua})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def safe(m):
    return bool(m) and not m.get("isAdult") and not BLOCK & set(m.get("genres") or [])


def links(m):
    """Where to watch or read it legally: the first two streaming or reading services AniList lists."""
    out = []
    for l in m.get("externalLinks") or []:
        if l.get("type") == "STREAMING" and (l.get("url") or "").startswith("https://") and l.get("site") not in [x["site"] for x in out]:
            out.append({"site": l["site"], "url": l["url"]})
    return out[:2]


def blurb(text, n=420):
    """AniList's own synopsis, as plain text, cut at a sentence near n characters."""
    t = re.sub(r"<br\s*/?>", " ", text or "")
    t = re.sub(r"<[^>]+>", "", t)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= n:
        return t
    cut = t[:n]
    end = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "))
    return cut[:end + 1] if end > n // 2 else cut.rsplit(" ", 1)[0] + "…"


def credits(m):
    out = {}
    for e in ((m.get("staff") or {}).get("edges") or []):
        label = ROLES.get((e.get("role") or "").strip())
        name = ((e.get("node") or {}).get("name") or {}).get("full")
        if label and name and name not in out.setdefault(label, []) and len(out[label]) < 2:
            out[label].append(name)
    return [[k, v] for k, v in out.items() if v]


def base(m):
    t = m.get("title") or {}
    c = m.get("coverImage") or {}
    studios = [n["name"] for n in ((m.get("studios") or {}).get("nodes") or []) if n.get("name")][:2]
    return {"id": m["id"], "title": t.get("english") or t.get("romaji") or "", "alt": t.get("romaji") or "",
            "img": c.get("large"), "color": c.get("color"), "url": m.get("siteUrl"), "year": m.get("seasonYear"),
            "about": blurb(m.get("description")), "studio": studios, "from": SOURCES.get(m.get("source") or ""),
            "genres": (m.get("genres") or [])[:4], "watch": links(m)}


def show(m, t, ep):
    return dict(base(m), t=int(t), ep=ep, of=m.get("episodes"), pop=m.get("popularity") or 0)


def shape(d, now):
    """AniList's answer -> {shows, manga}: episodes out in the last day plus each show's next episode."""
    d = d.get("data") or {}
    shows, seen = [], set()
    for a in (d.get("aired") or {}).get("airingSchedules") or []:
        m = a.get("media")
        # just aired: only shows a fair number of people follow, so the list isn't padded with obscure kids' shows
        if safe(m) and (m.get("popularity") or 0) >= 15000 and (m["id"], a["episode"]) not in seen:
            seen.add((m["id"], a["episode"]))
            shows.append(show(m, a["airingAt"], a["episode"]))
    for m in (d.get("airing") or {}).get("media") or []:
        nx = m.get("nextAiringEpisode") or {}
        if safe(m) and nx.get("airingAt") and nx["airingAt"] < now + 8 * 86400 and (m["id"], nx["episode"]) not in seen:
            seen.add((m["id"], nx["episode"]))
            shows.append(show(m, nx["airingAt"], nx["episode"]))
    shows.sort(key=lambda s: s["t"])
    manga = [dict(base(m), ch=m.get("chapters"), done=m.get("status") == "FINISHED", kr=m.get("countryOfOrigin") == "KR")
             for m in (d.get("manga") or {}).get("media") or [] if safe(m)]
    return {"shows": shows, "manga": manga[:14]}


SEQUEL_TITLE = re.compile(r"\b(season|part|cour)\s*\d|\b\d+(st|nd|rd|th)\s+season\b|\bfinal season\b", re.I)


def standalone(m):
    """Not a sequel: nothing animated comes before it, so it's a place to start. Any anime prequel counts
    (a film or special before a second series, like Made in Abyss's, still means you'd start elsewhere)."""
    t = m.get("title") or {}
    if any(SEQUEL_TITLE.search(x or "") for x in (t.get("english"), t.get("romaji"))):
        return False
    return not any(e.get("relationType") == "PREQUEL" and (e.get("node") or {}).get("type", "ANIME") == "ANIME"
                   for e in ((m.get("relations") or {}).get("edges") or []))


def starter_item(m, kind):
    x = dict(base(m), credits=credits(m))
    if kind == "anime":
        x["eps"] = m.get("episodes")
    else:
        x["vols"], x["ch"], x["kr"] = m.get("volumes"), m.get("chapters"), m.get("countryOfOrigin") == "KR"
    return x


def fetch_starters(ua, post_fn, pause=1.0):
    """{"anime": {genre: [items]}, "manga": [items]}."""
    out, log, cands = {"anime": {}, "manga": []}, [], {}
    for g in STARTER_GENRES:
        d = post_fn(STARTER, {"genre": g}, ua)
        got = ((d.get("data") or {}).get("Page") or {}).get("media") or []
        cands[g] = [m for m in got if safe(m) and standalone(m)]
        log.append(f"{g} {len(cands[g])}/{len(got)}")
        time.sleep(pause)  # gentle: about one request a second
    # A title can sit under several moods (Steins;Gate is Sci-Fi and Psychological): each genre is its own
    # short list, so none is left thin.
    for g in STARTER_GENRES:
        if cands.get(g):
            out["anime"][g] = [starter_item(m, "anime") for m in cands[g][:8]]
    d = post_fn(STARTER_MANGA, {}, ua)
    out["manga"] = [starter_item(m, "manga") for m in ((d.get("data") or {}).get("Page") or {}).get("media") or []
                    if safe(m) and standalone(m)][:12]
    items = [x for l in out["anime"].values() for x in l] + out["manga"]
    try:
        likes = fetch_likes(sorted({x["id"] for x in items}), ua, post_fn, pause)
        for x in items:
            if likes.get(x["id"]):
                x["like"] = likes[x["id"]]
        log.append(f"recommendations for {len(likes)}")
    except Exception as e:  # recommendations are a nice-to-have; the guide stands without them
        log.append(f"recommendations failed: {type(e).__name__}")
    print("  AniList Start here:", ", ".join(log))
    return out


def fetch_likes(ids, ua, post_fn, pause=1.0):
    """{id: [up to 3 {id, title, img, color, url}]}: the top member recommendations of the same kind."""
    out = {}
    for i in range(0, len(ids), 50):
        if i:
            time.sleep(pause)
        d = post_fn(RECS, {"ids": ids[i:i + 50]}, ua)
        for m in ((d.get("data") or {}).get("Page") or {}).get("media") or []:
            got = []
            for n in ((m.get("recommendations") or {}).get("nodes") or []):
                r = (n or {}).get("mediaRecommendation")
                if not safe(r) or r.get("type") != m.get("type") or r.get("id") == m.get("id") or any(g["id"] == r["id"] for g in got):
                    continue
                t, c = r.get("title") or {}, r.get("coverImage") or {}
                got.append({"id": r["id"], "title": t.get("english") or t.get("romaji") or "", "img": c.get("large"),
                            "color": c.get("color"), "url": r.get("siteUrl")})
                if len(got) == 3:
                    break
            if got and m.get("id"):
                out[m["id"]] = got
    return out


def fetch(last, ua, post_fn=None, now=None, pause=1.0):
    """Returns (data or None, error or None). Re-uses the last copy while it's fresh; on failure keeps it."""
    now = int(now or time.time())
    last = last or {}
    post_fn = post_fn or post
    out, errs = dict(last), []
    if not (last.get("at", 0) > now - EVERY and last.get("shows")):
        try:
            got = shape(post_fn(QUERY, {"since": now - 86400, "until": now}, ua), now)
            if not got["shows"]:
                raise ValueError("AniList answered with no shows")
            out.update(got, at=now)
        except Exception as e:
            errs.append(f"{type(e).__name__}: {e}"[:200])
    if not (last.get("st_at", 0) > now - STARTER_EVERY and last.get("start") and last.get("st_v") == STARTER_VERSION):
        try:
            st = fetch_starters(ua, post_fn, pause)
            if st["anime"]:
                out.update(start=st, st_at=now, st_v=STARTER_VERSION)
        except Exception as e:
            errs.append(f"start here: {type(e).__name__}: {e}"[:200])
    return (out if out.get("shows") else None), ("; ".join(errs) or None)


def current(data, now=None):
    """What the page needs: shows aired in the last day or due in the next week, and the guide."""
    now = now or time.time()
    if not data:
        return None
    shows = [s for s in data["shows"] if now - 86400 < s["t"] < now + 7 * 86400]
    return {"shows": shows, "manga": data.get("manga") or [], "start": data.get("start") or {},
            "at": max(data.get("at") or 0, data.get("st_at") or 0)}
