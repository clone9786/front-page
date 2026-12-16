"""Topics (topics.js): which topics a headline teaches, and that votes tilt without taking over.
Runs the real file under node with a small edition."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
TITLES = [
    "Steelers host Ravens with the AFC North on the line",
    "T.J. Watt returns to practice as Steelers prepare for Baltimore",
    "Mike Tomlin says T.J. Watt will play Sunday",
    "Aaron Rodgers and the Steelers offense look for answers",
    "Rodgers throws two touchdowns in Steelers win",
    "Penguins beat Kraken as Sidney Crosby scores twice",
    "Sidney Crosby ties another franchise record",
    "Penguins Fall To Kings In Overtime",
    "Penguins recall a forward from Wilkes-Barre",
    "Supreme Court to hear appeal of E. Jean Carroll verdict",
    "Supreme Court weighs tariffs case",
    "New tariffs on steel hit Pittsburgh manufacturers",
    "Retailers brace for tariffs before the holidays",
    "How to keep your pipes from freezing this week",
    "Nvidia unveils new AI chips",
    "AI chips shortage hits startups as Nvidia ramps up",
    "The best soup recipes for a cold night",
    "Rodgers says the offense is close",
    "Kendrick Lamar leads Grammy nominations",
    "Ravens' Lamar Jackson limited at practice",
]
HARNESS = """
global.window = global; global.document = {head: {appendChild() {}}, createElement: () => ({}), addEventListener() {}};
global.esc = s => String(s); global.patch = async () => {};
global.STATE = {weights: {}};
global.DATA = {stories: JSON.parse(process.argv[2]).map((t, i) => ({key: "k" + i, title: t}))};
require(process.argv[1]);
const S = DATA.stories, out = {topics: {}};
for (const s of S) out.topics[s.title] = TP.of(s);
// ten upvotes on a Steelers story: the topic stops at the cap, the story at 1.5x (Today about 1.22x)
for (let i = 0; i < 10; i++) TP.vote(S[0], 1);
out.w = STATE.weights;
out.f = TP.f(S[4]); out.fToday = TP.f(S[4], true); out.fOther = TP.f(S[13]);
for (let i = 0; i < 10; i++) TP.vote(S[14], -1);
out.fDown = TP.f(S[15]);
// Latest order: a boosted story moves up a little, not to the top
const list = S.slice(5).concat([S[4]]); const at = list.findIndex(s => s.key === "k4");
out.before = at; out.after = TP.order(list).findIndex(s => s.key === "k4");
out.why = TP.why(S[4]);
// a subject you add yourself in Tune ("tariffs") matches whole words in any headline
STATE.weights = {"topic:tariffs": 1.25}; TP.bump();
out.concept = [TP.f(S[12]), TP.f(S[0])];
// undo puts the weights back exactly
STATE.weights = {}; const v = TP.vote(S[10], 1); const had = JSON.stringify(STATE.weights); v.undo();
out.undo = [had, JSON.stringify(STATE.weights)];
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node not installed")
class TopicsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([NODE, "-e", HARNESS, str(HERE / "topics.js"), json.dumps(TITLES)], capture_output=True, text=True)
        assert r.returncode == 0, r.stderr[:600]
        cls.out = json.loads(r.stdout)

    def test_topics_are_real_names_and_subjects(self):
        t = self.out["topics"]
        self.assertIn("Steelers", t["Steelers host Ravens with the AFC North on the line"])
        self.assertIn("T.J. Watt", t["Mike Tomlin says T.J. Watt will play Sunday"])
        self.assertIn("Sidney Crosby", t["Penguins beat Kraken as Sidney Crosby scores twice"])
        self.assertIn("Penguins", t["Penguins Fall To Kings In Overtime"])        # Title Case: only known names
        self.assertNotIn("Fall", t["Penguins Fall To Kings In Overtime"])
        self.assertIn("Supreme Court", t["Supreme Court weighs tariffs case"])
        self.assertNotIn("tariffs", t["Supreme Court weighs tariffs case"])   # plain words only when you add them yourself
        self.assertEqual(self.out["concept"], [1.25 ** 0.5 * 0 + 1 + 0.5 * __import__("math").log2(1.25), 1])
        self.assertNotIn("Lamar", sum(t.values(), []))  # never half of somebody else's name
        self.assertIn("Rodgers", t["Rodgers throws two touchdowns in Steelers win"])
        self.assertEqual(t["How to keep your pipes from freezing this week"], [])
        self.assertEqual(t["The best soup recipes for a cold night"], [])      # nothing else in the edition shares it
        for ts in t.values():
            self.assertLessEqual(len(ts), 3)

    def test_votes_tilt_never_take_over(self):
        o = self.out
        self.assertTrue(all(0.5 <= w <= 2 for w in o["w"].values()), o["w"])
        self.assertLessEqual(o["f"], 1.5)
        self.assertGreater(o["f"], 1)
        self.assertLessEqual(o["fToday"], 1.23)
        self.assertEqual(o["fOther"], 1)
        self.assertGreaterEqual(o["fDown"], 0.5)
        self.assertLess(o["after"], o["before"])
        self.assertGreater(o["after"], 0)       # moved up a little, not to the top
        self.assertIn("more on Steelers", o["why"])
        self.assertEqual(o["undo"][1], "{}")

    def test_wired_in(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("topics.js"', html)
        self.assertIn("TP.vote(s, d)", html)
        self.assertIn('"topics.js"), OUT)', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/topics.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
