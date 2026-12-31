"""Offline test of the hosted build: fake sources and comment APIs, real build.py.

Run: python3 -m unittest discover -s tests
"""
import json
import re
import os
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)


def fake_items(board, src):
    now = time.time()
    base = abs(hash(board + json.dumps(src, sort_keys=True))) % 100000
    out = []
    for i in range(4):
        url = f"https://example.com/{base}/{i}"
        out.append({"id": f"hn:{base}{i}", "title": f"{board} story {i} about thing{base} topic{i}",
                    "url": url, "source": "Fake " + src["type"], "source_kind": "hn" if i % 2 else "rss",
                    "feed": "fake", "author": "someone", "ts": now - (48 if i == 3 else i) * 3600, "score": 10 + i,
                    "comments": 5, "thread_url": url + "#c", "body": "body " * 50,
                    "_links": ["example.com/0/0"]})
    return out


class BuildTest(unittest.TestCase):
    def test_build_writes_site(self):
        tmp = tempfile.mkdtemp()
        os.environ["FP_CACHE"] = os.path.join(tmp, "cache.json")
        os.environ["FP_OUT"] = os.path.join(tmp, "site")
        os.environ.pop("ANTHROPIC_API_KEY", None)
        import frontpage as fp
        fp.CACHE_PATH = os.environ["FP_CACHE"]
        import build
        build.OUT = os.environ["FP_OUT"]
        cfg = fp.load_json(fp.CONFIG_PATH, {})
        boards = {b["name"]: b for b in cfg["boards"]}
        for t in list(fp.FETCHERS):
            fp.FETCHERS[t] = lambda src, cfg, t=t: fake_items(
                next(n for n, b in boards.items() if src in b["sources"]), src)
        tree = [{"author": "a", "text": "real comment", "ts": time.time(), "score": 3, "replies": []}]
        fp.thread_for = lambda sid: tree
        fp.elsewhere = lambda url, ex: ([], [])
        fp.by_headline = lambda s, ex: ([], [])
        fp.ai_key = lambda: None
        steel = next(s for s in boards["Steelers"]["sources"])
        game = {"id": "nfl:1", "sp": "nfl", "t": int(time.time()) + 86400, "h": "Pittsburgh Steelers",
                "a": "Baltimore Ravens", "hp": 0.55, "hs": 21.0, "as": 19.5, "url": "https://example.com/nfl.html"}
        orig_fetch = build.ledger.fetch
        build.weather.fetch = lambda cfg, get: {"place": "Pittsburgh", "now": 34, "sky": "cloudy", "hi": 41, "lo": 30, "day_sky": "rain", "rain": 60, "at": time.time()}
        build.ledger.fetch = lambda cfg, get: ([game], [])
        orig_tcg = build.tcg.fetch
        build.tcg.fetch = lambda get, old=None: {"at": int(time.time()), "sets": [{"id": "me06", "name": "Delta Reign", "date": "2026-11-06", "chase": [{"id": "me06-141", "n": "Mega Rayquaza ex", "usd": 28.46}]}]}
        self.addCleanup(setattr, build.tcg, "fetch", orig_tcg)
        self.addCleanup(setattr, build.ledger, "fetch", orig_fetch)
        orig_read = build.reading.fetch
        build.reading.fetch = lambda *a, **k: ({"poem": {"title": "T", "by": "B", "lines": ["x"], "day": "2026-12-24"}},
                                               [{"id": 345, "title": "Dracula", "by": "Bram Stoker", "year": 1897, "why": "", "n": 1, "parts": [{"t": "Chapter I", "p": ["Text."]}]}])
        self.addCleanup(setattr, build.reading, "fetch", orig_read)
        orig_sideb = build.sideb.fetch
        build.sideb.fetch = lambda *a, **k: {}
        self.addCleanup(setattr, build.sideb, "fetch", orig_sideb)
        orig_kitchen = build.kitchen.fetch
        build.kitchen.fetch = lambda *a, **k: {}
        self.addCleanup(setattr, build.kitchen, "fetch", orig_kitchen)
        orig_mission = build.mission.fetch
        build.mission.fetch = lambda *a, **k: {}
        self.addCleanup(setattr, build.mission, "fetch", orig_mission)
        orig_sports = build.sports.fetch
        build.sports.fetch = lambda *a, **k: {}
        self.addCleanup(setattr, build.sports, "fetch", orig_sports)
        orig_film = build.film.fetch
        build.film.fetch = lambda *a, **k: {"scripts": {"items": [], "at": int(time.time())}}
        self.addCleanup(setattr, build.film, "fetch", orig_film)
        orig_bus = build.bus.fetch
        build.bus.fetch = lambda *a, **k: {}
        self.addCleanup(setattr, build.bus, "fetch", orig_bus)
        orig_town = build.town.fetch
        build.town.fetch = lambda *a, **k: {"air": {"aqi": 29, "at": int(time.time())}}
        self.addCleanup(setattr, build.town, "fetch", orig_town)
        show = {"id": 1, "t": int(time.time()) + 3600, "ep": 3, "of": 12, "title": "Test Show", "alt": "", "img": None,
                "color": None, "url": "https://anilist.co/anime/1", "pop": 1, "watch": [], "fmt": "TV"}
        orig_ani = build.anime.fetch
        build.anime.fetch = lambda last, ua: ({"shows": [show], "manga": [], "at": int(time.time())}, None)
        self.addCleanup(setattr, build.anime, "fetch", orig_ani)
        fake = fp.FETCHERS[steel["type"]]
        fp.FETCHERS[steel["type"]] = lambda src, cfg, f=fake: (
            [dict(f(src, cfg)[0], id="hn:steelers", title="Steelers host Ravens with the AFC North on the line")]
            + f(src, cfg)[1:] if src is steel or src == steel else f(src, cfg))

        build.build()

        site = os.environ["FP_OUT"]
        data = json.load(open(os.path.join(site, "data", "stories.json")))
        self.assertTrue(data["hosted"])
        with open(os.path.join(site, "data", "read.json")) as f:
            self.assertEqual(json.load(f)["books"][0]["n"], 1)
        self.assertTrue(os.path.exists(os.path.join(site, "data", "n", "345", "1.json")))
        self.assertTrue(os.path.exists(os.path.join(site, "data", "town.json")))
        self.assertTrue(os.path.exists(os.path.join(site, "data", "film.json")))
        self.assertEqual(data["version"], fp.VERSION)
        self.assertGreater(len(data["stories"]), 100)
        self.assertEqual(set(data["boards"]), set(boards))
        pre = [s for s in data["stories"] if s.get("pre")]
        self.assertIn("Wallpapers", data["gallery"])
        self.assertEqual(data["weather"]["now"], 34)
        self.assertFalse([s for s in pre if s["boards"][0] in data["gallery"]], "no discussions pre-built for picture boards")
        self.assertGreater(len(pre), len(boards))
        d = json.load(open(os.path.join(site, "data", "d", pre[0]["pre"] + ".json")))
        self.assertEqual(d["threads"][0]["comments"][0]["text"], "real comment")
        self.assertEqual(data["ledger"]["games"][0]["id"], "nfl:1")
        self.assertEqual(data["anime"]["board"], "Anime & Manga")
        self.assertEqual(json.load(open(os.path.join(site, "data", "anime.json")))["shows"][0]["title"], "Test Show")
        self.assertTrue(os.path.exists(os.path.join(site, "anime.js")))
        self.assertTrue(os.path.exists(os.path.join(site, "desk.js")))
        self.assertIn("nfl:1", [s.get("lg") for s in data["stories"]])
        # Faster phone load: the edition holds only the last day and a half; older stories, picture boards
        # and each story's full text and takes sit in per-board files read when they're looked at.
        cutoff = time.time() - data["edition_hours"] * 3600 - 60
        self.assertTrue(all(s["ts"] > cutoff for s in data["stories"]))
        self.assertFalse([s for s in data["stories"] if s["boards"][0] in data["gallery"]])
        self.assertTrue(all(len(s.get("body") or "") <= 200 and "takes" not in s for s in data["stories"]))
        older = []
        for b, files in data["parts"].items():
            for f in files:
                older += json.load(open(os.path.join(site, "data", "b", f + ".json")))
        self.assertTrue(older and all(s["ts"] <= cutoff + 120 or s["boards"][0] in data["gallery"] for s in older))
        self.assertIn(data["slugs"]["Wallpapers"], data["parts"]["Wallpapers"])
        x = [s for s in data["stories"] if s.get("x")][0]
        extra = json.load(open(os.path.join(site, "data", "x", data["slugs"][x["boards"][0]] + ".json")))
        self.assertGreater(len(extra[x.get("key") or build.key_from_url(x["url"])]["body"]), 160)
        self.assertEqual(len({*data["slugs"].values()}), len(data["slugs"]))
        tj = json.load(open(os.path.join(site, "data", "tcg.json")))
        self.assertEqual(tj["sets"][0]["chase"][0]["n"], "Mega Rayquaza ex")
        self.assertTrue(os.path.exists(os.path.join(site, "tcg.js")))
        page = open(os.path.join(site, "index.html")).read()
        self.assertRegex(page[page.index("<script"):][:80], r'^<script src="static\.js\?v=[0-9a-f]{8}"></script>\n<script>')
        here = os.path.dirname(os.path.abspath(build.__file__))
        for f in [x for x in os.listdir(here) if x.endswith(".js")] + list(build.DATA_FILES) + ["moods.css"]:  # every page and list the app can ask for
            self.assertTrue(os.path.getsize(os.path.join(site, f)), f)
        asked = {m for f in os.listdir(site) if f.endswith((".js", ".html")) for m in re.findall(r'"([\w-]+\.(?:js|json))\?v=', open(os.path.join(site, f), encoding="utf-8").read())}
        self.assertGreater(len(asked), 5)
        self.assertEqual([f for f in asked if not os.path.exists(os.path.join(site, f))], [])
        self.assertNotIn('href="/icon.png"', page)
        for f in ("static.js", "icon.png", "manifest.webmanifest", ".nojekyll"):
            self.assertTrue(os.path.exists(os.path.join(site, f)), f)
        self.assertTrue(os.path.exists(os.environ["FP_CACHE"]))
        # no secrets or keys end up in the site
        blob = "".join(open(os.path.join(dp, f), errors="ignore").read()
                       for dp, _, fs in os.walk(site) for f in fs if not f.endswith(".png"))
        self.assertIsNone(re.search(r"sk-ant-[A-Za-z0-9_-]{20,}", blob))


if __name__ == "__main__":
    unittest.main()
