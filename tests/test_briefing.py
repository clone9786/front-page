"""Your briefing (Dec 14): built from real headlines only; results read from the headline itself."""
import json, os, re, shutil, subprocess, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
HTML = open(os.path.join(HERE, "..", "frontpage.html"), encoding="utf-8").read()


@unittest.skipUnless(shutil.which("node"), "node not installed")
class Briefing(unittest.TestCase):
    def run_js(self, body):
        code = re.search(r"const RESULT = .*?\nfunction isResult\(b, t\) \{.*?\n\}\n", HTML, re.S).group(0) + re.search(r"function sameStory\(a, b\) \{.*?\n\}\n", HTML, re.S).group(0)
        return json.loads(subprocess.run(["node", "-e", code + body], capture_output=True, text=True, check=True).stdout)

    def test_results_from_headlines(self):
        cases = [("Steelers", "Steelers beat Ravens 24-17 to take the AFC North", True),
                 ("Penguins", "Penguins fall to Rangers in overtime", True),
                 ("Pitt", "Pitt tops Virginia Tech behind career night", True),
                 ("Penn State", "Brad Underwood's Best Quotes After Illinois Basketball's Rout of Penn State", True),
                 ("Steelers", "Steelers sign practice squad receiver", False),
                 ("Steelers", "NFL playoff picture Week 14: Packers plummet, 49ers clinch NFC West", False),
                 ("Penguins", "Minor league report: Penguins, Taylor Gauthier beat Phantoms", False),
                 ("Pirates", "Bucs Dugout community year in review: The top commenters of 2026", False),
                 ("Pitt", "10-1 Panthers Ready For Bounce Back Opportunity Tuesday", False),
                 ("Steelers", "Rapoport: Chargers Releasing Former Steelers Edge Rusher Bud Dupree", False),
                 ("Pitt", "Pitt Falls Out of AP Top-25 Following Blowout Loss to WVU", False),
                 ("Penguins", "Penguins host the Lightning after shootout win", False),
                 ("Steelers", "Yes, the Steelers really could be the AFC's No. 2 seed if they beat Jacksonville", False),
                 ("Steelers", "Ex-Steelers coach sees Bengals as team to beat in AFC", False),
                 ("Pitt", "WVU routs Pitt in Backyard Brawl", True)]
        got = self.run_js(f"console.log(JSON.stringify({json.dumps([[b, h] for b, h, _ in cases])}.map(([b, h]) => isResult(b, h))))")
        self.assertEqual(got, [w for _, _, w in cases])

    def test_same_story(self):
        got = self.run_js('console.log(JSON.stringify([sameStory("Massachusetts court blocks Kalshi from offering sports betting in the state", "Top Massachusetts court bars Kalshi from allowing sports bets on prediction market"), sameStory("Senate passes funding bill", "Steelers beat Ravens")]))')
        self.assertEqual(got, [True, False])

    def test_no_ai_wording(self):
        self.assertIn("Nothing here is written by AI", HTML)


class TomorrowWeather(unittest.TestCase):
    def test_tomorrow(self):
        import weather
        day = {"temperature_2m_max": [40.2, 35.6], "temperature_2m_min": [30, 28.4], "weather_code": [61, 71],
               "precipitation_probability_max": [60, 80]}
        self.assertEqual(weather.tomorrow(day), {"hi": 36, "lo": 28, "sky": "snow", "rain": 80})
        self.assertIsNone(weather.tomorrow({"temperature_2m_max": [40]}))


if __name__ == "__main__":
    unittest.main()


class ReadLater(unittest.TestCase):
    """Saved stories keep an offline copy (Dec 14); the service worker must never clear it."""
    def test_service_worker_keeps_offline_copies(self):
        sw = open(os.path.join(HERE, "..", "sw.js"), encoding="utf-8").read()
        self.assertIn('!k.startsWith("fp-read")', sw)
        self.assertIn('const RL = "fp-read-v1"', HTML)
