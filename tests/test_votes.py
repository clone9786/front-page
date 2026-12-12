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
