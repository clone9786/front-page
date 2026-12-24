"""fetch_lemmy reads a community from its home server first and falls back to the configured one."""
import os
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import frontpage as fp  # noqa: E402


POST = {"posts": [{"post": {"id": 7, "name": "Hi", "url": "https://x.org/a", "published": "2026-12-11T00:00:00Z"},
                   "counts": {"score": 3, "comments": 1}, "creator": {"name": "u"}}]}


class LemmyHome(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.real = fp.get_json
        fp.BAD_HOMES.clear()

    def tearDown(self):
        fp.get_json = self.real

    def test_home_first(self):
        fp.get_json = lambda url, timeout=20, tries=5: (self.calls.append(url), POST)[1]
        out = fp.fetch_lemmy({"instance": "lemmy.world", "community": "philosophy@lemmy.ml"}, {})
        self.assertIn("https://lemmy.ml/api/v3/post/list", self.calls[0])
        self.assertIn("community_name=philosophy&", self.calls[0] + "&")
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(out[0]["id"], "lemmy:lemmy.ml:7")
        self.assertEqual(out[0]["thread_url"], "https://lemmy.ml/post/7")
        self.assertEqual(out[0]["source"], "!philosophy")

    def test_fallback_and_remember(self):
        def fake(url, timeout=20, tries=5):
            self.calls.append(url)
            if url.startswith("https://kbin.example/"):
                raise OSError("not lemmy")
            return POST
        fp.get_json = fake
        out = fp.fetch_lemmy({"instance": "lemmy.world", "community": "a@kbin.example"}, {})
        self.assertEqual(out[0]["id"], "lemmy:lemmy.world:7")
        self.assertIn("community_name=a%40kbin.example", self.calls[1])
        fp.fetch_lemmy({"instance": "lemmy.world", "community": "b@kbin.example"}, {})
        self.assertEqual(len(self.calls), 3)  # the failed home is skipped the second time

    def test_local_community(self):
        fp.get_json = lambda url, timeout=20, tries=5: (self.calls.append(url), POST)[1]
        fp.fetch_lemmy({"instance": "lemmy.world", "community": "movies"}, {})
        self.assertEqual(len(self.calls), 1)
        self.assertIn("https://lemmy.world/", self.calls[0])


class Topics(unittest.TestCase):
    """Looked-up topics run out on different days, and an old answer beats no answer."""
    def setUp(self):
        self.real, self.kept = fp.get_json, dict(fp.RESOLVED)
        fp.RESOLVED.clear()

    def tearDown(self):
        fp.get_json = self.real
        fp.RESOLVED.clear()
        fp.RESOLVED.update(self.kept)

    def test_lookups_are_spread_out(self):
        asked = []
        fp.get_json = lambda url, **k: (asked.append(url), {"communities": []})[1]
        now = time.time()
        due = []
        for day in range(1, 11):
            asked.clear()
            for i in range(200):
                fp.RESOLVED[f"x.org|topic{i}|2"] = {"at": now - day * 86400, "names": ["a@x.org"]}
                fp.resolve_lemmy_topic("x.org", f"topic{i}", 2)
            due.append(len(asked))
        self.assertEqual(due[:2], [0, 0], "nothing is asked again within two days")
        self.assertEqual(due[-1], 200, "everything is asked again in the end")
        steps = [b - a for a, b in zip(due, due[1:])]
        self.assertLess(max(steps), 70, "no day has them all")

    def test_old_answer_survives_a_failure(self):
        def down(url, **k):
            raise OSError("rate limited")
        fp.get_json = down
        fp.RESOLVED["x.org|steam|2"] = {"at": 0, "names": ["steam@x.org"]}
        self.assertEqual(fp.resolve_lemmy_topic("x.org", "steam", 2), ["steam@x.org"])
        with self.assertRaises(OSError):
            fp.resolve_lemmy_topic("x.org", "new", 2)


class NewsWindow(unittest.TestCase):
    def test_quiet_subjects_look_further_back(self):
        seen, real = [], fp.fetch_rss
        fp.fetch_rss = lambda src, cfg: seen.append(src["url"]) or []
        try:
            for days in (None, 2, 14):
                fp.fetch_news(dict({"query": "q"}, **({"max_age_days": days} if days else {})), {})
        finally:
            fp.fetch_rss = real
        self.assertEqual([u.split("when%3A")[1].split("&")[0] for u in seen], ["3d", "3d", "14d"])


if __name__ == "__main__":
    unittest.main()
