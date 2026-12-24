import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import date, datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import kitchen  # noqa: E402

NOW = datetime(2026, 12, 24, 17, tzinfo=timezone.utc).timestamp()
QUIET = lambda *a: None  # noqa: E731


def state(prices):
    row = lambda k, v: f"<tr>\n <td>{k} Avg.</td>\n <td>${v:.4f}</td>\n <td>$9.0</td></tr>"  # noqa: E731
    return "Price as of 12/24/26" + "".join(f'<h3 data-cost="{p}" data-title>{c}</h3><div><table><tbody>' + row("Current", p) + row("Yesterday", 1) + row("Week Ago", p + .1) + row("Year Ago", 4) + "</tbody></table></div>" for c, p in prices.items())


class Readers(unittest.TestCase):
    def test_gas_keeps_our_own_record(self):
        waits = []
        pages = {"PA": state({"Erie": 9, "Pittsburgh": 3.4891}), "OH": state({"Cincinnati (OH only)": 2.8378}), "MD": state({}), "WV": state({"Morgantown": 3.3349})}
        old = {"h": {"Pittsburgh": [["2026-12-23", 3.5], ["2026-12-24", 9.0]]}}
        r = kitchen.gas(lambda u: pages[u[-2:]], old, NOW, waits.append)
        self.assertEqual(r["items"]["Pittsburgh"], {"p": 3.489, "w": 3.589, "y": 4.0})
        self.assertEqual(sorted(r["items"]), ["Cincinnati", "Morgantown", "Pittsburgh"])
        self.assertEqual(r["h"]["Pittsburgh"], [["2026-12-23", 3.5], ["2026-12-24", 3.489]])
        self.assertEqual(waits, [10, 10, 10])   # their robots.txt asks for ten seconds between pages
        self.assertEqual(old["h"]["Pittsburgh"][1][1], 9.0)

    def test_rent(self):
        months = [f"{y}-{m:02d}-28" for y in range(2020, 2027) for m in range(1, 13)][:-1]
        text = "RegionID,SizeRank,RegionName,RegionType,StateName," + ",".join(months) + '\n1,1,"Pittsburgh, PA",msa,PA,' + ",".join(str(1000 + i) for i in range(len(months))) + '\n2,2,"Athens, GA",msa,GA,' + ",".join("5" for _ in months)
        r = kitchen.rent(lambda u: text)
        self.assertEqual((r["items"], r["month"]), ({"Pittsburgh": {"p": 1082, "y": 1070, "f": 1022}}, "2026-11"))

    def test_bls(self):
        def post(u, b):
            self.assertLessEqual(len(b["seriesid"]), 25)
            return {"Results": {"series": [{"seriesID": "APU0000708111", "data": [{"year": "2026", "period": "M11", "value": "2.301"}, {"year": "2026", "period": "M10", "value": "-"}, {"year": "2025", "period": "M11", "value": "2.86"}]},
                                           {"seriesID": "CUUR0000SA0", "data": [{"year": "2026", "period": "M11", "value": "336.040"}, {"year": "2025", "period": "M13", "value": "1"}, {"year": "2025", "period": "M11", "value": "324.122"}]}]}}
        r = kitchen.bls(post, NOW)
        self.assertEqual(r["items"], [{"n": "Eggs", "per": "a dozen", "p": 2.3, "m": "2026-11", "y": 2.86}])
        self.assertEqual((r["cpi"], "jobless" in r), ([3.7, "2026-11"], False))

    def test_scams(self):
        rss = ("<item><title>Avoid job scams</title><link>https://a</link><description>By BCP Staff&lt;br&gt;&lt;p&gt;Real jobs don't cost money.&lt;/p&gt; &lt;a&gt;Read more &amp;gt;&lt;/a&gt;</description><pubDate>December 3, 2026 | 11:19AM</pubDate></item>"
               "<item><title>A settlement</title><link>https://b</link><description>Refunds are coming.</description><pubDate>December 4, 2026 | 9:00AM</pubDate></item>")
        p = lambda d, t: {"date": d + "T00:00:00", "link": "https://c", "title": {"rendered": t}, "excerpt": {"rendered": "<p>HARRISBURG &#8211; Be careful out there [&hellip;]</p>"}}  # noqa: E731
        ag = [p("2026-12-10", "AG Sunday Warns Pennsylvanians of a New Email Phishing Scam"), p("2026-12-11", "Attorney General Sunday Secures Commitments on Illegal Robocalls"), p("2025-12-01", "AG Sunday Warns Pennsylvanians of Old Scams")]
        r = kitchen.scams(lambda u: ag, lambda u: rss, NOW, QUIET)["items"]
        self.assertEqual([(i["t"], i["d"], i["x"]) for i in r], [("New Email Phishing Scam", "2026-12-10", "Be careful out there…"), ("Avoid job scams", "2026-12-03", "Real jobs don't cost money.")])

    def test_trout(self):
        row = lambda d: f'<div data-mapatt="Deer Creek|Allegheny|3|Bridge|Golf Course|{d}||||X||Parking lot|12:45:00|Pleasant Gap|Delayed Harvest|https://x|F">'  # noqa: E731
        r = kitchen.trout(lambda u: ["2026-10-01", "2027-05-01"], lambda u, b: row("2027-02-20") + row("2026-10-20") if b["County"] == "Allegheny" else "", NOW, QUIET)
        self.assertEqual([(i["d"], i["at"], i["meet"]) for i in r["items"]], [("2027-02-20", "12:45 PM", "Parking lot"), ("2026-10-20", "12:45 PM", "Parking lot")])

    def test_blurbs_end_cleanly(self):
        first = "Scammers pose as shops you know, and they want you to pay with a gift card before the sale ends."
        self.assertEqual(kitchen.short("Short one."), "Short one.")
        self.assertEqual(kitchen.short(first + " Then they vanish and " + "so does the money " * 20), first)
        long = kitchen.short("word " * 100)
        self.assertTrue(long.endswith("word…") and len(long) <= 301)
        self.assertEqual(kitchen.short(first + " They target the holida…"), first)
        self.assertEqual(kitchen.short("Be careful out there…"), "Be careful out there…")

    def test_last_good_copy_and_write(self):
        def dead(*a):
            raise OSError("down")
        old = {"gas": {"at": 1, "items": {"Pittsburgh": {"p": 3}}, "h": {"Pittsburgh": [[f"d{i}", i] for i in range(100)], "Columbus": [["d", 1]]}}}
        r = kitchen.fetch(old, dead, dead, dead, NOW, QUIET, QUIET)
        self.assertEqual(r, old)
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, "data"))
            kitchen.write(r, {"place": "Pittsburgh", "lat": 1, "lon": 2, "tz": "x"}, d)
            with open(os.path.join(d, "data", "kitchen.json"), encoding="utf-8") as f:
                h = json.load(f)["gas"]["h"]
        self.assertEqual((list(h), h["Pittsburgh"][-1], len(h["Pittsburgh"])), (["Pittsburgh"], ["d99", 99], 41))
        self.assertEqual(len(r["gas"]["h"]["Pittsburgh"]), 100)
        self.assertIn("gas in 1 cities", kitchen.say(r))


