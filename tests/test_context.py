"""Background from Wikipedia (context.js): which names a headline yields. Runs the real file under node."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
NODE = shutil.which("node")
HARNESS = """
global.window = global; global.document = {head: {appendChild() {}}, createElement: () => ({})};
require(process.argv[1]);
const out = {}; for (const t of JSON.parse(process.argv[2])) out[t] = ctxNames(t).map(c => c.v);
console.log(JSON.stringify(out));
"""


@unittest.skipUnless(NODE, "node not installed")
class ContextNamesTest(unittest.TestCase):
    def names(self, *titles):
        r = subprocess.run([NODE, "-e", HARNESS, str(HERE / "context.js"), json.dumps(titles)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:400])
        return json.loads(r.stdout)

    def test_names(self):
        got = self.names(
            "US Border Patrol agent charged with murder in Alex Pretti killing",
            "WATCH: 'Avengers: Doomsday' world premiere in Los Angeles",
            "Bank of America cuts rates as Federal Reserve holds",
            "Steelers' defense finds its footing in December",
            "How to keep your pipes from freezing this week",
            "Pittsburgh City Council Approves 2027 Budget")
        first = lambda t: [v[0] for v in got[t]]
        self.assertEqual(first("US Border Patrol agent charged with murder in Alex Pretti killing"), ["US Border Patrol", "Alex Pretti"])
        self.assertEqual(first("WATCH: 'Avengers: Doomsday' world premiere in Los Angeles"), ["Avengers: Doomsday", "Los Angeles"])
        self.assertEqual(first("Bank of America cuts rates as Federal Reserve holds"), ["Bank of America", "Federal Reserve"])
        self.assertEqual(got["Steelers' defense finds its footing in December"], [])   # first word and month don't count
        self.assertEqual(got["How to keep your pipes from freezing this week"], [])
        self.assertIn("Pittsburgh City Council", got["Pittsburgh City Council Approves 2027 Budget"][0])  # Title Case: parts of runs

    def test_ships_and_stays_lazy(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("context.js"', html)
        self.assertNotIn("en.wikipedia.org", html)
        self.assertIn('"context.js"), OUT)', (HERE / "build.py").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
