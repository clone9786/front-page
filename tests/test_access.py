"""Easy to read, easy to use: text contrast in both themes, and controls a keyboard or screen reader can use."""
import os
import re
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return f.read()


HTML, MOODS = read("frontpage.html"), read("moods.css")
DARK = "@media (prefers-color-scheme: dark)"


def lum(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]


def contrast(a, b):
    a, b = sorted((lum(a), lum(b)), reverse=True)
    return (a + .05) / (b + .05)


def tokens(css):
    return dict(re.findall(r"--([\w-]+):(#[0-9a-f]{6})\b", css))


class Contrast(unittest.TestCase):
    def setUp(self):
        light, dark = HTML.split(DARK, 1)
        self.themes = {"light": tokens(light), "dark": tokens(dark.split("} }", 1)[0])}

    def test_text_reads_on_every_background(self):
        for theme, t in self.themes.items():
            for fg in ("text", "dim", "faint", "accent", "link", "warn", "err"):
                for bg in ("bg", "panel") + (("sunk",) if fg in ("text", "dim", "faint") else ()):
                    self.assertGreaterEqual(contrast(t[fg], t[bg]), 4.5, f"{theme}: --{fg} on --{bg}")

    def test_every_section_color_reads(self):
        light, dark = MOODS.split(DARK)[:2]
        for theme, css in (("light", light), ("dark", dark)):
            for mood, accent in re.findall(r"data-mood=([\w-]+)\] \{ --accent:(#\w{6})", css):
                for bg in ("bg", "panel"):
                    self.assertGreaterEqual(contrast(accent, self.themes[theme][bg]), 4.5, f"{theme}: {mood} on --{bg}")


class Controls(unittest.TestCase):
    def test_headlines_are_links(self):
        heads = re.findall(r'class="hl"[^\n]*?>(\$\{\w+)', HTML)
        self.assertGreaterEqual(len(heads), 7)
        self.assertEqual(set(heads) - {"${hla"}, set(), "a headline must be a link, or the keyboard can't reach the story")

    def test_only_real_controls_switch_boards(self):
        self.assertEqual(re.findall(r"<(?:span|div)[^>]*data-(?:b|view)=", HTML), [])

    def test_icon_buttons_have_names(self):
        for icon in ("&#9650;", "&#9660;", "&#8635;"):
            for tag in re.findall(r"<button([^\n]*?)>" + icon, HTML):
                self.assertIn("aria-label=", tag.rsplit("<button", 1)[-1], icon)

    def test_messages_are_announced(self):
        self.assertIn('id="toast" role="status"', HTML)
        self.assertIn('id="say" class="vh" role="status"', HTML)


if __name__ == "__main__":
    unittest.main()
