import json
import os
import subprocess
import sys
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import film  # noqa: E402

DAY = """<div class="date-nav"></div><div id="now-playing" role="region"> <div class="show" style="--x:url(a.jpg);"> <a href="https://rowhousecinemas.com/lawrenceville/movies/network/"> <h2>Network</h2> <span></span> </a>
<div class="show__series"> <a href="https://rowhousecinemas.com/lawrenceville/film-series/in-memoriam/" data-slug="x" style="y"> In Memoriam </a> </div> </div>
<ol class="showtimes"> <li data-date=""> <a href="/purchase/1/" rel="nofollow" title="" data-showtime_id="1" class="showtime"> 5:10 pm </a> </li><li><a class="showtime"> 9:00 pm </a></li> </ol>
<div class="show"> <a href="https://rowhousecinemas.com/lawrenceville/movies/dune-part-three/"><h2>Dune: Part Three</h2></a><a href="https://rowhousecinemas.com/lawrenceville/film-series/new/">New Releases</a></div><ol class="showtimes"><li><a class="showtime"> 12:00 pm </a></li></ol></div><div class="more"><a href="https://rowhousecinemas.com/lawrenceville/film-series/later/">A Later Series with a long blurb</a></div>"""

GLOBES = """{{Infobox film awards
| date = January 10, 2027
}}
{| class="wikitable"
| valign="top" | {{Award category|#F9EFAA|[[Golden Globe Award for Best Motion Picture – Drama|Best Motion Picture – Drama]]}}
* ''[[Fjord (film)|Fjord]]''<ref>x</ref>
* ''[[The Odyssey (2026 film)|The Odyssey]]''
| valign="top" | {{Award category|#F9EFAA|[[Golden Globe Award for Best Animated Feature Film|Best Motion Picture – Animated]]}}
* ''[[Coyote vs. Acme]]''
|-
| {{Award category|#F9EFAA|[[Golden Globe Award for Best Screenplay|Best Screenplay]]}}
* [[Martin McDonagh]] – ''[[Wild Horse Nine]]''
| {{Award category|#F9EFAA|[[Golden Globe Award for Best Television Series – Drama|Best Television Series – Drama]]}}
* ''[[Andor (TV series)|Andor]]''
|}"""
SPIRITS = """{| class="wikitable"
! style="width:50%"| [[Independent Spirit Award for Best Film|Best Feature]]
! style="width:50%"| [[Independent Spirit Award for Best Director|Best Director]]
|-
| valign="top"|
* '''''[[The Invite]]'' – [[Ben Browning (producer)|Ben Browning]]'''
** ''[[Club Kid (film)|Club Kid]]'' – Michael Bloom
| valign="top"|
* [[Beth de Araújo]] – ''[[Josephine (2026 film)|Josephine]]''
|}"""
LAFCA = """| award1_winner = ''[[Possible Love]]''
==Winners==
* '''Best Film:'''
** '''''[[Possible Love]]'''''
*** Runner-up: ''[[You Can See Everything]]''
* '''[[X|Best Screenplay]]:'''
** ''[[Possible Love]]'' – [[Lee Chang-dong]]
* '''Best Lead Performance:'''
** '''[[Andrew Scott (actor)|Andrew Scott]] – ''[[Elsinore (film)|Elsinore]]'''''
"""
NBR = """== Top 10 Films ==
Films listed alphabetically:

[[Project Hail Mary (film)|'''''Project Hail Mary''''']]

* [[Club Kid (film)|''Club Kid'']]
* ''[[Wild Horse Nine]]''

== Winners ==
'''Best Film:'''

* [[Project Hail Mary (film)|'''''Project Hail Mary''''']]

'''Best Actor:'''

* [[John Malkovich]] – ''[[Wild Horse Nine]]''
"""
FEED = """<rss><channel><item><title>&#8216;Clarissa&#8217;: Read The Screenplay That Found A Home In Nigeria</title><link>https://deadline.com/2026/12/clarissa-1/</link><pubDate>Wed, 23 Dec 2026 18:45:00 +0000</pubDate></item>
<item><title>Some other news</title><link>https://deadline.com/2026/12/x/</link><pubDate>Wed, 23 Dec 2026 18:45:00 +0000</pubDate></item></channel></rss>"""
NOW = 1798120800  # Dec 24, 2026, 9 AM in Pittsburgh


