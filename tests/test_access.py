"""Easy to read, easy to use: text contrast in both themes, and controls a keyboard or screen reader can use."""
import os
import re
import subprocess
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


class Rooms(unittest.TestCase):
    """The tabs added Dec 24: rooms.js looks after the keyboard, and right or wrong is never only a color."""

    def test_every_room_gets_the_shared_help(self):
        self.assertIn('loadJS("rooms.js", "")', HTML)
        self.assertIn('"/rooms.js"', read("frontpage.py"))   # the PC version serves it too

    def test_links_in_a_sentence_are_underlined(self):
        rule = re.search(r":is\(([^)]*)\) :is\(p, small, summary\) a, \.gr [^{]*\{ text-decoration:underline", MOODS)
        self.assertIsNotNone(rule)
        for f in ("read", "town", "film", "sports", "mission", "kitchen", "sideb", "lingo"):
            box = re.search(r'class="(rd|tw|fm|sd|mc|kt|sb|lg)["\s]', read(f + ".js")).group(1)
            self.assertIn("." + box, rule.group(1), f)

    def test_right_and_wrong_have_a_mark(self):
        for f, ok, no in (("play.js", ".opt.yes::after", ".opt.no::after"), ("lingo.js", ".lg-opt:is(.ok, .no)::after", ".lg-opt.no::after")):
            for sel, mark in ((ok, "2713"), (no, "2717")):
                self.assertRegex(read(f), re.escape(sel) + r" \{[^}]*content:\"\\\\" + mark)

    def test_j_and_k_walk_the_list_you_started_from(self):
        fn = re.search(r"\nfunction stepTo\(d\) \{.*?\n\}\n", HTML, re.S).group(0)
        js = "let CURRENT = [], WALK = [], selected = null; const at = l => CURRENT = l.map(key => ({key}));" + fn + """
const A = require("assert").strict;
at(["a", "b", "c"]); A.equal(stepTo(1), "a");
selected = "a"; WALK = ["a", "b", "c"]; at(["b", "c", "d"]);          // a was read, so Today dropped it
A.equal(stepTo(-1), ""); A.equal(stepTo(1), "b");
selected = "b"; at(["c", "d", "a"]); A.equal(stepTo(-1), "a"); A.equal(stepTo(1), "c");
selected = "c"; A.equal(stepTo(1), "d"); selected = "d"; A.equal(stepTo(1), "");
"""
        r = subprocess.run(["node", "-e", js], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
