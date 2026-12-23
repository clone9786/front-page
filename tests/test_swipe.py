"""The Swipe tab (swipe.js): wired in, parses, learns taste only in the browser, and names no sources."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
JS = (HERE / "swipe.js").read_text(encoding="utf-8")

STUB = """
const store = {}; global.localStorage = new Proxy(store, {});
global.window = global; global.document = {createElement: () => ({}), head: {appendChild() {}}, addEventListener() {}};
global.matchMedia = () => ({matches: false});
global.pvKey = x => x.src;
"""


class SwipeTest(unittest.TestCase):
    def test_wired_in(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("swipe.js"', html)
        self.assertIn("data-swipe", html)
        self.assertIn('"swipe.js", "curve.js", "versus.js", "finder.js")', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/swipe.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))

    def test_private_tab_untouched_by_taste(self):
        # Taste lives in its own key and never reorders Private's stream.
        self.assertIn('swipe: "fpSwipe"', JS)
        private = (HERE / "private.js").read_text(encoding="utf-8")
        self.assertNotIn("fpSwipe", private)

    def test_no_haptics(self):
        # b, Dec 18: "no haptics".
        self.assertNotIn("vibrate", JS)

    def test_no_source_names(self):
        # Like Private, nothing here may name a site: sources are only ever b's own list.
        self.assertNotRegex(JS, r"https?://[a-z0-9.-]+\.[a-z]{2,}")

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_parses(self):
        r = subprocess.run(["node", "--check", str(HERE / "swipe.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_taste_scores(self):
        code = STUB + """
store.fpSwipe = JSON.stringify({w: {"src:A": 3, "by:pat": 2, "tag:red": 0.5}, mute: {"tag:blue": 1}});
""" + JS + """
const now = Date.now() / 1000, S = window.SW.score;
const a = {from: "A", ts: now}, b = {from: "B", ts: now}, c = {from: "B", by: "Pat", ts: now},
      d = {from: "B", tags: ["red"], ts: now}, e = {from: "A", tags: ["blue"], ts: now}, old = {from: "B", ts: now - 30 * 86400};
console.log(JSON.stringify([S(a), S(b), S(c), S(d), S(e), S(old), window.SW.feats(c)]));
"""
        out = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True)
        a, b, c, d, e, old, feats = json.loads(out.stdout)
        self.assertGreater(a, b)          # a liked source comes first
        self.assertGreater(c, b)          # so does a liked creator (matched case-insensitively)
        self.assertLess(d, b)             # a "less of this" tag sinks
        self.assertEqual(e, -1)           # a muted tag never shows
        self.assertLess(old, b)           # newer beats older at equal taste
        self.assertEqual(feats, ["src:B", "by:pat"])


if __name__ == "__main__":
    unittest.main()
