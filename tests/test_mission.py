import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import mission  # noqa: E402
import sports  # noqa: E402

NOW = datetime(2026, 12, 24, 17, tzinfo=timezone.utc).timestamp()
QUIET = lambda *a: None  # noqa: E731


def launch(name, net, prec="Minute", desc="", **k):
    return dict({"name": name, "net": net, "net_precision": {"name": prec}, "status": {"name": "Go for Launch"}, "launch_service_provider": {"name": "SpaceX"},
                 "pad": {"location": {"name": "Vandenberg SFB, CA, USA"}}, "mission": {"description": desc}}, **k)


def breach(title, **k):
    return dict({"Name": title.replace(" ", ""), "Title": title, "Domain": "x.com", "BreachDate": "2026-12-10", "AddedDate": "2026-12-12T00:00:00Z", "PwnCount": 1000, "DataClasses": ["Email addresses"], "IsVerified": True}, **k)


class Readers(unittest.TestCase):
    def test_launches(self):
        r = mission.launches(lambda u: {"results": [
            launch("Long March 2C | Done", "2026-12-24T10:00:00Z"),
            launch("Falcon 9 Block 5 | Starlink 15-21", "2026-12-26T19:18:00Z", desc="Note: guesses here.\r\n\r\nA batch of 27 satellites for the internet. More words.", vid_urls=[{"url": "https://youtu.be/x"}]),
            launch("Long March 4B | Unknown Payload", "2026-12-26T11:40:00Z", "Day", "Details TBD.", info_urls=[{"url": "javascript:x"}])]}, NOW)["items"]
        self.assertEqual([x["c"] for x in r], ["Starlink 15-21", "Unknown Payload"])
        self.assertEqual((r[0]["r"], r[0]["x"], r[0]["v"], r[0]["sure"]), ("Falcon 9", "A batch of 27 satellites for the internet.", "https://youtu.be/x", True))
        self.assertEqual((r[1]["x"], r[1]["hour"], "u" in r[1]), ("", False, False))

    def test_probes(self):
        seen = []
        text = "$$SOE\n2461398.500000000 = A.D. 2026-Dec-24 00:00:00.0000 TDB\n X = 1\n LT= 8.6E+04 RG= 2.595731000146129E+10 RR= 1.042880014048181E+01\n2461399.5 = A.D. 2026-Dec-25\n LT= 1 RG= 9 RR= 9"
        r = mission.probes(lambda u: seen.append(u) or {"result": text}, NOW, QUIET)
        self.assertEqual((r["items"][0]["n"], r["items"][0]["km"], r["items"][0]["v"]), ("Voyager 1", 25957310001, 10.429))
        self.assertEqual(r["t"], int(datetime(2026, 12, 24, tzinfo=timezone.utc).timestamp()))
        self.assertIn("COMMAND=%27-31%27", seen[0])
        self.assertIsNone(mission.probes(lambda u: {"result": "error"}, NOW, QUIET))

    def test_scoreboard(self):
        row = lambda n, o, rank, lo, hi, lic="Proprietary": {"row": {"category": "overall", "model_name": n, "organization": o, "rank": rank, "rating_lower": lo, "rating_upper": hi, "license": lic, "leaderboard_publish_date": "2026-12-23"}}  # noqa: E731
        rows = [row("A (Max)", "openai", 1, 100, 110), row("B", "openai", 2, 90, 99), row("C (High)", "google", 3, 90, 101), row("D", "newlab", 4, 1, 2, "MIT")]
        r = mission.scoreboard(lambda u: {"rows": rows}, NOW, QUIET, QUIET)["items"][0]
        self.assertEqual((r["top"], r["next"], r["close"], r["open"]), (["A", "OpenAI"], ["C", "Google"], 1, ["D", "Newlab", 4]))

    def test_breaches(self):
        r = mission.breaches(lambda u: [
            breach("Shop", DataClasses=["Email addresses", "Passwords", "Physical addresses"], PwnCount=9), breach("Big Shop (2026)", PwnCount=99), breach("Clinic", IsSensitive=True, DataClasses=["Personal health data"]),
            breach("Private Site", IsSensitive=True), breach("BreachForums"), breach("Old", BreachDate="2013-01-01"), breach("Malware", IsMalware=True), breach("Unproven", IsVerified=False), breach("Long ago", AddedDate="2026-01-01T00:00:00Z")], NOW)["items"]
        self.assertEqual([b["n"] for b in r], ["Clinic", "Big Shop", "Shop"])
        self.assertIn("Change that password", r[2]["do"][0])
        self.assertEqual(r[1]["do"], ["Expect more junk and phishing email at that address."])
        self.assertFalse(any("card" in x for x in mission.advice(["Partial credit card data"])))

    def test_fixes(self):
        v = lambda ven, prod, day="2026-12-16", cve="CVE-2026-1": {"vendorProject": ven, "product": prod, "dateAdded": day, "cveID": cve}  # noqa: E731
        kev = {"vulnerabilities": [v("Apple", "iOS and iPadOS", "2026-12-22"), v("Apple", "Multiple Products"), v("Google", "Chromium"), v("Microsoft", "Exchange Server"), v("Microsoft", "Windows", cve="CVE-2015-1"), v("Microsoft", "Windows", "2026-10-01")]}
        r = {d["id"]: d for d in mission.fixes(lambda u: kev if "kev" in u else [{"latest": "27.3.1", "latestReleaseDate": "2026-12-21"}], NOW, QUIET)["items"]}
        self.assertEqual((r["iphone"]["hits"], r["iphone"]["day"], r["iphone"]["v"]), (2, "2026-12-22", "27.3.1"))
        self.assertEqual((r["mac"]["hits"], r["chrome"]["hits"], r["windows"]["hits"], r["router"]["hits"]), (1, 1, 0, 0))

    def test_last_good_copy_and_write(self):
        def dead(u):
            raise OSError("down")
        old = {"launches": {"at": 1, "items": [{"c": "x"}]}}
        r = mission.fetch(old, dead, dead, NOW, QUIET, QUIET)
        self.assertEqual(r, old)
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, "data"))
            mission.write(r, {"place": "Pittsburgh", "lat": 1, "lon": 2, "tz": "x"}, d)
            with open(os.path.join(d, "data", "mission.json"), encoding="utf-8") as f:
                self.assertEqual(json.load(f)["place"], {"place": "Pittsburgh", "lat": 1, "lon": 2})
        self.assertIn("1 launches", mission.say(r))

    def test_garbled_club_names(self):
        self.assertEqual(sports.plain_name("Bílí Tygři Liberec".encode("utf-8").decode("latin-1")), "Bílí Tygři Liberec")
        self.assertEqual(sports.plain_name("HC Škoda Plzeň"), "HC Škoda Plzeň")


