"""Importance: wide coverage and newsroom reporting outrank one person's post; nothing hits zero."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import frontpage as fp  # noqa: E402


def story(**kw):
    s = {"title": "Council approves new budget for county transit system", "source": "WESA", "source_kind": "rss",
         "url": "https://example.org/a", "thread_url": "https://example.org/a", "domain": "example.org",
         "norm": 0.6, "comments": 0, "boards": ["Pittsburgh"], "also": [], "related": []}
    s.update(kw)
    return s


class ImportanceTest(unittest.TestCase):
    def test_wide_coverage_beats_single_report(self):
        wide = story(related=[{"source": f"Outlet {i}"} for i in range(5)])
        self.assertGreater(fp.importance(wide), fp.importance(story()) + 1.5)

    def test_self_post_ramble_ranks_below_news(self):
        ramble = story(title="I say this every year", source="!gardening", source_kind="lemmy",
                       url="https://lemmy.world/post/123", thread_url="https://lemmy.world/post/123",
                       domain="lemmy.world", norm=3.0, comments=11)
        self.assertTrue(fp.is_self_post(ramble))
        self.assertLess(fp.importance(ramble), fp.importance(story()))

    def test_image_meme_is_a_self_post(self):
        meme = story(source_kind="lemmy", url="https://lemmy.world/pictrs/image/x.jpg", thread_url="https://lemmy.world/post/9")
        self.assertTrue(fp.is_self_post(meme))

    def test_trusted_newsroom_and_soft_news(self):
        ap = story(domain="apnews.com")
        self.assertGreater(fp.importance(ap), fp.importance(story()))
        guide = story(title="The ultimate holiday gift guide for car lovers")
        self.assertLess(fp.importance(guide), fp.importance(story()))
        self.assertGreater(fp.importance(story(domain="news.bbc.co.uk")), fp.importance(story()))

    def test_discussion_counts_for_link_posts(self):
        quiet = story(source_kind="lemmy", url="https://apnews.com/x", thread_url="https://lemmy.world/post/1", norm=0.5)
        busy = dict(quiet, norm=8.0, comments=300)
        self.assertGreater(fp.importance(busy), fp.importance(quiet) + 1)

    def test_buzz_counts_sources_chasing_a_new_name(self):
        import time
        now = time.time()
        mk = lambda t, src, age=1: story(title=t, source=src, ts=now - age * 3600)
        stories = [mk("Eisenkot wins vote to lead Israel", "A"), mk("Trump congratulates Eisenkot", "B"),
                   mk("Eisenkot's rise sends oil prices up", "C"), mk("Council Reveals budget for Pittsburgh", "D"),
                   mk("Pittsburgh weather turns cold", "E"), mk("the city reveals a plan", "F"),
                   mk("Pittsburgh bridge reopens", "G", age=60), mk("Pittsburgh schools", "H", age=70),
                   mk("Pittsburgh parks", "I", age=50), mk("Pittsburgh roads", "J", age=80)]
        b = fp.buzz(stories)
        self.assertEqual(b[0], 3)            # three outlets naming Eisenkot
        self.assertEqual(b[3], 1)            # "Reveals" is an ordinary word; Pittsburgh isn't rising
        self.assertGreater(fp.importance(stories[0], buzz_sources=3), fp.importance(stories[0]))

    def test_match_live_page_does_not_lead(self):
        for t in ("Aston Villa vs Liverpool LIVE: Premier League", "Knicks v Spurs live: Christmas Day updates"):
            self.assertTrue(fp.MATCH_LIVE_RE.search(t), t)
        for t in ("Trump vs. Powell: the fight over rates", "Roe v. Wade history to live on in new museum",
                  "Dylan vs. Baez, recorded live at Newport", "Steelers beat Ravens 24-17"):
            self.assertFalse(fp.MATCH_LIVE_RE.search(t), t)

    def test_match_live_page_ranks_lower(self):
        rel = [{"source": f"Outlet {i}"} for i in range(5)]
        self.assertLess(fp.importance(story(title="Aston Villa vs Liverpool LIVE: Premier League", related=rel)), fp.importance(story(related=rel)) - 1)

    def test_floor(self):
        self.assertGreater(fp.importance(story(title="lol", source_kind="lemmy", url="", norm=0)), 0)


if __name__ == "__main__":
    unittest.main()


class BaitTest(unittest.TestCase):
    def test_rage_and_teasers(self):
        for t in ["Senator SLAMS Fed chair over rate decision", "Host rips 'Woke' critics in unhinged rant",
                  "Fans furious after referee call", "Star fires back at haters", "Move sparks outrage among residents"]:
            self.assertEqual(fp.bait(t), "rage-bait", t)
        for t in ["You won't believe what this Pittsburgh bakery did", "Here's why everyone is switching phones",
                  "This video is going viral", "Ending STUNS fans: WATCH NOW", "Wait till you see this!!"]:
            self.assertEqual(fp.bait(t), "teaser", t)

    def test_plain_news_is_not_bait(self):
        for t in ["Car slams into storefront on Penn Avenue", "Rocket blasts off from Cape Canaveral", "Storm rips through Florida Panhandle",
                  "Fire destroys warehouse in the Strip District", "Fed holds rates steady, signals two cuts next year",
                  "NASA's Artemis II crew completes final dress rehearsal", "Council approves new budget for county transit system",
                  "What to know about the new transit budget", "Penguins edge Flyers 3-2 in overtime", "Pitt stuns No. 5 Duke",
                  "Wembanyama torches Lakers for 40"]:
            self.assertIsNone(fp.bait(t), t)

    def test_bait_ranks_lower(self):
        plain = story(title="Senator criticizes Fed chair over rate decision")
        rage = story(title="Senator SLAMS Fed chair over rate decision")
        self.assertLess(fp.importance(rage), fp.importance(plain) - 0.5)
