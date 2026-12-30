"""Private's other decks and finders: Curveball, This or that, suggestions, story search."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
read = lambda f: (HERE / f).read_text(encoding="utf-8")
NEW = ("curve.js", "versus.js", "finder.js")
STUB = """
const store = {}; global.localStorage = new Proxy(store, {});
global.window = global; global.document = {createElement: () => ({}), head: {appendChild() {}}, addEventListener() {}};
global.matchMedia = () => ({matches: false}); global.pvKey = x => x.src; global.pvHidden = () => false; global.pvOK = () => true;
global.pvName = l => l; global.pvFavKey = x => x.src || x.link; global.PV_BAR = /^x$/;
global.PV = {sources: [], fav: []}; global.PV_POOL = []; global.PV_STATUS = {};
"""


def node(code):
    r = subprocess.run(["node", "-e", code], capture_output=True, text=True)
    if r.returncode:
        raise AssertionError(r.stderr)
    return json.loads(r.stdout)


@unittest.skipUnless(shutil.which("node"), "needs node")
class DecksTest(unittest.TestCase):
    def test_parse_and_served(self):
        for f in NEW:
            r = subprocess.run(["node", "--check", str(HERE / f)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn(f'"/{f}"', read("frontpage.py"))
            self.assertIn(f'loadJS("{f}"', read("private.js"))
            self.assertNotIn("vibrate", read(f))

    def test_each_deck_keeps_its_own_taste(self):
        # b, Dec 23: "swipe's taste should be different from this or that".
        self.assertIn('SK = "fpVersus"', read("versus.js"))
        self.assertNotIn("fpSwipe", read("versus.js"))
        self.assertNotRegex(read("curve.js"), r"localStorage\.\w+\s*=[^=]")  # reads Swipe's taste, never writes

    def test_minors_are_barred(self):
        pv = read("private.js")
        lines = "\n".join(re.search(rf"^const {n} = .*$", pv, re.M).group(0) for n in ("PV_BAR", "pvBarred", "pvOK"))
        got = node(lines + """
          console.log(JSON.stringify([pvOK({tags: ["red"]}), pvOK({tags: ["shota"]}), pvOK({title: "an underage thing"}), pvOK({bar: pvBarred("a young b")})]))""")
        self.assertEqual(got, [True, False, False, False])

    def test_versus_learns_only_the_difference(self):
        got = node(STUB + read("swipe.js") + read("versus.js") + """
          const a = {from: "S", tags: ["red", "both"], src: "a"}, b = {from: "S", tags: ["blue", "both"], src: "b"};
          const g0 = VS.rate(a) - VS.rate(b); VS.learn(a, b); const once = {...VS._V.th}; for (let i = 0; i < 40; i++) VS.learn(a, b);
          console.log(JSON.stringify([g0, once, VS.rate(a) > VS.rate(b), Math.max(...Object.values(VS._V.th).map(Math.abs))]))""")
        self.assertEqual(got[0], 0)
        self.assertEqual(set(got[1]), {"tag:red", "tag:blue"})  # the shared source and tag say nothing
        self.assertTrue(got[1]["tag:red"] > 0 > got[1]["tag:blue"])
        self.assertTrue(got[2])
        self.assertLessEqual(got[3], 2.5)

    def test_versus_field_is_varied(self):
        got = node(STUB + read("swipe.js") + read("versus.js") + """
          VS._add([...Array(60)].map((_, i) => ({from: i < 50 ? "big" : "s" + i, src: "u" + i, kind: "image", tags: []})));
          const f = VS.field(8); console.log(JSON.stringify([f.length, new Set(f).size, f.filter(x => x.from === "big").length]))""")
        self.assertEqual(got[:2], [8, 8])
        self.assertLessEqual(got[2], 2)

    def test_curveball_knows_home_from_away(self):
        got = node(STUB + read("swipe.js") + read("curve.js") + """
          CV._HOME.n = 100; CV._HOME.c = {mine: 80, common: 50}; CV._WIDE.n = 100; CV._WIDE.c = {mine: 5, common: 50, other: 40};
          const posts = [...Array(30)].map((_, i) => ({from: "s" + i % 3, src: "p" + i, ts: Date.now() / 1000, tags: [i < 15 ? "mine" : "other"]}));
          const share = r => { let n = 0; for (let i = 0; i < 200; i++) n += CV.pick(posts, () => 1, r, "").tags[0] === "other"; return n / 200; };
          console.log(JSON.stringify([CV.far(posts[0]), CV.far(posts[20]), CV.why(posts[20]), CV.why(posts[0]), share(0.15), share(0.9)]))""")
        self.assertLess(got[0], 0.2)
        self.assertGreater(got[1], 0.8)
        self.assertEqual(got[2:4], [["other"], []])
        self.assertLess(got[4], 0.2)
        self.assertGreater(got[5], 0.8)

    def test_curveball_always_includes(self):
        # b, Dec 29: "it should at least always show me one". Words here are neutral stand-ins.
        got = node(STUB + "global.pvSave = () => {}; global.pvDetect = l => ({kind: 'dbooru', origin: l, host: l}); global.pvTags = 0;" + read("swipe.js") + read("curve.js") + """
          PV.sources = ["https://a.example"];
          const added = [CV.setMust("Night Sky / night_sky", true), CV.setMust("fern", true), CV.setMust("x", true), CV.setMust("tall x", true)];
          const mk = (t, i) => ({from: "s", src: t + i, tags: [t]}), pool = [...Array(60)].map((_, i) => mk("sea", i)).concat([...Array(9)].map((_, i) => mk("night sky", i)), [...Array(9)].map((_, i) => mk("fern", i)));
          CV.visit(5); const run = [];
          for (let i = 0; i < 30; i++) { const c = CV.due(pool, () => 0.15, 5); if (c) pool.splice(pool.indexOf(c), 1); run.push(c ? c.tags[0] : ""); }
          const at = run.map((t, i) => t && i).filter(i => i !== ""), kinds = run.filter(Boolean);
          console.log(JSON.stringify([added, CV.must().length, at, kinds.every((k, i) => !i || k !== kinds[i - 1]), CV.due([mk("sea", 1)], () => 1, 1), CV.mustOf(mk("sea", 1)), CV.hungry(pool).length, CV.hungry([]).length]))""")
        self.assertEqual(got[0], [True, True, False, False])
        self.assertEqual(got[1], 2)
        self.assertEqual(got[2], [1, 6, 11, 16, 21, 26])
        self.assertTrue(got[3])  # the entries take turns
        self.assertEqual(got[4:], [None, "", 0, 2])
        self.assertIn("must: PV.must", read("private.js"))  # travels with the list

    def test_kinds(self):
        got = node(STUB + read("swipe.js") + """
          console.log(JSON.stringify([{kind: "image"}, {kind: "gif"}, {kind: "video", snd: false}, {kind: "video", snd: true}, {kind: "video", tags: ["no sound"]}, {kind: "video"}].map(SW.kindOf)))""")
        self.assertEqual(got, ["pic", "gif", "gif", "clip", "gif", "clip"])

    def test_story_words(self):
        got = node(STUB + read("finder.js") + """
          const j = (s, q) => { const r = FD.judge({title: "", snippet: "", ...s}, FD.terms(q)); return r && r.deep; };
          console.log(JSON.stringify([
            j({title: "The Gardener"}, "gardening"),
            j({title: "Growth", snippet: "a garden"}, "growth, gardens"),
            j({title: "Growth"}, "growth, gardens"),
            j({title: "Growth", bag: FD.bagOf("garden gardens the gardener")}, "growth, gardening"),
            j({title: "Growth", bag: FD.bagOf("one garden")}, "growth, garden"),
            j({title: "Roses"}, "tulips / roses"),
            FD.terms("zombiefication")]))""")
        self.assertEqual(got[:6], [False, False, None, True, None, False])
        self.assertEqual(got[6], [[["zombie"]]])

    def test_tag_search_leaves_minors_out(self):
        got = node(STUB + read("finder.js") + """
          const t = (id, name, kids) => ({id, name, tagable: "1", children: kids && {tag: kids}});
          const p = FD.plant({children: {tag: [t("1", "People", [t("2", "Adults"), t("3", "Adult / Teen"), t("4", "Infantile", [t("5", "Anything under it")])]), t("6", "Places")]}});
          const x = (id, m = "100") => ["T " + id, id, "", m];
          const r = FD.combine([[x("a"), x("b"), x("c")], [x("b"), x("c")]], [x("d"), x("e", "50")], [[x("C")], []]);
          console.log(JSON.stringify([p.groups.map(g => g.tags.map(t => t.id)), p.bar, r.map(s => s.id)]))""")
        self.assertEqual(got, [[["1", "2"], ["6"]], ["3", "4", "5"], ["b", "d"]])

    def test_suggestions(self):
        got = node(STUB + "\n".join(re.search(rf"\nfunction {n}\(.*?\n}}\n", read("private.js"), re.S).group(0) for n in ("pvParse", "pvDetect")) + read("finder.js") + """
          PV.sources = ["https://pics.example/posts?tags=have_it"];
          PV.fav = [1, 2, 3, 4].map(i => ({link: "https://pics.example/posts/" + i, tags: ["have it", "new one", "everywhere"], by: "pat"}));
          PV_POOL.push(...[...Array(50)].map(() => ({tags: ["everywhere"]})));
          const r = FD.ideas(); console.log(JSON.stringify([r.by.map(e => e.line), r.tag.map(e => e.line)]))""")
        self.assertEqual(got, [["https://pics.example/posts?tags=pat"], ["https://pics.example/posts?tags=new_one"]])


if __name__ == "__main__":
    unittest.main()
