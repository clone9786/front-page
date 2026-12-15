"""Anime & Manga: AniList schedule shaping, safety filters, caching, and the lazy-loaded page code."""
import json
import os
import shutil
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import anime  # noqa: E402

NOW = 1_800_000_000


def media(i, pop=50000, adult=False, genres=("Action",), nxt=None, links=()):
    return {"id": i, "siteUrl": f"https://anilist.co/anime/{i}", "isAdult": adult, "genres": list(genres),
            "format": "TV", "countryOfOrigin": "JP", "popularity": pop, "episodes": 12,
            "title": {"english": None, "romaji": f"Show {i}"}, "coverImage": {"large": f"https://img/{i}.jpg", "color": "#123456"},
            "nextAiringEpisode": nxt, "externalLinks": list(links)}


def answer():
    cr = {"site": "Crunchyroll", "url": "https://www.crunchyroll.com/series/x", "type": "STREAMING"}
    return {"data": {
        "airing": {"media": [
            media(1, nxt={"airingAt": NOW + 3600, "episode": 5}, links=[cr, cr, {"site": "Twitter", "url": "https://x.com/a", "type": "SOCIAL"}]),
            media(2, adult=True, nxt={"airingAt": NOW + 3600, "episode": 2}),
            media(3, genres=("Comedy", "Ecchi"), nxt={"airingAt": NOW + 7200, "episode": 2}),
            media(4, nxt={"airingAt": NOW + 30 * 86400, "episode": 1}),   # weeks away: not this week
            media(5, nxt=None)]},                                          # no next episode
        "aired": {"airingSchedules": [
            {"airingAt": NOW - 600, "episode": 4, "media": media(1)},
            {"airingAt": NOW - 900, "episode": 9, "media": media(6, pop=200)},  # obscure: left out
            {"airingAt": NOW - 1200, "episode": 7, "media": media(7, adult=True)}]},
        "manga": {"media": [dict(media(8), chapters=None, status="RELEASING"), dict(media(9, adult=True), chapters=3, status="FINISHED")]}}}


