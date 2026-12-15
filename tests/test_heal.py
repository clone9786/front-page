"""Feeds fix themselves (Dec 15): after repeated failures a feed switches to a news search for its own site,
keeps being tried, and switches back when it works again."""
import json, os, sys, tempfile, time, unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import frontpage as fp


def item(i, src="X"):
    return {"id": f"n:{i}", "title": f"Story {i} about something", "url": f"https://site.example/{i}", "source": src,
            "source_kind": "rss", "feed": "f", "author": "", "ts": time.time() - 60, "score": 0, "comments": 0,
            "thread_url": f"https://site.example/{i}", "body": "b", "_links": []}


class Heal(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.mkdtemp()
        self.cfg = os.path.join(tmp, "config.json")
        json.dump({"boards": [{"name": "B", "sources": [{"type": "rss", "name": "Daily Thing", "url": "https://feeds.dailything.org/rss"}]}]},
                  open(self.cfg, "w"))
        self.saved = (fp.CONFIG_PATH, fp.CACHE_PATH, dict(fp.FETCHERS), dict(fp.CACHE))
        fp.CONFIG_PATH, fp.CACHE_PATH = self.cfg, os.path.join(tmp, "cache.json")
        fp.CACHE.clear()
        self.up = False
        self.searched = []

        def rss(src, cfg):
            if not self.up:
                raise OSError("connection reset")
            return [item(1)]

        def news(src, cfg):
            self.searched.append(src["query"])
            return [item(2, "Some Publisher")]
        fp.FETCHERS["rss"], fp.FETCHERS["news"] = rss, news

    def tearDown(self):
        fp.CONFIG_PATH, fp.CACHE_PATH = self.saved[0], self.saved[1]
        fp.FETCHERS.clear(); fp.FETCHERS.update(self.saved[2])
        fp.CACHE.clear(); fp.CACHE.update(self.saved[3])

    def test_backup_then_restore(self):
        self.assertEqual(fp.backup_for({"type": "rss", "url": "https://feeds.dailything.org/rss"}), {"query": "site:dailything.org"})
        self.assertIsNone(fp.backup_for({"type": "rss", "url": "https://feeds.feedburner.com/x"}))
        for _ in range(fp.HEAL_AFTER - 1):
            fp._refresh()
            self.assertFalse(fp.CACHE["health"][0]["ok"])
        fp._refresh()  # third failure: backup takes over
        h = fp.CACHE["health"][0]
        self.assertTrue(h["ok"])
        self.assertEqual(h["backup"], "site:dailything.org")
        self.assertEqual([s["source"] for s in fp.CACHE["stories"]], ["Daily Thing"])
        self.assertEqual(fp.CACHE["heal_log"][-1]["what"], "backup")
        self.up = True
        for _ in range(fp.HEAL_RETRY):  # tried again within HEAL_RETRY updates, then back on its own feed
            fp._refresh()
        self.assertNotIn("backup", fp.CACHE["health"][0])
        self.assertEqual(fp.CACHE["heal_log"][-1]["what"], "restored")
        self.assertEqual(fp.CACHE["stories"][0]["url"], "https://site.example/1")


if __name__ == "__main__":
    unittest.main()