class Puzzles(unittest.TestCase):
    def test_every_answer_is_what_the_code_prints(self):
        with open(os.path.join(ROOT, "puzzles.json"), encoding="utf-8") as f:
            items = json.load(f)["items"]
        self.assertGreater(len(items), 40)
        for p in items:
            b = io.StringIO()
            with contextlib.redirect_stdout(b):
                exec(p["c"], {})
            self.assertEqual(b.getvalue().strip(), p["a"], p["t"])
            self.assertTrue(p["w"] and (p["k"] == "p" or p["q"]))


JS = """
global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}, querySelector: () => null}; global.window = {};
require(process.argv[1]); const T = window.mission._t, A = require("assert"), P = {lat: 40.44, lon: -79.996}, t = Date.parse("2026-12-25T06:00Z");
// JPL Horizons, seen from Pittsburgh at that minute: [direction, height]
const J = {Sun: [29.35, -70.98], Moon: [152.69, 72.16], Venus: [79.74, -32.82], Mars: [103.05, 31.46], Jupiter: [110.9, 42.0], Saturn: [274.18, -3.45], Mercury: [42.26, -69.98]};
for (const [n, [az, alt]] of Object.entries(J)) { const s = T.see(n, t, P); A(Math.abs(s.alt - alt) < 0.3 && Math.abs(s.az - az) < 0.8, n + " " + s.az + " " + s.alt); }
A.equal(T.moon(Date.parse("2026-12-24T17:00Z")).name, "Full Moon"); A(T.moon(Date.parse("2027-01-07T20:00Z")).lit < 2); A.equal(T.moon(Date.parse("2026-12-17T06:00Z")).name, "First quarter Moon");
const now = Date.parse("2026-12-24T17:00Z"), pl = T.planets(now, P); A.deepEqual(pl.map(x => x.n), ["Venus", "Jupiter", "Saturn", "Mars"]); A(pl[2].dusk && !pl[2].dawn && pl[0].dawn);
A.equal(T.shower(now).n, "Quadrantids"); A.equal(T.shower(Date.parse("2027-08-01T12:00Z")).n, "Perseids");
// against the full SGP4 model's position for this orbit, km
const tle = ["1 25544U 98067A   26357.96178094  .00004904  00000+0  93929-4 0  9999", "2 25544  51.6328  80.8067 0006726 160.5949 199.5297 15.49970573601178"];
for (const [h, x] of Object.entries(SGP4)) { const q = T.orbit(tle)(now + h * 36e5); A(Math.hypot(...q.map((v, i) => v - x[i])) < 20, "station " + h); }
const ps = T.passes(tle, now, P, 8); A(ps.length >= 5); ps.forEach(x => A(x.top.alt >= 20 && T.see("Sun", x.from.t, P).alt < -4.9));
A(T.same(" 233,168 ", "233168")); A(T.same('["a","b"]', "['a', 'b']")); A(T.same("true false", "True False")); A(!T.same("12", "1 2")); A(!T.same("4", "44"));
A.equal(T.light(299792.458 * 5), "5 seconds"); A.equal(T.light(299792.458 * 86580), "24 hours 3 minutes");
"""


class Sky(unittest.TestCase):
    def test_sky_and_answers(self):
        sgp4 = {"0": [647, -6261, -2559], "24": [-368, 6168, 2828], "72": [71, 5891, 3385]}
        r = subprocess.run(["node", "-e", JS.replace("SGP4", json.dumps(sgp4)), os.path.join(ROOT, "mission.js")], capture_output=True, text=True, env=dict(os.environ, TZ="America/New_York"))
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
