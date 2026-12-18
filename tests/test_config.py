"""Config sanity: every board has a home on Today, and sources are well formed."""
import json
import os
import re
import unittest
from pathlib import Path

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import sys
sys.path.insert(0, HERE)
TYPES = {"rss", "news", "lemmy", "lemmy_topic", "hn_front", "hn_search", "bsky_search", "fourchan", "mefi"}


class ConfigTest(unittest.TestCase):
    def setUp(self):
        self.cfg = json.loads(Path(HERE, "config.json").read_text(encoding="utf-8"))
        self.html = Path(HERE, "frontpage.html").read_text(encoding="utf-8")

    def test_every_board_is_in_a_section(self):
        m = re.search(r"const GROUPS = (\[.*?\]\]\]);", self.html, re.S)
        grouped = {b for _, bs in json.loads(m.group(1)) for b in bs}
        for b in self.cfg["boards"]:
            if b.get("layout"):  # has its own view (News), not a section board
                continue
            self.assertIn(b["name"], grouped, f"add {b['name']!r} to GROUPS in frontpage.html")

    def test_news_board(self):
        news = [b for b in self.cfg["boards"] if b.get("layout") == "news"]
        self.assertEqual(len(news), 1, "exactly one News board")
        desks = set(re.findall(r'\["(\w+)", "[^"]+"\]', re.search(r"const DESKS = (\[.*?\]\]);", self.html).group(1)))
        for s in news[0]["sources"]:
            self.assertIn(s.get("desk"), desks | {"top"}, s)
            self.assertIn(s["type"], ("rss", "news"), "News is newsrooms only")
            if s["type"] == "rss":
                self.assertTrue(s.get("outlet"), "rss sources name their outlet, so outlets are counted once")

    def test_sources_are_well_formed(self):
        names = [b["name"] for b in self.cfg["boards"]]
        self.assertEqual(len(names), len(set(names)))
        for b in self.cfg["boards"]:
            self.assertTrue(b["sources"], b["name"])
            for s in b["sources"]:
                self.assertIn(s["type"], TYPES, (b["name"], s))
                if s["type"] in ("rss", "mefi"):
                    self.assertTrue(s["url"].startswith("https://"), s)
                if s["type"] in ("news", "lemmy_topic", "hn_search", "bsky_search"):
                    self.assertTrue(s.get("query"), s)
                if s["type"] == "fourchan":
                    import frontpage as fp
                    self.assertIn(s["board"], fp.CHAN_WORKSAFE, "4chan: worksafe boards only")
                    self.assertTrue(b.get("gallery"), "4chan pictures stay in a gallery board, off Today")
                self.assertNotIn("reddit.com", json.dumps(s).lower(), "never pull from Reddit")

    def test_betting_board_covers_gambling(self):
        bet = next(b for b in self.cfg["boards"] if b["name"] == "Betting & Odds")
        self.assertIn("gambling", bet["reddit"])
        self.assertTrue(any("gambling" in s.get("covers", []) for s in bet["sources"]))


if __name__ == "__main__":
    unittest.main()
