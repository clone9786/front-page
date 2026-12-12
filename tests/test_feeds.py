"""Feed parsing survives the usual broken XML, and the offline worker stays same-site."""
import os
import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import frontpage as fp  # noqa: E402


class FeedTest(unittest.TestCase):
    def test_xml_repair(self):
        bad = (b'\xef\xbb\xbf \n<?xml version="1.0"?><rss><channel><item><title>Mind &amp; Body &mdash; Q&A\x0b</title>'
               b'<link>https://x.y/?a=1&b=2</link></item></channel></rss>')
        with self.assertRaises(ET.ParseError):
            ET.fromstring(bad)
        root = ET.fromstring(fp.xml_repair(bad))
        self.assertEqual(root.find(".//title").text, "Mind & Body — Q&A")
        self.assertEqual(root.find(".//link").text, "https://x.y/?a=1&b=2")

    def test_offline_worker(self):
        sw = (HERE / "sw.js").read_text(encoding="utf-8")
        self.assertIn("url.origin !== self.location.origin", sw, "never cache other sites")
        self.assertIn('copy(os.path.join(fp.HERE, "sw.js")', (HERE / "build.py").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()


class PageScriptTest(unittest.TestCase):
    def test_inline_script_parses(self):
        """A syntax error in frontpage.html's script blanks the whole app; catch it here."""
        import re
        import shutil
        import subprocess
        import tempfile
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        for i, js in enumerate(re.findall(r"<script>(.*?)</script>", html, re.S)):
            with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, "--check", f.name], capture_output=True, text=True)
            os.unlink(f.name)
            self.assertEqual(r.returncode, 0, f"script {i}: {r.stderr[:400]}")
        r = subprocess.run([node, "--check", str(HERE / "private.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:400])

    def test_private_code_is_separate(self):
        """The paused Private section loads on demand, so the main page stays within budget."""
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertNotIn("function pvLoad(", html)
        self.assertIn('"private.js', html)
        self.assertIn('copy(os.path.join(fp.HERE, "private.js")', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/private.js"', (HERE / "frontpage.py").read_text(encoding="utf-8"))
