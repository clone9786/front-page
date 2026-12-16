"""Search older stories: the rolling 30-day archive kept in cache.json and published one file per day."""
import os
import sys
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402


def story(key, title, ts, boards=("Steelers",), url=None):
    return {"key": key, "title": title, "ts": ts, "boards": list(boards), "source": "Steelers Depot",
            "url": url or f"https://example.com/{key}"}


class ArchiveTest(unittest.TestCase):
    def test_update_keeps_30_days_once_each(self):
        now = time.time()
        arc = build.archive_update({}, [story("a", "Watt returns", now - 3600), story("old", "Old news", now - 40 * 86400),
                                        story("w", "A wallpaper", now, boards=("Wallpapers",))], {"Wallpapers"}, now)
        self.assertEqual(set(arc), {"a"})
        arc = build.archive_update(arc, [story("a", "Watt returns (updated)", now), story("b", "Tomlin speaks", now)], set(), now)
        self.assertEqual(arc["a"][1], "Watt returns")       # first sighting kept, not rewritten every build
        self.assertEqual(len(arc), 2)
        later = build.archive_update(arc, [], set(), now + 31 * 86400)
        self.assertEqual(later, {})

    def test_story_on_a_skipped_board_is_left_out(self):
        now = time.time()
        arc = build.archive_update({}, [story("x", "Both", now, boards=("News", "Pittsburgh"))], {"News"}, now)
        self.assertEqual(arc, {})                             # any separate board in skip_boards leaves it out

    def test_files_per_day(self):
        t = 1765800000  # 2025-12-15 UTC
        arc = {"a": [t, "One", "https://e.com/1", "S1", "B1"], "b": [t + 60, "Two", "https://e.com/2", "S2", "B1"],
               "c": [t - 86400, "Three", "https://e.com/3", "S1", "B2"]}
        index, files = build.archive_files(arc)
        self.assertEqual([d for d, _ in index], sorted(files, reverse=True))
        d = time.strftime("%Y-%m-%d", time.gmtime(t))
        f = files[d]
        self.assertEqual([r[1] for r in f["r"]], ["Two", "One"])   # newest first
        self.assertEqual(f["s"][f["r"][0][3]], "S2")
        self.assertEqual(f["b"][f["r"][0][4]], "B1")

    def test_wired_in(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("archive.js"', html)
        self.assertIn('"archive.js"), OUT)', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/archive.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))
        wf = (HERE / ".github" / "workflows" / "publish.yml").read_text(encoding="utf-8")
        self.assertNotIn("git commit", wf)                    # the archive never goes into git history


if __name__ == "__main__":
    unittest.main()
