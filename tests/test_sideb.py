import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import sideb  # noqa: E402

NOW = datetime(2026, 12, 24, 17, tzinfo=timezone.utc).timestamp()
QUIET = lambda *a: None  # noqa: E731


def gift(title, platforms, end="N/A", **k):
    return dict({"title": title, "platforms": platforms, "end_date": end, "worth": "$5.00", "description": "First line. Second line.", "status": "Active", "open_giveaway_url": "https://www.gamerpower.com/open/x"}, **k)


class Readers(unittest.TestCase):
    def test_free(self):
        gifts = [gift("Bunnyhop (Epic Games) Giveaway", "PC, Epic Games Store", "2026-12-31 23:59:00"), gift("Dwarven Realms (Steam) Key Giveaway", "PC, Steam"), gift("Witch (IndieGala) Giveaway", "PC, DRM-Free"),
                 gift("Gone (Epic Games) Giveaway", "PC, Epic Games Store", "2026-12-20 23:59:00"), gift("Rude (itch.io) Giveaway", "PC, Itch.io", description="An NSFW game."), gift("Wisp (itchio) Giveaway", "PC, Itch.io, DRM-Free")]
        offer = lambda t, d, p=0: {"title": t, "promotions": {"upcomingPromotionalOffers": [{"promotionalOffers": [{"startDate": d, "discountSetting": {"discountPercentage": p}}]}]}}  # noqa: E731
        epic = {"data": {"Catalog": {"searchStore": {"elements": [offer("Mystery Game 10", "2026-12-25T16:00:00.000Z"), offer("Half off", "2026-12-25T16:00:00.000Z", 50), {"title": "x", "promotions": None}]}}}}
        r = sideb.free(lambda u: gifts if "gamerpower" in u else epic, NOW)
        self.assertEqual([(g["t"], g["s"], g["e"], g["x"]) for g in r["items"]], [("Bunnyhop", "Epic", "2026-12-31", "First line."), ("Dwarven Realms", "Steam", "", "First line."), ("Wisp", "itch.io", "", "First line.")])
        self.assertEqual(r["next"], [{"t": "A mystery game", "at": int(datetime(2026, 12, 25, 16, tzinfo=timezone.utc).timestamp())}])

    def test_deals(self):
        d = lambda i, n, save, pct: {"title": f"G{i}", "steamAppID": str(i), "steamRatingCount": str(n), "savings": str(save), "steamRatingPercent": str(pct), "salePrice": "1.99", "normalPrice": "9.99"}  # noqa: E731
        r = sideb.deals(lambda u: [d(1, 6000, 80, 90), d(2, 90000, 50, 97), d(3, 100, 90, 99), d(4, 9000, 20, 99), d(5, 9000, 90, 80), {"steamAppID": None}], QUIET)
        self.assertEqual([x["t"] for x in r["items"]], ["G2", "G1"])

    def test_players_keep_a_week_of_highs(self):
        old = {"high": {"440": {"2026-12-23": 900, "2026-12-01": 99999}}}
        r = sideb.players(lambda u: {"response": {"player_count": 100}}, old, NOW, QUIET)
        tf = next(g for g in r["items"] if g["id"] == 440)
        self.assertEqual((tf["now"], tf["hi"], r["high"]["440"]), (100, 900, {"2026-12-23": 900, "2026-12-24": 100}))
        self.assertEqual(r["items"][0]["id"], 440)
        tried = []

        def dead(u):
            tried.append(u)
            raise OSError("down")
        self.assertIsNone(sideb.players(dead, None, NOW, QUIET))
        self.assertLess(len(tried), 10)   # gives up early when Steam is down

    def test_records(self):
        row = lambda c, s, d, v: {"game": {"data": {"names": {"international": "Super Mario 64"}}}, "category": {"data": {"name": c}}, "players": {"data": [{"names": {"international": "A"}}, {"rel": "guest", "name": "B"}]},  # noqa: E731
                                  "runs": [{"run": {"times": {"primary_t": s}, "date": d, "weblink": "https://www.speedrun.com/r", "videos": {"links": [{"uri": v}]}}}]}

        def get(u):
            if "/sm64/" not in u:
                raise OSError("x")
            return {"data": [row("120 Star", 5714, "2026-04-26", "https://www.youtube.com/watch?v=KboxS9NNFJMhttps://youtu.be/KboxS9NNFJM"), row("Any%", 356, "2026-12-01", "https://youtu.be/Y1a_q2AZ9pk"), row("1 Star", 400, "2026-11-01", ""), {"runs": []}]}
        r = sideb.records(get, NOW, QUIET, QUIET)
        self.assertEqual([(x["c"], x["who"], x["v"]) for x in r["items"]], [("Any%", "A and B", "https://youtu.be/Y1a_q2AZ9pk"), ("1 Star", "A and B", "")])
        self.assertEqual(r["of"], 1)

    def test_last_good_copy_and_write(self):
        def dead(u):
            raise OSError("down")
        old = {"players": {"at": 1, "items": [{"id": 440, "n": "TF2", "now": 1, "hi": 2}], "high": {"440": {"2026-12-24": 2}}}}
        r = sideb.fetch(old, dead, NOW, QUIET, QUIET)
        self.assertEqual(r, old)
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, "data"))
            sideb.write(r, d)
            with open(os.path.join(d, "data", "sideb.json"), encoding="utf-8") as f:
                self.assertEqual(sorted(json.load(f)["players"]), ["at", "items"])
        self.assertIn("players in 1 games", sideb.say(r))


