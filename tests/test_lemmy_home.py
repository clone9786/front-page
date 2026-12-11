"""fetch_lemmy reads a community from its home server first and falls back to the configured one."""
import os
import sys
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


if __name__ == "__main__":
    unittest.main()
