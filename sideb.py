"""Side B: free games, Steam deals, old online games that still have players, and fresh speedrun records. Free, no keys.

  free      GamerPower's giveaway list (Epic, Steam, GOG and itch.io only) and what Epic says is next
  deals     CheapShark: Steam games at half price or less that at least 5,000 people reviewed and 85% liked
  players   Steam's own count of who is in each game right now; each day's high is kept for a week
  records   speedrun.com: the fastest listed run in each main category of 42 well-known games, newest first

Music on this page (new releases, samples) is read in the browser from Apple's public search; the sample list is beats.json.
"""
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
STORES = [("Epic", "Epic Games Store"), ("Steam", "Steam"), ("GOG", "GOG"), ("itch.io", "Itch.io")]
# Only games whose online side still runs: no point sending anyone to a game whose servers were switched off.
PLAY = {440: "Team Fortress 2", 10: "Counter-Strike 1.6", 240: "Counter-Strike: Source", 70: "Half-Life", 320: "Half-Life 2: Deathmatch", 300: "Day of Defeat: Source", 30: "Day of Defeat", 500: "Left 4 Dead", 550: "Left 4 Dead 2",
        4000: "Garry's Mod", 1250: "Killing Floor", 232090: "Killing Floor 2", 42710: "Call of Duty: Black Ops", 202990: "Call of Duty: Black Ops II", 311210: "Call of Duty: Black Ops III", 10190: "Modern Warfare 2 (2009)",
        7940: "Call of Duty 4: Modern Warfare", 10090: "Call of Duty: World at War", 1238860: "Battlefield 4", 1238840: "Battlefield 1", 1238810: "Battlefield V",
        1237970: "Titanfall 2", 976730: "Halo: The Master Chief Collection", 218620: "Payday 2", 105600: "Terraria", 252950: "Rocket League", 304930: "Unturned", 49520: "Borderlands 2", 813780: "Age of Empires II", 222880: "Insurgency",
        393380: "Squad", 17500: "Zombie Panic! Source", 6060: "Star Wars Battlefront II (2005)", 1237950: "Star Wars Battlefront II (2017)", 32470: "Star Wars: Empire at War", 2200: "Quake III Arena", 282440: "Quake Live", 2310: "Quake",
        386360: "Smite", 444090: "Paladins", 24200: "DC Universe Online", 306130: "The Elder Scrolls Online", 1284210: "Guild Wars 2", 200210: "Realm of the Mad God", 291550: "Brawlhalla", 230410: "Warframe",
        238960: "Path of Exile", 48700: "Mount & Blade: Warband", 219640: "Chivalry: Medieval Warfare", 1824220: "Chivalry 2", 629760: "Mordhau", 381210: "Dead by Daylight", 945360: "Among Us", 1097150: "Fall Guys",
        204360: "Castle Crashers", 207140: "SpeedRunners", 242760: "The Forest", 548430: "Deep Rock Galactic", 620: "Portal 2", 22350: "Brink", 107410: "Arma 3",
        8930: "Civilization V"}
RUNS = ["sm64", "smb1", "oot", "alttp", "botw", "totk", "smo", "sms", "mk64", "mk8dx", "mm3", "supermetroid", "goldeneye_007_n64", "bk", "pkmnredblue", "mc", "portal", "portal_2", "hl1", "hl2", "celeste", "hollowknight", "silksong", "cuphead",
        "undertale", "doom_eternal", "darksouls", "darksouls3", "eldenring", "bloodborne", "sekiro", "re2remake", "re4steam", "ff7", "sotn", "crash1", "spyro1", "gtasa", "gtavc", "gtav", "titanfall_2", "hades"]


def _day(now, off=0):
    return (datetime.fromtimestamp(now, ET) + timedelta(days=off)).strftime("%Y-%m-%d")


