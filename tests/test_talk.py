"""Best conversations (talk.py) and the page's conversation features (talk.js)."""
import shutil
import subprocess
import sys
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import talk  # noqa: E402

LONG = "This is a comment with real substance in it, because it walks through the reasoning step by step and gives the reader something to think about rather than a joke."


def c(author, text, replies=(), ts=0):
    return {"author": author, "text": text, "ts": ts, "replies": list(replies)}


def story(key, board, title="A headline", **kw):
    return dict({"key": key, "title": title, "boards": [board], "ts": time.time()}, **kw)


def argument():
    """Three people going back and forth."""
    return {"threads": [{"source": "Hacker News", "thread_url": "https://news.ycombinator.com/item?id=1", "comments": [
        c("ann", LONG, [c("bob", "I disagree, and here is why: the numbers in the article don't add up at all.", [
            c("ann", "Fair, but the second table accounts for that if you read the footnote.", [
                c("cat", LONG)])])]),
        c("dan", LONG), c("eve", "lol")]}]}


def pile_on():
    """Lots of one-liners, nobody talking to anybody."""
    return {"threads": [{"source": "Lemmy", "thread_url": "https://x/post/1",
                         "comments": [c(f"u{i}", "so true") for i in range(200)]}]}


class TalkTest(unittest.TestCase):
    def test_back_and_forth_beats_a_pile_of_one_liners(self):
        self.assertGreater(talk.score(argument())[0], 0)
        self.assertEqual(talk.score(pile_on())[0], 0)

    def test_replying_to_yourself_is_not_an_exchange(self):
        d = {"threads": [{"source": "HN", "comments": [c("ann", LONG, [c("ann", LONG, [c("ann", LONG)])]), c("ann", LONG)]}]}
        self.assertEqual(talk.score(d)[0], 0)

    def test_size_is_on_a_log_scale(self):
        big = {"threads": [{"source": "HN", "comments": argument()["threads"][0]["comments"] * 40}]}
        self.assertLess(talk.score(big)[0], 4 * talk.score(argument())[0])

    def test_highlight_is_real_text_and_a_reply_from_someone_else(self):
        q, r = talk.highlight(argument())
        self.assertEqual(q["a"], "ann")
        self.assertIn(q["x"][:40], LONG)
        self.assertEqual(r["a"], "bob")
        self.assertEqual(q["u"], "https://news.ycombinator.com/item?id=1")

    def test_excerpt_cuts_on_a_word(self):
        e = talk.excerpt(LONG * 3, 100)
        self.assertLessEqual(len(e), 101)
        self.assertTrue(e.endswith("…"))
        self.assertIn(e[:-1].rsplit(" ", 1)[-1], LONG.split())

    def test_pick_one_per_board_no_bait_no_separate_boards(self):
        items = [(story("a", "Steelers"), argument(), "p1"), (story("b", "Steelers"), argument(), "p2"),
                 (story("c", "Science", bait="rage"), argument(), "p3"), (story("d", "News"), argument(), "p4"),
                 (story("e", "Film & TV"), pile_on(), "p5"), (story("f", "Film & TV"), argument(), "p6")]
        out = talk.pick(items, time.time(), ["News"])
        self.assertEqual([x["k"] for x in out["top"]], ["a", "f"])
        self.assertEqual(set(out["n"]), {"p1", "p2", "p3", "p4", "p5", "p6"})
        self.assertEqual(out["n"]["p5"], 200)
        self.assertNotIn("score", out["top"][0]["q"])

    def test_page_wiring(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertIn('loadJS("talk.js"', html)
        self.assertIn('data-ts="${c.ts || 0}"', html)
        self.assertIn('"talk.js"), OUT)', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/talk.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))
        self.assertIn('"ckept"', (HERE / "static.js").read_text(encoding="utf-8"))

    @unittest.skipUnless(shutil.which("node"), "node not installed")
    def test_talk_js_parses(self):
        r = subprocess.run(["node", "--check", str(HERE / "talk.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