class Almanac(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT, "almanac.json"), encoding="utf-8") as f:
            self.a = json.load(f)

    def test_shape(self):
        self.assertEqual([g[0] for g in self.a["garden"]], [f"{m:02d}{h}" for m in range(1, 13) for h in "ab"])
        self.assertTrue(all(len(g) == 4 and all(g) for g in self.a["garden"]))
        for e in self.a["econ"]:
            days = [date.fromisoformat(f"{self.a['year']}-{d}") for d in e["d"]]
            self.assertEqual(days, sorted(days), e["n"])
            self.assertTrue(all(d.weekday() < 5 for d in days), e["n"])   # nothing comes out on a weekend
        for s in self.a["scams"]:
            re.compile(s[0])
        self.assertEqual(sorted(self.a["moves"]), ["back", "core", "legs", "move", "push"])


JS = """
global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null}; global.window = {};
require(process.argv[1]); const T = window.kitchen._t, A = require("assert"), a = require(process.argv[2]); T.set(a);
const n = (i, p, d, c = "Pittsburgh") => ({i, p, d, c});
A.equal(T.index([n("eggs", 2, "2026-01-01"), n("eggs", 3, "2026-03-01")]), null);
const x = T.index([n("eggs", 2, "2026-01-01"), n("eggs", 2.2, "2026-03-01"), n("milk", 4, "2026-01-05"), n("milk", 4.4, "2026-04-01"), n("draft", 5, "2026-01-02"), n("draft", 5.5, "2026-06-01"), n("gas", 3, "2026-05-01"), n("gas", 9, "2026-05-10"), n("wings", 1, "2026-01-01", "Columbus"), n("wings", 9, "2026-09-01", "Columbus")]);
A.deepEqual(x, {pct: 10, n: 3, since: "2026-01-01"});
A.equal(T.moved(3.3, 3, "last week"), "up 10% from last week"); A.equal(T.moved(3, 3.001, "last week"), "same as last week"); A.equal(T.moved(3, null, "x"), "");
A(/Real employers/.test(T.opener("Looking for seasonal work? Steer clear of job scams")[3])); A(/Open the app or site yourself/.test(T.opener("Phishing Scam Targeting MyChart Patient Portal Users")[3]));
A(/toll/.test(T.opener("Take a pass on scammy passport websites")[2])); A(/no phone|takes payment by phone/.test(T.opener("Scams Posing as Local County Sheriff Offices")[3])); A.equal(T.opener("Klarna settlement"), undefined);
A(/Bitcoin machine/.test(T.opener("Scams Involving Crypto/Bitcoin ATMs")[3]));
A.equal(T.half(new Date(2027, 4, 15))[0], "05a"); A.equal(T.half(new Date(2027, 4, 16))[0], "05b"); A.equal(T.half(new Date(2026, 11, 31))[0], "12b");
A.deepEqual(T.econ("2027-01-13").slice(0, 2).map(e => e.id + e.day), ["cpi2027-01-13", "retail2027-01-15"]); A.equal(T.econ("2028-01-01").length, 0);
const w = T.workout(20000); A.equal(w.length, 5); A.notDeepEqual(w, T.workout(20001)); A.equal(new Set(w.map(m => m[0])).size, 5);
"""


class Page(unittest.TestCase):
    def test_page_logic(self):
        r = subprocess.run(["node", "-e", JS, os.path.join(ROOT, "kitchen.js"), os.path.join(ROOT, "almanac.json")], capture_output=True, text=True, env=dict(os.environ, TZ="America/New_York"))
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
