"""The Game Room (play.js): fair deals from real headlines, and the page wiring."""
import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402

STUB = """
global.window = {}; global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null};
global.localStorage = {}; global.DATA = {newsroom: "News"}; global.esc = s => s;
require(process.argv[1]); const T = window.room._t;
"""


def node(js):
    r = subprocess.run(["node", "-e", STUB + js, str(HERE / "play.js")], capture_output=True, text=True)
    if r.returncode:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout)


PEOPLE = ["Maria Keller", "Tom Avery", "Ines Duarte", "Paul Okafor", "Lena Fischer", "Raj Mehta", "Greta Olsen", "Sam Whitlock"]


@unittest.skipUnless(shutil.which("node"), "node not installed")
class PlayTest(unittest.TestCase):
    def test_onion_deal_is_ten_mixed_and_the_same_all_day(self):
        out = node("""
        const rows = []; for (let i = 0; i < 20; i++) { rows.push({title: `Area man number ${i} does a silly thing`, source: "The Onion"}); rows.push({title: `Escaped goat number ${i} found in a library`, source: "UPI"}); rows.push({title: `Something else happened in town ${i}`, source: "BBC"}); }
        const a = T.onionDeal(rows, "2026-12-24"), b = T.onionDeal(rows.slice().reverse(), "2026-12-24");
        console.log(JSON.stringify({n: a.length, fake: a.filter(x => x.fake).length, same: JSON.stringify(a) === JSON.stringify(b), src: [...new Set(a.map(x => x.source))], few: T.onionDeal(rows.slice(0, 6), "x")}));""")
        self.assertEqual(out["n"], 10)
        self.assertIn(out["fake"], (4, 5, 6))
        self.assertTrue(out["same"])
        self.assertEqual(sorted(out["src"]), ["The Onion", "UPI"])
        self.assertIsNone(out["few"])

    def test_quiz_blanks_a_real_name_and_never_gives_it_away(self):
        rows = []
        for i, p in enumerate(PEOPLE):
            for src in ("BBC", "Reuters"):
                rows.append({"title": f"Voters in the region turn against {p} over the new budget plan, {src} poll {'ab'[src == 'BBC']}{chr(97 + i)} finds", "source": src, "board": "News", "url": "https://x/1"})
        rows += [{"title": "Prices rose 2.4% in November as fuel costs climbed again", "source": "AP", "board": "News", "url": "https://x/2"},
                 {"title": "Company agrees to pay $310 million to settle the case", "source": "AP", "board": "News", "url": "https://x/3"}]
        qs = node(f"console.log(JSON.stringify(T.quizDeal({json.dumps(rows)}, '2026-12-18')));")
        titles = {r["title"] for r in rows}
        self.assertGreaterEqual(len(qs), 5)
        for q in qs:
            self.assertIn(q["h"]["title"], titles)
            self.assertEqual(q["text"].replace("_____", q["a"]), q["h"]["title"])
            self.assertNotIn(q["a"], q["text"])
            self.assertEqual(len(set(q["o"])), 4)
            self.assertEqual(q["o"].count(q["a"]), 1)

    def test_quiz_changes_on_friday(self):
        out = node("""console.log(JSON.stringify(["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"].map(d => T.quizWeek(new Date(d + "T09:00:00").getTime()))));""")
        self.assertEqual(out, ["2026-12-18", "2026-12-25", "2026-12-25", "2027-01-01"])

    def test_title_case_headlines_give_no_names(self):
        out = node("""console.log(JSON.stringify([T.namesIn("Why Every Voter In Ohio Is Suddenly Talking About Tom Avery"), T.namesIn("Former aide says Tom Avery ignored the warnings about flooding")]));""")
        self.assertEqual(out, [[], ["Tom Avery"]])

    def test_order_events_are_far_apart_and_never_leak_a_year(self):
        ev = [{"year": 1500 + 7 * i, "text": f"A treaty of some importance number {i} is signed between two kingdoms (pictured)."} for i in range(60)]
        ev.append({"year": 1066, "text": "The new king, crowned in 1066, is remembered for a very long time."})
        out = node(f"console.log(JSON.stringify(T.orderDeal({json.dumps(ev)}, 'd')));")
        ys = sorted(e["y"] for e in out)
        self.assertEqual(len(ys), 5)
        self.assertTrue(all(b - a >= 12 for a, b in zip(ys, ys[1:])))
        self.assertFalse(any("1066" in e["x"] or "pictured" in e["x"] for e in out))

    def test_places_and_distance(self):
        out = node("""const seen = []; for (let i = 0; i < 20; i++) seen.push(...T.placesFor(new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10)).map(p => p[0]));
        console.log(JSON.stringify({p: T.PLACES, seen: seen.length, uniq: new Set(seen).size, nyc: T.miles(40.44, -79.99, 40.71, -74.0)}));""")
        self.assertTrue(all(-58 < p[2] < 84 and -180 <= p[3] <= 180 for p in out["p"]))
        self.assertEqual(len({p[0] for p in out["p"]}), len(out["p"]))
        self.assertEqual(out["seen"], out["uniq"])
        self.assertAlmostEqual(out["nyc"], 315, delta=8)

    def test_record_says_how_often_you_were_right(self):
        out = node("""console.log(JSON.stringify(T.record([{p: 80, ans: "yes"}, {p: 80, ans: "no"}, {p: 80, ans: "yes"}, {p: 60}, {p: 50, ans: "no"}])));""")
        self.assertEqual(out, [["80", [2, 3]], ["50", [0, 1]]])

    def test_doors_are_unique(self):
        d = node("console.log(JSON.stringify(T.DOORS));")
        self.assertEqual(len({x[0] for x in d}), len(d))
        self.assertTrue(all(re.match(r"https?://", u) and t for u, t in d))


class WiringTest(unittest.TestCase):
    def test_ships_and_syncs(self):
        read = lambda f: (HERE / f).read_text(encoding="utf-8")
        self.assertIn('"Game Room", "play.js"', read("frontpage.html"))
        self.assertIn('"/play.js"', read("frontpage.py"))
        self.assertIn('"/world.json"', read("frontpage.py"))
        self.assertIn('"calls"', read("static.js"))
        for t in ("[data-mood=room] { --accent:#b4310a", "[data-mood=room] { --accent:#fdba74"):
            self.assertIn(t, read("moods.css"))
        w = json.loads(read("world.json"))
        self.assertTrue(w["land"].startswith("M"))

    def test_page_budget(self):
        # What a phone downloads first, measured the way the build ships it (without comment lines).
        self.assertLess(sum(len(build.lean((HERE / f).read_text(encoding="utf-8"), "0" * 8).encode()) for f in ("frontpage.html", "static.js")), 145_000)

    def test_lean_code_is_the_same_code(self):
        # No comment-looking line may sit inside a text the page shows, and every script must still parse.
        for f in sorted(HERE.glob("*.js")):
            src = f.read_text(encoding="utf-8")
            out = build.lean(src, "abcd1234")
            self.assertEqual(subprocess.run(["node", "--check", "-"], input=out, text=True, capture_output=True).stderr, "", f.name)
            self.assertNotIn('?v=" + VERSION', out, f.name)
            if f.name in ("lingo.js", "sideb.js", "film.js", "mission.js", "kitchen.js"):
                self.assertIn('.json?v=abcd1234"', out, f.name)


if __name__ == "__main__":
    unittest.main()
