"""4chan picture fetcher: polite requests (If-Modified-Since, spacing), worksafe only, pictures only."""
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from unittest import mock

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
os.environ.setdefault("FP_CACHE", os.path.join(tempfile.mkdtemp(), "cache.json"))
import frontpage as fp  # noqa: E402

NOW = 1_800_000_000
CATALOG = [{"page": 1, "threads": [
    {"no": 1, "sticky": 1, "sub": "Rules", "time": NOW},
    {"no": 10, "sub": "Mountains &amp; lakes", "time": NOW - 500, "tim": 100, "ext": ".jpg", "w": 3840, "h": 2160,
     "last_replies": [], "replies": 40, "country": "US"},
]}]
THREAD = {"posts": [
    {"no": 10, "sub": "Mountains &amp; lakes", "time": NOW - 500, "tim": 100, "ext": ".jpg", "w": 3840, "h": 2160, "tn_w": 250, "tn_h": 140},
    {"no": 11, "time": NOW - 400, "tim": 101, "ext": ".png", "w": 2560, "h": 1440, "tn_w": 250, "tn_h": 140, "com": "nice"},
    {"no": 12, "time": NOW - 300, "tim": 102, "ext": ".webm", "w": 1920, "h": 1080},
    {"no": 13, "time": NOW - 200, "tim": 103, "ext": ".jpg", "w": 800, "h": 600},
    {"no": 14, "time": NOW - 100, "com": "text only"},
]}


class Resp(io.BytesIO):
    def __init__(self, data, lm="Fri, 11 Dec 2026 10:00:00 GMT"):
        super().__init__(json.dumps(data).encode())
        self.headers = {"Last-Modified": lm}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class FourChanTest(unittest.TestCase):
    def setUp(self):
        fp.CACHE.pop("chan_http", None)
        fp.CHAN_LAST[0] = 0
        self.calls = []

    def opener(self, not_modified=False):
        def urlopen(req, timeout=0):
            self.calls.append((req.full_url, dict(req.header_items())))
            if not_modified:
                raise urllib.error.HTTPError(req.full_url, 304, "Not Modified", {}, None)
            return Resp(CATALOG if req.full_url.endswith("catalog.json") else THREAD)
        return urlopen

    def test_pictures_only_and_shape(self):
        with mock.patch("urllib.request.urlopen", self.opener()), mock.patch("time.sleep"):
            items = fp.fetch_fourchan({"board": "wg", "threads": 3}, {})
        self.assertEqual([i["id"] for i in items], ["4chan:wg:11", "4chan:wg:10"])  # newest first; no webm, small or text
        a = items[0]
        self.assertEqual(a["url"], "https://i.4cdn.org/wg/101.png")
        self.assertEqual(a["image"], "https://i.4cdn.org/wg/101s.jpg")
        self.assertEqual(a["title"], "Mountains & lakes")
        self.assertEqual(a["thread_url"], "https://boards.4chan.org/wg/thread/10#p11")
        self.assertEqual((a["w"], a["h"], a["source_kind"]), (2560, 1440, "4chan"))
        self.assertIsNone(a["author"])
        self.assertEqual(len(self.calls), 2)  # catalog + the one non-sticky thread

    def test_if_modified_since_and_304_reuse(self):
        with mock.patch("urllib.request.urlopen", self.opener()), mock.patch("time.sleep"):
            first = fp.fetch_fourchan({"board": "wg"}, {})
        self.calls.clear()
        with mock.patch("urllib.request.urlopen", self.opener(not_modified=True)), mock.patch("time.sleep"):
            again = fp.fetch_fourchan({"board": "wg"}, {})
        self.assertEqual(first, again)
        self.assertTrue(all(h.get("If-modified-since") for _, h in self.calls), self.calls)
        # remembered copies are slimmed (no unused fields)
        self.assertNotIn("country", json.dumps(fp.CACHE["chan_http"]))

    def test_requests_are_spaced(self):
        sleeps = []
        with mock.patch("urllib.request.urlopen", self.opener()), mock.patch("time.sleep", sleeps.append):
            fp.fetch_fourchan({"board": "wg"}, {})
        self.assertTrue(sleeps and all(s > 0.5 for s in sleeps), sleeps)

    def test_worksafe_only(self):
        with self.assertRaises(fp.SkipSource):
            fp.fetch_fourchan({"board": "b"}, {})

    def test_gallery_pictures_never_cluster(self):
        items = [{"title": "Mountains and lakes at dawn wallpaper", "source_kind": "4chan", "ts": NOW, "key": str(i),
                  "id": str(i), "url": f"u{i}", "source": "4chan /wg/", "boards": ["Wallpapers"], "also": [],
                  "related": [], "norm": 1, "comments": 0, "score": 0, "domain": "i.4cdn.org"} for i in range(3)]
        self.assertEqual(len(fp.cluster(items)), 3)


if __name__ == "__main__":
    unittest.main()
