"""The Private section: off by default, nothing built or published, addresses parsed safely."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
HTML = (HERE / "frontpage.html").read_text(encoding="utf-8")


def fn(name):
    m = re.search(r"\nfunction " + name + r"\(.*?\n}\n", HTML, re.S)
    return m.group(0)


@unittest.skipUnless(shutil.which("node"), "needs node")
class PrivateTest(unittest.TestCase):
    def run_js(self, body):
        code = fn("pvParse") + fn("pvMedia") + body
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

    def test_off_by_default_and_not_remembered_as_start_view(self):
        self.assertIn('return {on: !!v.on', HTML)
        self.assertIn('private: "today"})[localStorage.fpView]', HTML)
        self.assertIn('class="pv-on" hidden>Private', HTML)

    def test_no_private_sources_in_the_repo(self):
        # Sources live only in the reader's browser; the build never fetches or publishes them.
        cfg = (HERE / "config.json").read_text(encoding="utf-8").lower()
        self.assertNotIn("nsfw", cfg)
        for f in ("build.py", "frontpage.py", "ledger.py", "static.js"):
            self.assertNotIn("fpPrivate", (HERE / f).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
