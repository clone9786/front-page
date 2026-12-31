"""The commute card (bus.py, bus.js): the agency's timetable in, the right time to leave out."""
import io
import json
import os
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import zipfile
from datetime import datetime
from pathlib import Path

import bus

HERE = Path(__file__).resolve().parent.parent
THU = datetime(2026, 12, 31)


def timetable():
    """A made-up agency: line 9 between Home St and Office St, the T's green line, weekday service 3, holiday service 2."""
    trips, times = [], []

    def trip(tid, route, svc, way, head, calls):
        trips.append(f"{tid},{route},{svc},{head},{way}")
        times.extend(f"{tid},{t},{t},{s},{i + 1}" for i, (s, t) in enumerate(calls))
    for i, (h, m) in enumerate([(6, 40), (7, 10), (7, 40), (8, 10), (25, 5)]):
        end = lambda x: f"{h + (m + x) // 60:02d}:{(m + x) % 60:02d}:30"
        trip(f"in{i}", "9", "3", "1", "INBOUND-DOWNTOWN", [("a", end(0)), ("b", end(5)), ("c", end(26))])
    trip("holiday", "9", "2", "1", "INBOUND-DOWNTOWN", [("a", "09:00:00"), ("c", "09:26:00")])
    for i, t in enumerate([("16:33:00", "16:53:00"), ("17:03:00", "17:24:00"), ("17:36:00", "17:56:00")]):
        trip(f"out{i}", "9", "3", "0", "OUTBOUND-HOMETOWN", [("c2", t[0]), ("a2", t[1])])
    trip("t1", "GRN", "3", "1", "INBOUND-NORTH SHORE", [("p", "07:25:02"), ("w", "07:49:15")])
    files = {
        "routes.txt": "route_id,agency_id,route_short_name,route_long_name,route_desc,route_type\n9,X,9,HOMETOWN,,3\nGRN,X,GRN,GREEN LINE,,1",
        "stops.txt": "stop_id,stop_code,stop_name,stop_desc,stop_lat,stop_lon\na,1,HOME ST + 10TH AVE FS,,40.40,-80.01\na2,2,HOME ST + 10TH AVE NS,,40.4001,-80.01\nb,3,MCKEE PL,,40.42,-80\nc,4,OFFICE ST AT FIFTH AVE,,40.44,-80\nc2,5,OFFICE ST AT SIXTH AVE,,40.441,-80\np,6,PARK STATION,,40.41,-80.02\nw,7,WOOD STATION,,40.442,-80",
        "calendar.txt": "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n3,1,1,1,1,1,0,0,20261018,20270220\n2,0,0,0,1,1,0,0,20261018,20270220",
        # as the real one does it: holiday service is listed for every Thursday and Friday, then taken off all but the holidays
        "calendar_dates.txt": "service_id,date,exception_type\n3,20270101,2\n2,20270101,1\n" + "\n".join(f"2,{d},2" for d in (
            "20261231 20270107 20270108 20270114 20270115 20270121 20270122 20270128 20270129 20270204 20270205 20270211 20270212 20270218 20270219").split()),
        "trips.txt": "trip_id,route_id,service_id,trip_headsign,direction_id\n" + "\n".join(trips),
        "stop_times.txt": "trip_id,arrival_time,departure_time,stop_id,stop_sequence\n" + "\n".join(times)}
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items():
            z.writestr(k, v.replace("\n", "\r\n"))
    return b.getvalue()


class TimetableTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d)
        self.out = os.path.join(self.d, "transit")

    def test_convert(self):
        ix = bus.convert(timetable(), self.out, THU)
        self.assertEqual(ix["routes"], {"9": ["9", "Hometown", "bus"], "GRN": ["GRN", "Green Line", "T"]})
        self.assertEqual((ix["days"]["2026-12-31"], ix["days"]["2027-01-01"], ix["days"]["2027-01-02"], ix["odd"]), (["3"], ["2"], [], ["2027-01-01"]))
        self.assertIn("permission granted by Pittsburgh Regional Transit", ix["notice"])
        with open(os.path.join(self.out, "9.json")) as f:
            r = json.load(f)
        self.assertEqual([s[1] for s in r["stops"]][:3], ["Home St + 10th Ave", "McKee Pl", "Office St at Fifth Ave"])
        self.assertEqual((r["dir"]["1"]["h"], [r["stops"][i][0] for i in r["dir"]["1"]["s"]]), (["Inbound to Downtown"], ["a", "b", "c"]))
        self.assertEqual(r["prof"][0], [0, 5, 26])

    def test_only_a_new_timetable_is_read(self):
        asked = []

        def get(url, headers):
            asked.append(headers)
            if headers.get("If-Modified-Since") == "Mon":
                raise urllib.error.HTTPError(url, 304, "same", {}, None)
            return timetable(), "Mon"
        quiet = dict(today=THU, log=lambda *_: None)
        a = bus.fetch({}, "u", self.out, get, now=1e9, **quiet)
        self.assertEqual(a, {"at": 10 ** 9, "lm": "Mon"})
        self.assertEqual(bus.fetch(a, "u", self.out, get, now=1e9 + 3600, **quiet), a)
        self.assertEqual(bus.fetch(a, "u", self.out, get, now=1e9 + 90000, **quiet)["at"], 10 ** 9 + 90000)
        self.assertEqual(asked, [{}, {"If-Modified-Since": "Mon"}])
        bus.fetch({"at": 0, "lm": "Sun"}, "u", self.out, lambda *_: (b"not a zip", ""), now=1e9 + 9e5, **quiet)   # a broken one never replaces a good one
        self.assertIn("2 lines", bus.publish(self.out, self.d))
        self.assertTrue(os.path.exists(os.path.join(self.d, "data", "bus", "GRN.json")))