JS = """
global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null}; global.window = {}; global.setInterval = () => 0;
require(process.argv[1]); const T = window.sideb._t, A = require("assert"), B = require(process.argv[2]).items;
const s = (trackName, artistName, x = {}) => ({trackName, artistName, collectionName: "", previewUrl: "https://a", ...x});
A.equal(T.match([s("Juicy Fruit", "Karaoke Stars"), s("Juicy Fruit (12\\" Mix)", "Mtume")], "Mtume", "Juicy Fruit").artistName, "Mtume");
A.equal(T.match([s("Say Yeah (Radio Edit)", "Wiz Khalifa")], "Wiz Khalifa", "Say Yeah").trackName, "Say Yeah (Radio Edit)");
A.equal(T.match([s("Today", "Jefferson Airplane")], "Tom Scott", "Today"), null); A.equal(T.match([s("(Not Just) Knee Deep", "Funkadelic")], "Funkadelic", "(Not Just) Knee Deep").artistName, "Funkadelic");
A.equal(T.match([{...s("ABC", "The Jackson 5"), previewUrl: ""}], "The Jackson 5", "ABC"), null);
const c = (n, d, x = {}) => ({wrapperType: "collection", collectionName: n, releaseDate: d + "T08:00:00Z", trackCount: 10, artistId: 1, artistName: "Me", collectionViewUrl: "u" + n, collectionExplicitness: "cleaned", ...x});
A.deepEqual(T.releases([{wrapperType: "artist"}, c("Live", "2026-12-04"), c("Live", "2026-12-04", {collectionExplicitness: "explicit", collectionViewUrl: "best"}), c("Song (feat. Me) - Single", "2026-12-20", {artistId: 2, artistName: "You", trackCount: 1})], 1).map(r => [r.n, r.k, r.by, r.u]), [["Song (feat. Me)", "Single", "You", "uSong (feat. Me) - Single"], ["Live", "Album", "", "best"]]);
A.equal(T.span(5714), "1:35:14"); A.equal(T.span(356.7), "5:56.70"); A.equal(T.span(65), "1:05"); A.equal(T.span(12.5), "12.50 seconds");
A.equal(T.mood(5), "A ghost town"); A(/^Alive/.test(T.mood(329)));
const g = [{id: "a", s: "q"}, {id: "b", s: "h"}, {id: "c", s: "e"}, {id: "d", s: "h", d: 1}];
A.equal(T.choose(g, "q").id, "a"); A.equal(T.choose(g, "h", "b").id, "a"); A.equal(T.choose(g, "h", "a").id, "b"); A.equal(T.choose([g[2]], "h"), null); A.equal(T.choose([g[0]], "q", "a").id, "a");
A(B.length >= 45); B.forEach(b => A(b.a && b.t && b.a2 && b.t2 && b.x && b.y >= b.y2, b.t)); A.equal(new Set(B.map(b => b.t)).size, B.length);
"""


class Page(unittest.TestCase):
    def test_page_logic(self):
        r = subprocess.run(["node", "-e", JS, os.path.join(ROOT, "sideb.js"), os.path.join(ROOT, "beats.json")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