class AnimeTest(unittest.TestCase):
    def test_shape_keeps_safe_popular_shows_this_week(self):
        d = anime.shape(answer(), NOW)
        self.assertEqual([(s["id"], s["ep"]) for s in d["shows"]], [(1, 4), (1, 5)])
        self.assertEqual(d["shows"][0]["title"], "Show 1")
        self.assertEqual(d["shows"][1]["watch"], [{"site": "Crunchyroll", "url": "https://www.crunchyroll.com/series/x"}])
        self.assertEqual([m["id"] for m in d["manga"]], [8])

    def test_fetch_reuses_recent_copy_and_keeps_last_on_failure(self):
        calls = []
        def ok(q, v, ua):
            calls.append(v)
            return answer()
        d, err = anime.fetch({"start": {"anime": {"Drama": []}}, "st_at": NOW, "st_v": anime.STARTER_VERSION}, "FrontPage/test", ok, now=NOW, pause=0)
        self.assertIsNone(err)
        self.assertEqual(calls[0], {"since": NOW - 86400, "until": NOW})
        again, _ = anime.fetch(d, "FrontPage/test", ok, now=NOW + 600, pause=0)
        self.assertEqual(len(calls), 1, "no second request within two hours")
        def boom(q, v, ua):
            raise OSError("down")
        kept, err = anime.fetch(d, "FrontPage/test", boom, now=NOW + 3 * 3600, pause=0)
        self.assertEqual(kept["shows"], d["shows"])
        self.assertIn("down", err)
        self.assertIsNone(anime.fetch(None, "x", boom, now=NOW, pause=0)[0])

    def test_starters_are_finished_standalone_and_credited(self):
        def m(i, **kw):
            x = media(i, **kw)
            x.update(episodes=12, description="A <i>quiet</i> story.<br>About grief. " + "More words. " * 60,
                     relations={"edges": [{"relationType": "ADAPTATION"}]}, source="MANGA",
                     studios={"nodes": [{"name": "Madhouse"}]},
                     staff={"edges": [{"role": "Director", "node": {"name": {"full": "A Director"}}},
                                      {"role": "Series Composition", "node": {"name": {"full": "A Writer"}}},
                                      {"role": "Key Animation (ep 3)", "node": {"name": {"full": "Someone"}}}]})
            return x
        sequel = m(11); sequel["relations"] = {"edges": [{"relationType": "PREQUEL", "node": {"type": "ANIME", "format": "TV"}}]}
        after_film = m(14); after_film["relations"] = {"edges": [{"relationType": "PREQUEL", "node": {"type": "ANIME", "format": "MOVIE"}}]}
        def fake(q, v, ua):
            if v.get("genre") == "Drama":
                return {"data": {"Page": {"media": [m(10), sequel, m(12, adult=True)]}}}
            if v.get("genre") == "Mystery":
                return {"data": {"Page": {"media": [m(10), m(13), after_film]}}}  # 10 is under both moods; the one after a film is a sequel
            if "genre" in v:
                return {"data": {"Page": {"media": []}}}
            return {"data": {"Page": {"media": [dict(m(20), volumes=18, chapters=162)]}}}
        st = anime.fetch_starters("x", fake, pause=0)
        self.assertEqual({g: [x["id"] for x in l] for g, l in st["anime"].items()}, {"Drama": [10], "Mystery": [10, 13]})
        x = st["anime"]["Drama"][0]
        self.assertEqual(x["credits"], [["Directed by", ["A Director"]], ["Written by", ["A Writer"]]])
        self.assertEqual((x["eps"], x["studio"], x["from"]), (12, ["Madhouse"], "manga"))
        self.assertTrue(x["about"].startswith("A quiet story. About grief."))
        self.assertLessEqual(len(x["about"]), 421)
        self.assertEqual(st["manga"][0]["vols"], 18)
        s2 = media(15); s2["title"]["romaji"] = "Shingeki no Kyojin Season 2"
        self.assertFalse(anime.standalone(s2))
        self.assertFalse(anime.standalone(after_film), "a film before it still means you'd start elsewhere")
        self.assertTrue(anime.standalone(m(16)))
        self.assertIn("isAdult: false", anime.STARTER)
        self.assertIn("isAdult: false", anime.STARTER_MANGA)

    def test_likes_are_safe_same_kind_and_three_at_most(self):
        def rec(i, **kw):
            r = {"id": i, "type": kw.get("type", "ANIME"), "isAdult": kw.get("adult", False), "genres": kw.get("genres", ["Drama"]),
                 "title": {"english": f"Show {i}", "romaji": f"Shou {i}"}, "coverImage": {"large": f"https://img/{i}.jpg", "color": "#123456"},
                 "siteUrl": f"https://anilist.co/anime/{i}"}
            return {"mediaRecommendation": r}
        seen = []
        def fake(q, v, ua):
            seen.append(v["ids"])
            return {"data": {"Page": {"media": [
                {"id": 1, "type": "ANIME", "recommendations": {"nodes": [rec(2), rec(3, adult=True), rec(4, genres=["Hentai"]), rec(5, type="MANGA"),
                                                                       rec(1), rec(6), rec(6), rec(7), rec(8)]}},
                {"id": 9, "type": "MANGA", "recommendations": {"nodes": [None, {"mediaRecommendation": None}]}}]}}}
        likes = anime.fetch_likes(list(range(1, 61)), "x", fake, pause=0)
        self.assertEqual([x["id"] for x in likes[1]], [2, 6, 7])
        self.assertEqual(likes[1][0], {"id": 2, "title": "Show 2", "img": "https://img/2.jpg", "color": "#123456", "url": "https://anilist.co/anime/2"})
        self.assertNotIn(9, likes)
        self.assertEqual([len(x) for x in seen], [50, 10])
        self.assertIn("recommendations(", anime.RECS)

    def test_current_window(self):
        d = {"shows": [{"t": NOW - 2 * 86400}, {"t": NOW - 60}, {"t": NOW + 6 * 86400}, {"t": NOW + 9 * 86400}], "manga": [], "at": NOW}
        self.assertEqual(len(anime.current(d, NOW)["shows"]), 2)
        self.assertIsNone(anime.current(None))

    def test_query_excludes_adult_titles(self):
        self.assertEqual(anime.QUERY.count("isAdult: false"), 2)
        self.assertIn("isAdult", anime.BASE)  # checked again on every title (safe())
        self.assertIn('genre_not_in: ["Ecchi", "Hentai"]', anime.QUERY)

    def test_board_and_section(self):
        cfg = json.load(open(os.path.join(HERE, "config.json")))
        names = [b["name"] for b in cfg["boards"]]
        self.assertIn(cfg["anime"]["board"], names)
        html = open(os.path.join(HERE, "frontpage.html"), encoding="utf-8").read()
        self.assertIn('"Anime & Manga"', html.split("const GROUPS")[1].split("\n")[0])
        self.assertIn('"anime.js?v="', html)

    def test_page_code_parses(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        r = subprocess.run([node, "--check", os.path.join(HERE, "anime.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:400])

    def test_lemmy_drops_nsfw_posts(self):
        import frontpage as fp
        orig = fp.lemmy_posts
        fp.lemmy_posts = lambda inst, comm, limit: (inst, {"posts": [
            {"post": {"id": 1, "name": "ok", "nsfw": False, "published": "2026-12-14T00:00:00Z"}, "counts": {}, "creator": {}},
            {"post": {"id": 2, "name": "no", "nsfw": True, "published": "2026-12-14T00:00:00Z"}, "counts": {}, "creator": {}},
            {"post": {"id": 3, "name": "no", "published": "2026-12-14T00:00:00Z"}, "community": {"nsfw": True}, "counts": {}, "creator": {}}]})
        try:
            out = fp.fetch_lemmy({"instance": "lemmy.world", "community": "anime@ani.social"}, {})
        finally:
            fp.lemmy_posts = orig
        self.assertEqual([s["title"] for s in out], ["ok"])


if __name__ == "__main__":
    unittest.main()
