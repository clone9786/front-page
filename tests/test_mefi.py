"""MetaFilter, readers' comment feeds and quality-weighted places (b, Dec 18)."""
import sys
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import frontpage as fp  # noqa: E402
import talk  # noqa: E402

THREAD_FOR = fp.thread_for  # other tests replace fp.thread_for with a fake

FRONT = b"""<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>MetaFilter</title>
<item><title>The lost maps of the river</title><link>https://www.metafilter.com/211234/The-lost-maps</link>
<description>&lt;a href="https://example.org/maps"&gt;A history of river maps&lt;/a&gt; and why they matter. (via &lt;a href="https://www.metafilter.com/user/1"&gt;x&lt;/a&gt;)</description>
<dc:creator>poster</dc:creator><pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate></item>
<item><title>Not a post</title><link>https://example.com/elsewhere</link><pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate></item>
</channel></rss>"""

ASK = b"""<?xml version="1.0"?><rss version="2.0"><channel><title>Ask MetaFilter</title>
<item><title>How do I fix a squeaky stair?</title><link>https://ask.metafilter.com/400001/How-do-I-fix</link>
<description>Old house, oak treads.</description><pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate></item></channel></rss>"""

COMMENTS = b"""<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Comments on: The lost maps</title>
<item><title>The lost maps of the river</title><link>https://www.metafilter.com/211234/The-lost-maps</link><description>the post</description></item>
<item><title>By: alice</title><link>https://www.metafilter.com/211234/The-lost-maps#9001</link>
<description>&lt;p&gt;My grandfather surveyed part of this river.&lt;/p&gt;</description><pubDate>Fri, 18 Dec 2026 12:30:00 GMT</pubDate></item>
<item><title>By: bob</title><link>https://www.metafilter.com/211234/The-lost-maps#9002</link>
<description>alice, did he ever say how they handled the floods back then?</description><pubDate>Fri, 18 Dec 2026 12:40:00 GMT</pubDate></item>
</channel></rss>"""

WP = b"""<?xml version="1.0"?><rss version="2.0" xmlns:wfw="http://wellformedweb.org/CommentAPI/" xmlns:slash="http://purl.org/rss/1.0/modules/slash/"><channel><title>Fan blog</title>
<item><title>Steelers beat Ravens</title><link>https://fanblog.example/steelers-beat-ravens/</link><description>Recap.</description>
<pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate><wfw:commentRss>https://fanblog.example/steelers-beat-ravens/feed/</wfw:commentRss><slash:comments>42</slash:comments></item>
<item><title>No comments here</title><link>https://fanblog.example/quiet/</link><pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate></item>
</channel></rss>"""


class MefiTest(unittest.TestCase):
    def setUp(self):
        self.orig = fp.http_get
        self.calls = []
        pages = {"https://rss.metafilter.com/metafilter.rss": FRONT, "https://rss.metafilter.com/ask.rss": ASK,
                 "https://www.metafilter.com/211234/rss": COMMENTS, "https://fanblog.example/feed/": WP}

        def get(url, **kw):
            self.calls.append(url)
            return pages[url]
        fp.http_get = get
        fp.CACHE.pop("cfeeds", None)

    def tearDown(self):
        fp.http_get = self.orig
        fp.CACHE.pop("cfeeds", None)

    def test_front_page_post_links_to_the_article_and_its_thread(self):
        items = fp.fetch_mefi({"type": "mefi", "name": "MetaFilter", "url": "https://rss.metafilter.com/metafilter.rss"}, {})
        self.assertEqual(len(items), 1)
        it = items[0]
        self.assertEqual(it["id"], "mefi:www:211234")
        self.assertEqual(it["url"], "https://example.org/maps")
        self.assertEqual(it["thread_url"], "https://www.metafilter.com/211234/The-lost-maps")
        self.assertEqual(it["source_kind"], "mefi")

    def test_ask_is_its_own_thread(self):
        it = fp.fetch_mefi({"type": "mefi", "name": "Ask MetaFilter", "url": "https://rss.metafilter.com/ask.rss"}, {})[0]
        self.assertEqual(it["id"], "mefi:ask:400001")
        self.assertEqual(it["url"], it["thread_url"])

    def test_comments_skip_the_post_and_are_cached(self):
        c = THREAD_FOR("mefi:www:211234")
        self.assertEqual([x["author"] for x in c], ["alice", "bob"])
        self.assertIn("grandfather", c[0]["text"])
        THREAD_FOR("mefi:www:211234")
        self.assertEqual(self.calls.count("https://www.metafilter.com/211234/rss"), 1)

    def test_only_metafilter_hosts(self):
        self.assertEqual(THREAD_FOR("mefi:evil.example:1"), [])
        self.assertEqual(THREAD_FOR("mefi:www:../x"), [])

    def test_wordpress_comment_feed_is_noticed(self):
        items = fp.fetch_rss({"type": "rss", "name": "Fan blog", "url": "https://fanblog.example/feed/"}, {})
        a, b = items
        self.assertEqual(a["cfeed"], "https://fanblog.example/steelers-beat-ravens/feed/")
        self.assertEqual(a["ccount"], 42)
        self.assertEqual(a["comments"], 0)  # never changes clustering or ranking
        self.assertIsNone(b["cfeed"])

    def test_flat_thread_counts_named_replies(self):
        c = fp.comment_feed_tree("https://www.metafilter.com/211234/rss")
        self.assertEqual(talk.flat_exchanges(c), 1)


class PlaceWeightTest(unittest.TestCase):
    LONG = "This comment has real substance, walking through the reasoning step by step so the reader learns something new today, with a source and a worked example."

    def thread(self, source):
        c = lambda a, r=(): {"author": a, "text": self.LONG, "replies": list(r)}
        return {"source": source, "thread_url": "u", "comments": [c("a", [c("b", [c("a2")])]), c("d", [c("e")]), c("f")]}

    def test_lemmy_counts_less_than_hacker_news(self):
        hn = talk.score({"threads": [self.thread("Hacker News")]})[0]
        lem = talk.score({"threads": [self.thread("!movies")]})[0]
        self.assertGreater(hn, lem)

    def test_page_weighs_lemmy_too(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn("/^!|lemmy/i.test(c.from?.source) ? .5 : 1", html)


if __name__ == "__main__":
    unittest.main()