@unittest.skipUnless(shutil.which("node"), "node not installed")
class PageTest(unittest.TestCase):
    def run_js(self, js, *files):
        head = "global.window = {}; global.document = {addEventListener() {}}; global.localStorage = {}; require(process.argv[1]); const T = window.BUS._t;"
        return json.loads(subprocess.run(["node", "-e", head + js, str(HERE / "bus.js"), *files], capture_output=True, text=True, check=True).stdout)

    def test_when_to_leave(self):
        with tempfile.TemporaryDirectory() as d:
            bus.convert(timetable(), d, THU)
            got = self.run_js("""
            const fs = require("fs"), F = JSON.parse(fs.readFileSync(process.argv[2])), D = JSON.parse(fs.readFileSync(process.argv[3])).days, day = new Date(2027, 0, 4);
            const c = T.clean({by: "08:00", late: "08:30", off: "17:00", early: 10, ways: [{r: "9", d: "1", home: 5, work: 3, out: ["a", "c"], back: ["c2", "a2"]}]}), w = c.ways[0];
            const list = T.rides(F, D, day, "a", "c"), out = T.plan(c, w, list, "out", null), back = T.plan(c, w, T.rides(F, D, day, "c2", "a2"), "back", null);
            const wee = T.plan(c, w, T.rides(F, D, new Date(2027, 0, 5), "a", "c"), "out", null).rows.map(r => T.clock(r.dep)), show = p => p.rows.map(r => [T.clock(r.leave), T.clock(r.dep), T.clock(r.in), r.how || ""]);
            const late = T.plan(c, w, list, "out", 7 * 60 + 20);
            // live: the 7:10 is 4 minutes behind, the 7:40 is canceled
            const L = T.mark(list, {in1: {off: false, at: {a: (7 * 60 + 14) * 60 + 5, "#3": (7 * 60 + 39) * 60}}, in2: {off: true, at: {}}}, 0), lp = T.plan(c, w, L, "out", null);
            console.log(JSON.stringify({out: show(out), best: out.best, back: show(back), late: late.rows[late.best].how, live: [L[1].dep, L[1].arr, L[1].by], best2: T.clock(lp.rows[lp.best].dep), n: lp.rows.length, wee,
              night: T.rides(F, D, new Date(2027, 0, 5), "a", "c").map(r => r.dep).slice(0, 2), backwards: T.rides(F, D, day, "c", "a").length, holiday: T.rides(F, D, new Date(2027, 0, 1), "a", "c").map(r => T.clock(r.dep))}))""",
                              os.path.join(d, "9.json"), os.path.join(d, "index.json"))
        self.assertEqual(got["out"][:4], [["6:33", "6:40", "7:09", "ok"], ["7:03", "7:10", "7:39", "ok"], ["7:33", "7:40", "8:09", "late ok"], ["8:03", "8:10", "8:39", "late"]])
        self.assertEqual((got["best"], got["late"]), (1, "late ok"))
        self.assertEqual(got["back"], [["4:58", "5:03", "5:29", ""], ["5:31", "5:36", "6:01", ""]])   # the 4:33 would mean leaving too early
        self.assertEqual((got["live"], got["best2"], got["n"]), ([434, 459, 4], "7:14", 4))
        self.assertEqual((got["night"], got["backwards"]), ([65, 400], 0))   # 1:05 AM belongs to the night before
        self.assertEqual(got["wee"][0], "6:40")   # Tuesday's 1:05 AM isn't offered for an 8:00 start
        self.assertEqual(got["holiday"], ["1:05", "9:00"])

    def test_which_trip_to_show(self):
        got = self.run_js("""const c = T.clean({by: "08:00", late: "08:30", off: "17:00", ways: []});
        console.log(JSON.stringify([[2027, 0, 4, 6, 0], [2027, 0, 4, 9, 1], [2027, 0, 4, 21, 5], [2027, 0, 8, 22, 0], [2027, 0, 9, 9, 0]].map(a => { const w = T.when(c, new Date(...a)); return [w.dir, w.date.getDate(), w.today]; })))""")
        self.assertEqual(got, [["out", 4, True], ["back", 4, True], ["out", 5, False], ["out", 11, False], ["out", 11, False]])

    def test_settings_are_made_safe(self):
        got = self.run_js("""const bad = T.clean({by: "<b>", late: "07:00", early: -4, ways: [{r: '"><img>', home: "x", out: ["a", {}]}]}), ok = {by: "08:00", late: "08:30", off: "17:00", early: 10, days: [1, 2], ways: [{r: "9", d: "1", k: "drive", home: 15, work: 3, out: ["a", "c"], back: ["c2", "a2"]}]};
        global.atob = s => Buffer.from(s, "base64").toString(); global.btoa = s => Buffer.from(s).toString("base64");
        console.log(JSON.stringify([bad, T.whole(bad), T.whole(T.clean(ok)), JSON.stringify(T.unpack("https://x/#commute=" + T.pack(ok))) === JSON.stringify(ok)]))""")
        self.assertEqual((got[0]["by"], got[0]["late"], got[0]["early"], got[0]["ways"][0]["r"], got[0]["ways"][0]["home"], got[0]["ways"][0]["out"]), ("09:00", "09:00", 0, "", 5, ["a", ""]))
        self.assertEqual(got[1:], [False, True, True])

    def test_live_feed(self):
        """A real answer from the agency's T feed (Dec 31, 2026), cut to its first train."""
        raw = "Cg0KAzIuMBAAGL2x29kGEj0KATEaOAoTCgoxMDc0MTkyMDIwIAAqA1JFRBIPCAYSBhCMstvZBiIBOCgAEhAIBxIGEIyz29kGIgI3OCgA"
        got = self.run_js("""const b = Buffer.from(process.argv[2], "base64"); console.log(JSON.stringify(T.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))))""", raw)
        self.assertEqual(got, {"1074192020": {"off": False, "at": {"8": 1798756620, "#6": 1798756620, "78": 1798756748, "#7": 1798756748}}})

    def test_ships(self):
        read = lambda f: (HERE / f).read_text(encoding="utf-8")
        self.assertIn('"/bus.js"', read("frontpage.py"))
        self.assertIn("rideprt.org", json.loads(read("config.json"))["transit"]["gtfs"])
        self.assertIn("IX.notice", read("bus.js"))   # the license asks for the notice wherever the times show


if __name__ == "__main__":
    unittest.main()