def free(get, now):
    out, seen = [], set()
    for g in get("https://www.gamerpower.com/api/giveaways?platform=pc&type=game"):
        store = next((n for n, k in STORES if k.lower() in g["platforms"].lower() or k.lower() in g["title"].lower()), None)
        t = re.sub(r"\s*(\((Epic Games|Steam|GOG|itch\.?io)\))?\s*((PC|Steam|Key)\s+)*Giveaway$", "", g["title"], flags=re.I).strip()
        end = "" if g["end_date"] == "N/A" else g["end_date"][:10]
        if not store or g["status"] != "Active" or (end and end < _day(now)) or t.lower() in seen or not g["open_giveaway_url"].startswith("https://"):
            continue
        if re.search(r"\b(hentai|nsfw|sex|adult only|lewd|18\+)", g["title"] + " " + g["description"], re.I):
            continue
        seen.add(t.lower())
        out.append({"t": t, "s": store, "e": end, "w": g["worth"] if g["worth"] != "N/A" else "", "u": g["open_giveaway_url"], "x": re.split(r"(?<=[.!])\s", g["description"].strip())[0][:220]})
    out.sort(key=lambda g: ([n for n, _ in STORES].index(g["s"]), g["e"] or "9"))
    nxt = []
    try:
        els = get("https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US")["data"]["Catalog"]["searchStore"]["elements"]
        for e in els:
            for grp in ((e.get("promotions") or {}).get("upcomingPromotionalOffers") or []):
                for o in grp["promotionalOffers"]:
                    if o["discountSetting"]["discountPercentage"] == 0:
                        at = datetime.strptime(o["startDate"][:16], "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc).timestamp()
                        if at > now:
                            nxt.append({"t": "A mystery game" if re.match(r"mystery", e["title"], re.I) else e["title"], "at": int(at)})
    except Exception:
        pass   # the list of what's free now is the point; what's next is a bonus
    return {"items": out[:12], "next": sorted(nxt, key=lambda n: n["at"])[:2]} if out else None


def deals(get, pause):
    got = {}
    for q in ("Metacritic&pageNumber=0", "Metacritic&pageNumber=1", "Reviews&pageNumber=0", "Reviews&pageNumber=1", "Reviews&pageNumber=2"):
        for d in get("https://www.cheapshark.com/api/1.0/deals?storeID=1&onSale=1&steamRating=85&pageSize=60&sortBy=" + q):
            if d.get("steamAppID") and int(d["steamRatingCount"]) >= 5000 and float(d["savings"]) >= 50 and int(d["steamRatingPercent"]) >= 85:
                got[d["steamAppID"]] = d
        pause(1.5)
    out = sorted(got.values(), key=lambda d: -int(d["steamRatingCount"]))
    return {"items": [{"t": re.sub(r"\s{2,}", " ", d["title"]), "p": float(d["salePrice"]), "o": float(d["normalPrice"]), "r": int(d["steamRatingPercent"]), "id": int(d["steamAppID"])} for d in out[:40]]} if out else None


def players(get, old, now, log):
    high, out, today = dict((old or {}).get("high") or {}), [], _day(now)
    keep = {_day(now, -i) for i in range(7)}
    misses = 0
    for app, name in PLAY.items():
        try:
            n = get(f"https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid={app}")["response"]["player_count"]
        except Exception as e:
            misses += 1
            if misses == 1:
                log(f"  side b: players of {name}: {type(e).__name__} {e}")
            if misses > 5 and not out:
                return None
            continue
        h = {d: v for d, v in (high.get(str(app)) or {}).items() if d in keep}
        h[today] = max(n, h.get(today, 0))
        high[str(app)] = h
        out.append({"id": app, "n": name, "now": n, "hi": max(h.values())})
    return {"items": sorted(out, key=lambda g: -g["hi"]), "high": high} if out else None


def clean_video(run):
    for l in ((run.get("videos") or {}).get("links") or [])[::-1]:
        m = re.match(r"https://(?:www\.)?(?:youtube\.com/watch\?v=[\w-]{11}|youtu\.be/[\w-]{11}|twitch\.tv/videos/\d+)(?=$|[?&#])", l.get("uri") or "")
        if m:
            return m[0]
    return ""


def records(get, now, pause, log):
    out, misses = [], 0
    for g in RUNS:
        try:
            r = get(f"https://www.speedrun.com/api/v1/games/{g}/records?top=1&scope=full-game&miscellaneous=no&max=3&embed=players,category,game")["data"]
        except Exception as e:
            misses += 1
            if misses < 4:
                log(f"  side b: records for {g}: {type(e).__name__} {e}")
            continue
        for b in r:
            if not b["runs"]:
                continue
            if "[" in b["category"]["data"]["name"]:  # joke and bounty categories
                continue
            run, who = b["runs"][0]["run"], b.get("players", {}).get("data") or []
            names = [p.get("names", {}).get("international") or p.get("name") for p in who]
            day = run.get("date") or (run.get("submitted") or "")[:10]
            if day and names and names[0]:
                out.append({"g": b["game"]["data"]["names"]["international"], "c": b["category"]["data"]["name"], "s": run["times"]["primary_t"], "who": " and ".join(list(dict.fromkeys(names))[:3]), "d": day, "u": run["weblink"], "v": clean_video(run)})
        pause(.7)
    seen, top = {}, []
    for x in sorted(out, key=lambda x: x["d"], reverse=True):   # at most two categories a game, so one busy game doesn't fill the list
        seen[x["g"]] = seen.get(x["g"], 0) + 1
        if seen[x["g"]] <= 2 and x["d"] <= _day(now, 1):
            top.append(x)
    return {"items": top[:16], "of": len(RUNS) - misses} if top else None


def fetch(old, get, now=None, log=print, pause=time.sleep):
    now, old = now or time.time(), old or {}
    jobs = {"free": (3, lambda: free(get, now)), "deals": (8, lambda: deals(get, pause)), "players": (2, lambda: players(get, old.get("players"), now, log)), "records": (20, lambda: records(get, now, pause, log))}
    out = {}
    for name, (hours, make) in jobs.items():
        had = old.get(name)
        if had and now - had["at"] < hours * 3600 - 600:
            out[name] = had
            continue
        try:
            v = make()
            if not v:
                log(f"  side b: nothing for {name}")
            out[name] = dict(v, at=int(now)) if v else had
        except Exception as e:
            log(f"  side b: {name}: {type(e).__name__} {e}")
            out[name] = had
    return {k: v for k, v in out.items() if v}


def write(s, out):
    j = {k: {a: b for a, b in v.items() if a != "high"} for k, v in s.items()}
    with open(os.path.join(out, "data", "sideb.json"), "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))


def say(s):
    it = lambda k: (s.get(k) or {}).get("items") or []  # noqa: E731
    return (f"Side B: {len(it('free'))} free games ({', '.join(g['t'] for g in it('free')[:3])}), {len(it('deals'))} Steam deals ({', '.join(d['t'] for d in it('deals')[:3])}), "
            f"players in {len(it('players'))} games, {len(it('records'))} records from {(s.get('records') or {}).get('of')} games (newest {(it('records') or [{}])[0].get('d')})")