class Film(unittest.TestCase):
    def test_row_house(self):
        seen = []
        got = film.screens(lambda u: seen.append(u) or DAY, NOW, pause=0)["items"]
        self.assertEqual(len(seen), 16)
        self.assertTrue(all(u.startswith("https://rowhousecinemas.com/") for u in seen))
        n = next(f for f in got if f["t"] == "Network")
        self.assertEqual((n["s"], n["h"], n["d"][0]), (["In Memoriam"], "Lawrenceville", ["2026-12-24", ["5:10 pm", "9:00 pm"]]))
        self.assertTrue(next(f for f in got if f["t"].startswith("Dune"))["new"])

    def test_money_figures(self):
        self.assertEqual(film.dollars("$400–500&nbsp;million"), (400000000, 500000000))
        self.assertEqual(film.dollars("$1.171&nbsp;billion"), (1171000000, 1171000000))
        self.assertEqual(film.dollars("$365,317,242"), (365317242, 365317242))
        self.assertIsNone(film.dollars("TBA"))
        self.assertEqual(film.us_date("{{Film date|2026|12|14|[[Intuit Dome]]|2026|12|18|United States}}"), "2026-12-18")
        self.assertEqual(film.us_date("{{Film date|2026|12|18}}"), "2026-12-18")

    def test_money(self):
        lst = ("This is a list of American films that are scheduled for release in [[2026 in film|2026]].\n== July–September ==\n| ''[[Old One]]'' || x\n== October–December ==\n|-\n| rowspan=\"3\" | '''18'''\n| ''[[Avengers: Doomsday]]'' || [[Marvel]] || a\n"
               "|-\n| ''[[Zero (film)|Zero]]'' || b\n|-\n| ''[[Next Week]]'' || b\n")
        box = lambda day, g, b: "{{Infobox film\n| released = {{Film date|" + day + "}}\n| budget = " + b + "\n| gross = " + g + "<ref>{{cite|date=December 24, 2026}}</ref>\n}}\nText"
        pg = {"List of American films of 2026": lst, "Avengers: Doomsday": box("2026|12|18", "$1.2 billion", "$400–500 million"), "Zero (film)": box("2026|12|11", "$25 million", "$17.5 million"), "Next Week": box("2027|1|2", "", "")}

        def get(u):
            import urllib.parse
            q = dict(urllib.parse.parse_qsl(u.split("?", 1)[1]))
            if q["action"] == "parse":
                return {"parse": {"text": "<table><tr><th>50</th><td>December 13, 2026</td><td><i>Zero</i></td><td>$14,436,128<sup>[5]</sup></td></tr><tr><th>51</th><td>December 20, 2026</td><td>$9,000,000</td></tr></table>"}}
            return {"query": {"pages": [{"title": t, "revisions": [{"slots": {"main": {"content": pg[t]}}}]} for t in q["titles"].split("|") if t in pg]}}
        m = film.money(get, NOW, {"hist": {"Zero": {"2026-12-17": 10000000}}})
        self.assertEqual([f["t"] for f in m["items"]], ["Avengers: Doomsday", "Zero"])
        self.assertEqual((m["items"][0]["b"], m["items"][1]["wk"]), ([400000000, 500000000], 15000000))
        self.assertEqual([f["t"] for f in m["soon"]], ["Next Week"])
        self.assertEqual(m["first"][-1], ["2026-12-20", "Zero", 9000000])

    def test_awards(self):
        g = film.read_award(GLOBES, False)
        self.assertEqual({v[0]: v[2] for v in g.values()}, {"Fjord": {"p": 1}, "The Odyssey": {"p": 1}, "Wild Horse Nine": {"s": 1}})
        s = film.read_award(SPIRITS, False)
        self.assertEqual({v[0]: v[2] for v in s.values()}, {"The Invite": {"p": 2}, "Club Kid": {"p": 1}, "Josephine": {"d": 1}})
        c = film.read_award(LAFCA, True)
        self.assertEqual({v[0]: v[2] for v in c.values()}, {"Possible Love": {"p": 2, "s": 2}})
        n = film.read_award(NBR, True)
        self.assertEqual({v[0]: v[2] for v in n.values()}, {"Project Hail Mary": {"p": 2}, "Club Kid": {"p": 1}, "Wild Horse Nine": {"p": 1}})
        self.assertEqual([film.ordinal(x) for x in (42, 92, 93, 99, 111)], ["42nd", "92nd", "93rd", "99th", "111th"])

    def test_scripts(self):
        s = film.scripts(lambda u: FEED, NOW)["items"]
        self.assertEqual(len(s), 1)
        self.assertEqual((s[0]["t"], s[0]["h"]), ("Clarissa", "That Found A Home In Nigeria"))

    def test_a_failure_keeps_the_last_copy(self):
        def boom(u):
            raise OSError("down")
        old = {"scripts": {"items": [1], "at": 1}}
        self.assertEqual(film.fetch(old, boom, boom, NOW, log=lambda *a: None), old)

    def test_list(self):
        with open(os.path.join(ROOT, "flix.json"), encoding="utf-8") as f:
            x = json.load(f)
        with open(os.path.join(ROOT, "film.js"), encoding="utf-8") as f:
            js = f.read()
        for k, n in (("m", 188), ("t", 105)):
            self.assertEqual(len(x[k]), n)
            self.assertIn(str(n), js)
            self.assertEqual(len({(r[0], r[1]) for r in x[k]}), n)
            for r in x[k]:
                self.assertTrue(2 <= len(r[3].split()) <= 6, r)
                for t in r[3].split():
                    self.assertRegex(js, r"\b" + t + r": \"", f"{t} has no name in film.js")

    def test_page(self):
        code = """
        global.window = {}; global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null}; global.localStorage = {}; global.matchMedia = () => ({matches: false});
        require(process.argv[1]); const F = window.film._t, A = require("assert"), X = require(process.argv[2]);
        const now = new Date(2026, 11, 24, 18, 0);
        const day = F.onDay([{t: "Late", d: [["2026-12-24", ["7:00 pm"]]]}, {t: "Gone", d: [["2026-12-24", ["12:15 pm"]]]}], "2026-12-24", now);
        A.deepEqual(day.map(x => x.f.t), ["Late"]);
        A.equal(F.cash(1171000000), "$1.17 billion"); A.equal(F.cash(17500000), "$17.5 million");
        A.match(F.verdict({g: 300, b: [100, 100], day: "2026-11-01"}, "2026-12-24"), /profit from/); A.match(F.verdict({g: 50, b: [100, 100], day: "2026-12-20"}, "2026-12-24"), /Too early to call/);
        const r = F.race([{t: "B", a: {X: {p: 1}}}, {t: "A", a: {X: {p: 2}, Y: {s: 1}}}, {t: "C", a: {Y: {s: 2}}}], [{n: "X"}, {n: "Y"}], "p"); A.deepEqual(r.rows.map(f => f.t), ["A", "B"]); A.equal(r.cols.length, 1);
        // someone who always takes the science fiction ends up with science fiction, never something marked seen (50 people, fixed dice)
        const all = X.m.map(F.item), sf = x => x.tags.includes("scifi"); let V, good = 0;
        for (let who = 1; who <= 50; who++) {
          let s = who; Math.random = () => { s = s + 0x6D2B79F5 | 0; let r = Math.imul(s ^ s >>> 15, 1 | s); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; };
          V = {th: {}, n: 0, seen: {}};
          for (let i = 0; i < 60; i++) { const p = F.deal(all, V); const w = sf(p[0]) ? 0 : sf(p[1]) ? 1 : 0; if (p.some(sf)) F.learn(V, p[w], p[1 - w]); V.seen[p[0].id] = V.seen[p[1].id] = 1; }
          const top = F.picks(all, V, 6); good += top.filter(sf).length >= 3; A.ok(top.every(x => V.seen[x.id] !== 1));
          const d = F.double(all, V); A.ok(d && V.seen[d.a.id] === 1 && V.seen[d.b.id] !== 1 && d.both.length === 2);
        }
        A.ok(good >= 43, good + " of 50 got science fiction");
        V.seen[all[0].id] = 0; for (let i = 0; i < 200; i++) A.ok(!(F.deal(all, V) || []).some(x => x.id === all[0].id));
        """
        r = subprocess.run(["node", "-e", code, os.path.join(ROOT, "film.js"), os.path.join(ROOT, "flix.json")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
