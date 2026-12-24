"""The Private section: off by default, nothing built or published, addresses parsed safely."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
HTML = (HERE / "frontpage.html").read_text(encoding="utf-8") + "\n" + (HERE / "private.js").read_text(encoding="utf-8")


def fn(name):
    m = re.search(r"\nfunction " + name + r"\(.*?\n}\n", HTML, re.S)
    return m.group(0)


@unittest.skipUnless(shutil.which("node"), "needs node")
class PrivateTest(unittest.TestCase):
    def run_js(self, body):
        code = fn("pvParse") + fn("pvDetect") + fn("pvMedia") + fn("pvRelayURL") + body
        out = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True)
        return json.loads(out.stdout)

    def test_parse_addresses(self):
        got = self.run_js("""console.log(JSON.stringify([
          "pics@Example.Social", "!pics@example.social", "https://example.social/c/pics",
          "https://home.example/c/pics@example.social", "pics", "javascript:alert(1)@x.y",
          "https://example.social/c/pics/../../x", "a b@example.social"].map(pvParse)))""")
        self.assertEqual(got[:4], [{"inst": "example.social", "name": "pics"}] * 4)
        self.assertEqual(got[4:], [None, None, None, None])

    def test_media_kinds(self):
        got = self.run_js("""console.log(JSON.stringify(["https://i.example/a.gifv", "https://i.example/a.MP4?x=1",
          "https://i.example/a.gif", "https://i.example/a.jpg", "https://example.com/watch/abc", null].map(pvMedia)))""")
        self.assertEqual([g["kind"] for g in got], ["video", "video", "gif", "image", "link", "link"])
        self.assertEqual(got[0]["src"], "https://i.example/a.mp4")

    def test_detect_kinds(self):
        got = self.run_js("""console.log(JSON.stringify([
          "pics@example.social", "https://bsky.app/profile/someone.example", "https://bsky.app/profile/did:plc:abc/feed/hot",
          "https://www.redgifs.com/users/someone", "https://redgifs.com/browse?tags=a,b", "https://example.social/@someone",
          "https://example.social/tags/art", "https://stories.example/WhatsNew.html", "stories.example/feed.xml",
          "# a comment", "", "not a link", "javascript:alert(1)", "ftp://example.com/x"].map(x => pvDetect(x) && pvDetect(x).kind)))""")
        self.assertEqual(got, ["lemmy", "bsky", "bsky-feed", "redgifs", "redgifs", "masto", "masto-tag", "web", "web",
                               None, None, None, None, None])

    def test_picture_boards(self):
        got = self.run_js("""console.log(JSON.stringify([
          "https://pics.example/index.php?page=post&s=list&tags=a_b", "https://host.example/sub/index.php?page=post&s=list",
          "https://pics.example/index.php?page=post&s=list&tags=all", "https://other.example/posts?tags=c",
          "https://other.example/posts", "https://pics.example/index.php?page=post&s=view&id=1"].map(pvDetect)))""")
        self.assertEqual([g["kind"] for g in got], ["gbooru", "gbooru", "gbooru", "dbooru", "dbooru", "web"])
        self.assertEqual((got[0]["base"], got[0]["tags"]), ("https://pics.example/index.php", "a_b"))
        self.assertEqual(got[1]["base"], "https://host.example/sub/index.php")
        self.assertEqual(got[2]["tags"], "")
        self.assertEqual((got[3]["origin"], got[3]["tags"]), ("https://other.example", "c"))

    def test_gallery_index(self):
        got = self.run_js(fn("pvBanned") + """console.log(JSON.stringify([
          pvDetect("https://idx.example/?f_cats=1&f_search=blue+sky").kind, pvDetect("https://idx.example/?f_search=blue+sky").tags,
          pvBanned("temporarily banned due to an excessive request rate. The ban expires in 2 minutes and 5 seconds"),
          pvBanned("temporarily banned"), pvBanned("<table>fine</table>")]))""")
        self.assertEqual(got, ["gallery", "blue sky", 125, 3600, 0])
        pv = (HERE / "private.js").read_text(encoding="utf-8")
        self.assertIn('" -lolicon -shotacon -toddlercon"', pv)

    def test_relay_url(self):
        got = self.run_js("""console.log(JSON.stringify([pvRelayURL("https://r.example/?key=k", "https://a.example/x?y=1"),
          pvRelayURL("https://r.example/", "https://a.example/"), pvRelayURL("", "https://a.example/")]))""")
        self.assertEqual(got, ["https://r.example/?key=k&url=https%3A%2F%2Fa.example%2Fx%3Fy%3D1",
                               "https://r.example/?url=https%3A%2F%2Fa.example%2F", ""])

    def test_always_on_and_not_remembered_as_start_view(self):
        # b asked (Dec 14) for Private to always be there, with no switch.
        self.assertIn('return {on: true', HTML)
        self.assertIn('private: "today"})[localStorage.fpView]', HTML)
        self.assertIn('class="pv-on" hidden>Private', HTML)

    def test_no_private_sources_in_the_repo(self):
        # Sources live only in the reader's browser; the build never fetches or publishes them.
        cfg = (HERE / "config.json").read_text(encoding="utf-8").lower()
        self.assertNotIn("nsfw", cfg)
        for f in ("build.py", "frontpage.py", "ledger.py"):
            self.assertNotIn("fpPrivate", (HERE / f).read_text(encoding="utf-8"))
        # Sync carries the list only inside the link the reader copies; static.js never uploads it.
        js = (HERE / "static.js").read_text(encoding="utf-8")
        self.assertNotIn("api.github.com", js)
        self.assertNotRegex(js.lower(), r"\bgists?\b")  # ("register" is fine)

    def test_newest_first_without_skipping(self):
        # b, Dec 18: "sorted by upload date otherwise I'm just getting repeats of all the same stuff".
        pv = (HERE / "private.js").read_text(encoding="utf-8")
        self.assertIn("&sort=New&", pv)
        self.assertNotIn("trending", pv)
        self.assertNotIn("roundRobin", pv)
        line = lambda start: next(l for l in pv.splitlines() if l.startswith(start)) + "\n"
        code = ("let PV_NEXT = {}, PV_OLDEST = {}, PV_POOL = [], PV_ITEMS = null, PV_OPEN = -1; const window = {scrollY: 0};\n"
                "const pvKey = x => x.k;\n" + line("const pvNewest") + line("const pvEdge") + fn("pvRelease") + """
          const it = (k, ts) => ({k, ts});
          // A busy source (page 1 reaches back to t=90, more pages to come) and a slow one with no more pages.
          PV_POOL = [it("a1", 100), it("a2", 95), it("a3", 90), it("b1", 98), it("b2", 50)];
          PV_NEXT = {a: 2, b: null}; PV_OLDEST = {a: 90, b: 50};
          pvRelease(true); const first = PV_ITEMS.map(x => x.k);
          // Page 2 of the busy source arrives: all older than what's shown, so it's added at the end.
          PV_POOL.push(it("a4", 70), it("a5", 40)); PV_NEXT = {a: null, b: null}; PV_OLDEST.a = 40;
          const how = pvRelease(false);
          console.log(JSON.stringify([first, how, PV_ITEMS.map(x => x.k)]));""")
        out = subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True)
        first, how, after = json.loads(out.stdout)
        self.assertEqual(first, ["a1", "b1", "a2", "a3"])  # b2 waits: the busy source might have newer
        self.assertEqual(how, "end")
        self.assertEqual(after, ["a1", "b1", "a2", "a3", "a4", "b2", "a5"])


if __name__ == "__main__":
    unittest.main()
