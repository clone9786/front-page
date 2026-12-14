"""Votes tilt the balance but never take it over (b, Dec 12)."""
import json, os, re, shutil, subprocess, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
HTML = open(os.path.join(HERE, "..", "frontpage.html"), encoding="utf-8").read()


@unittest.skipUnless(shutil.which("node"), "node not installed")
class VoteWeights(unittest.TestCase):
    def weigh(self, weights, story):
        code = re.search(r"const ease = .*?\nconst weight = [^\n]*\n", HTML, re.S).group(0)
        js = f"let STATE = {{weights: {json.dumps(weights)}}};\n{code}\nconsole.log(JSON.stringify(weight({json.dumps(story)})));"
        return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)

    story = {"source": "Steelers Depot", "domain": "steelersdepot.com", "boards": ["Steelers"]}

    def test_no_votes_is_even(self):
        self.assertEqual(self.weigh({}, self.story), 1)

    def test_outlet_and_site_count_once(self):
        one = self.weigh({"src:Steelers Depot": 1.5}, self.story)
        both = self.weigh({"src:Steelers Depot": 1.5, "dom:steelersdepot.com": 1.5}, self.story)
        self.assertAlmostEqual(one, both)

    def test_boost_has_a_ceiling(self):
        w = self.weigh({"src:Steelers Depot": 4, "dom:steelersdepot.com": 4}, self.story)
        self.assertLessEqual(w, 2.0001)
        self.assertGreater(w, 1.5)

    def test_demotion_keeps_full_effect(self):
        w = self.weigh({"src:Steelers Depot": 2.25, "dom:steelersdepot.com": 0.44}, self.story)
        self.assertAlmostEqual(w, 0.44)


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(shutil.which("node"), "node not installed")
class CommentOrder(unittest.TestCase):
    """Best comments first by substance, not applause (Dec 14)."""
    def test_substance_beats_score(self):
        code = re.search(r"function countTree.*?\n", HTML).group(0) + re.search(r"function isQuip.*?\n", HTML).group(0) + re.search(r"function substance\(c\) \{.*?\n\}\n", HTML, re.S).group(0)
        js = code + """
const quip = {text: "lol same", score: 500, replies: []};
const real = {text: "The deal only covers two years and the renewal depends on a vote nobody has scheduled yet, see https://x.gov/f.pdf", score: 3, replies: [{text: "good catch", replies: []}]};
console.log(substance(real) > substance(quip));"""
        out = subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout.strip()
        self.assertEqual(out, "true")
