"""The edition leaves out fields the page rebuilds (build.slim / fillS). The page must rebuild exactly the same values."""
import json
import os
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import build  # noqa: E402
import frontpage as fp  # noqa: E402

NODE = shutil.which("node")
URLS = ["https://www.post-gazette.com/sports/steelers/2026/12/15/steelers-ravens-preview/stories/202612150101",
        "https://m.example.org/a/b/", "http://apnews.com/article/abc-123", "https://news.ycombinator.com/item?id=1",
        "https://example.com/caf%C3%A9", "https://Example.com/x", "https://example.com:8080/x", "https://example.com/a/../b",
        "https://www.bbc.co.uk/news/articles/c4g0l2k.amp", "https://example.com/path#frag", "https://example.com"]


class SlimTest(unittest.TestCase):
    def test_key_from_url_matches_norm_url(self):
        for u in URLS:
            k = build.key_from_url(u)
            if k is not None:
                self.assertEqual(k, fp.norm_url(u), u)
        self.assertIsNone(build.key_from_url("https://news.ycombinator.com/item?id=1"))
        self.assertIsNone(build.key_from_url("https://example.com/a/../b"))

    @unittest.skipUnless(NODE, "node not installed")
    def test_page_rebuilds_the_same_key(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        code = "\n".join(re.search(r"^const %s = .*$" % n, html, re.M).group(0) for n in ("fillUrl", "fillS"))
        rows = [{"url": u, "source": "X"} for u in URLS if build.key_from_url(u)]
        js = code + "\nconst rows = JSON.parse(process.argv[1]); rows.forEach(fillS); console.log(JSON.stringify(rows.map(r => [r.key, r.feed, r.source_kind])));"
        r = subprocess.run([NODE, "-e", js, json.dumps(rows)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:400])
        got = json.loads(r.stdout)
        for row, (key, feed, kind) in zip(rows, got):
            self.assertEqual(key, build.key_from_url(row["url"]), row["url"])
            self.assertEqual((feed, kind), ("X", "rss"))


if __name__ == "__main__":
    unittest.main()
