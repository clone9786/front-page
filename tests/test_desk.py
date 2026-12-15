"""Writer's desk deadline calendar (Dec 15): real dates from official pages, stale entries dropped and logged."""
import json, os, shutil, subprocess, sys, time, unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)


class Desk(unittest.TestCase):
    def test_config_entries_are_honest(self):
        cfg = json.load(open(os.path.join(HERE, "config.json")))
        items = cfg["desk"]["items"]
        self.assertGreaterEqual(len(items), 6)
        names = {b["name"] for b in cfg["boards"]}
        self.assertIn(cfg["desk"]["board"], names)
        for it in items:
            self.assertTrue(it["url"].startswith("https://"), it["name"])
            self.assertRegex(it["checked"], r"^\d{4}-\d\d-\d\d$")
            # every entry has real dates or is clearly marked as an estimate
            self.assertTrue(it.get("dates") or it.get("est"), it["name"])
            for label, d in it.get("dates", []):
                time.strptime(d, "%Y-%m-%d")

    def test_passed_dates_drop_out(self):
        import build
        cfg = {"desk": {"board": "Screenwriting", "items": [
            {"name": "Old", "url": "https://x", "checked": "2020-01-01", "dates": [["Final", "2020-02-01"]]},
            {"name": "Soon", "url": "https://y", "checked": "2026-12-15", "dates": [["Early", "2020-01-01"], ["Late", "2099-01-01"]]}]}}
        d = build.desk_data(cfg)
        self.assertEqual([i["name"] for i in d["items"]], ["Soon"])
        self.assertEqual(d["items"][0]["dates"], [["Late", "2099-01-01"]])

    @unittest.skipUnless(shutil.which("node"), "node not installed")
    def test_desk_js_parses(self):
        r = subprocess.run(["node", "--check", os.path.join(HERE, "desk.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        html = open(os.path.join(HERE, "frontpage.html"), encoding="utf-8").read()
        self.assertIn('"desk.js?v="', html)


if __name__ == "__main__":
    unittest.main()
