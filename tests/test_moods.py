"""Section moods (moods.css): every section has a light and a dark accent, and the build ships the file."""
import re
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent


class MoodsTest(unittest.TestCase):
    def test_every_section_has_light_and_dark(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        groups = re.findall(r'\["([^"]+)", \[', html[html.index("const GROUPS"):html.index("const GROUP_OF")])
        css = (HERE / "moods.css").read_text(encoding="utf-8")
        light, dark = css.split("@media (prefers-color-scheme: dark)", 1)
        for g in groups:
            slug = re.sub(r"[^a-z]+", "-", g.lower())
            self.assertIn(f"[data-mood={slug}]", light, g)
            self.assertIn(f"[data-mood={slug}]", dark.split("}\n.group-h")[0], g)
        self.assertIn("html[data-mood=private]", css)

    def test_moods_ship_and_load_after_the_base_styles(self):
        html = (HERE / "frontpage.html").read_text(encoding="utf-8")
        self.assertLess(html.index("</style>"), html.index('href="moods.css"'))
        self.assertIn('"moods.css"), OUT)', (HERE / "build.py").read_text(encoding="utf-8"))
        self.assertIn('"/moods.css"', (HERE / "frontpage.py").read_text(encoding="utf-8"))

    def test_private_mood_names_no_source(self):
        css = (HERE / "moods.css").read_text(encoding="utf-8").lower()
        self.assertNotRegex(css, r"https?://|\.com|\.net|booru|4chan")


if __name__ == "__main__":
    unittest.main()
