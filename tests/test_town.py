"""Around Town (town.py, town.js): public records turned into something readable, honestly."""
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

import town

HERE = Path(__file__).resolve().parent.parent
NOW = datetime(2026, 12, 24, 15, 0, tzinfo=town.ET).timestamp()
D = lambda n: (datetime(2026, 12, 24) + timedelta(days=n)).strftime("%Y-%m-%d")
FEED = 'header {\n  timestamp: 1\n}\nentity {\n  id: "Detour 1"\n  alert {\n    informed_entity {\n      agency_id: "PRT"\n      route_id: "P16"\n    }\n    informed_entity {\n      route_id: "P12"\n    }\n    effect: DETOUR\n    url {\n      translation {\n        text: "https://rideprt.org/detours"\n        language: "en"\n      }\n    }\n    header_text {\n      translation {\n        text: "Closure: Smithfield St"\n        language: "en"\n      }\n      translation {\n        text: "Cierre"\n        language: "es"\n      }\n    }\n    description_text {\n      translation {\n        text: "P12 P16\\n9/21 - unknown\\nClosure: Smithfield St"\n        language: "en"\n      }\n    }\n  }\n}\nentity {\n  id: "E"\n  alert {\n    informed_entity {\n      agency_id: "PRT"\n    }\n    header_text {\n      translation {\n        text: "Gateway Escalator O/S"\n        language: "en"\n      }\n    }\n    description_text {\n      translation {\n        text: "The escalator at Gateway is O/S."\n        language: "en"\n      }\n    }\n  }\n}\n'


class CouncilTest(unittest.TestCase):
    def test_plain_words(self):
        for full, short, cost in [
            ("Resolution authorizing the reappropriation of Four Million Dollars ($4,000,000.00) of 2026 funds into 2027 to pay for anticipated case resolution.", "Move $4 million of 2026 money into 2027 to pay for anticipated case resolution", "$4 million"),
            ("Resolution providing for an Agreement or Agreements with A. Folino Construction for costs associated with the Construction Phase of the Liberty Avenue HSIP Project; providing for the payment of the costs thereof, not to exceed Twelve Million Six Hundred Sixty-One Thousand Dollars ($12,661,000.00).", "Make a deal with A. Folino Construction for the Construction Phase of the Liberty Avenue HSIP Project", "$12.66 million"),
            ("Resolution authorizing the issuance of a warrant in favor of Pittsburgh Regional Transit, 345 Sixth Avenue, Pittsburgh, PA 15222, in an amount not to exceed FIFTEEN THOUSAND DOLLARS ($15,000.00), for transportation.", "Pay Pittsburgh Regional Transit for transportation", "$15,000"),
            ("Ordinance amending and supplementing the Pittsburgh Code of Ordinances, Title Nine, Zoning, Article VIII, by requiring a report", "Change the zoning rules by requiring a report", ""),
        ]:
            self.assertEqual(town.plain(full), (short, cost))

    def test_next_meeting_with_real_items_and_official_wording(self):
        evs = [{"EventId": 1, "EventBodyName": "City Council", "EventDate": D(6) + "T00:00:00", "EventTime": "10:00 AM", "EventInSiteURL": "https://x"},
               {"EventId": 2, "EventBodyName": "City Council", "EventDate": D(-3) + "T00:00:00", "EventTime": "10:00 AM", "EventInSiteURL": "https://y"}]
        item = {"EventItemTitle": "Resolution authorizing a thing", "EventItemMatterFile": "2026-1", "EventItemMatterType": "Resolution"}
        c = town.council(lambda u: evs if "?" in u else [{"EventItemTitle": "ROLL CALL"}, item, item], NOW)
        self.assertEqual((c["date"], c["ahead"], len(c["items"]), c["items"][0]["full"]), (D(6), 1, 1, "Resolution authorizing a thing"))


class PartsTest(unittest.TestCase):
    def test_transit_alerts(self):
        a, b = town.alerts(FEED)
        self.assertEqual((a["r"], a["h"], a["w"], a["d"]), (["P12", "P16"], "Closure: Smithfield St", "Since Sep 21, no end date yet", 1))
        self.assertEqual([town.dates(x) for x in ("12/26 - 1/4/2027", "Until further notice", "12/1 - TBD")], ["Dec 26 to Jan 4", "Until further notice", "Since Dec 1, no end date yet"])
        self.assertNotIn("x", a)
        self.assertEqual((b["r"], b["h"], b["x"]), ([], "Gateway Escalator out of service", "The escalator at Gateway is out of service."))

    def test_events_merge_and_drop_junk(self):
        def ev(t, s, e="", v="Arcade Comedy Theater"):
            return {"link": "https://d/" + t, "title": {"rendered": t}, "meta": {"vibemap_event_start_date": s, "vibemap_event_end_date": e, "vibemap_event_venue_name": v}}
        down = [ev("Improv Jam!", D(1) + "T19:30:00"), ev("Improv Jam!", D(3) + "T19:30:00"), ev("October 2027 Calendar", D(2) + "T00:00:00"), ev("Old", D(-2) + "T19:00:00"), ev("Nutcracker", D(-9) + "T00:00:00", D(3) + "T00:00:00", "Benedum Center")]
        wqed = {"total_pages": 1, "events": [{"title": "Open Mic &#8211; Free", "start_date": D(0) + " 20:00:00", "end_date": D(0) + " 22:00:00", "cost": "Free", "url": "https://w", "venue": [], "categories": []}]}
        it = {e["t"]: e for e in town.events(lambda u: wqed if "wqed" in u else down, NOW)["items"]}
        self.assertEqual(set(it), {"Improv Jam!", "Nutcracker", "Open Mic – Free"})
        self.assertEqual(it["Improv Jam!"]["d"], [[D(1), "19:30"], [D(3), "19:30"]])
        self.assertEqual(it["Nutcracker"]["r"], [D(-9), D(3)])
        self.assertEqual((it["Open Mic – Free"]["free"], it["Improv Jam!"]["k"]), (1, "Comedy"))

    def test_one_calendar_down_keeps_its_events(self):
        def get(u):
            if "wqed" not in u:
                raise OSError("403")
            return {"total_pages": 1, "events": [{"title": "Open Mic", "start_date": D(1) + " 20:00:00", "end_date": D(1) + " 22:00:00", "url": "https://www.wqed.org/x"}]}
        ev = lambda t, d, u="https://downtownpittsburgh.com/event/x", **k: dict({"t": t, "p": "", "u": u, "k": "Other", "d": d}, **k)
        old = {"at": 1, "items": [ev("Nutcracker", [], r=[D(-9), D(3)]), ev("Jazz Night", [[D(-1), ""], [D(2), "19:00"]]), ev("Last Week", [[D(-3), ""]]),
                                  ev("Thursday, December 31", [[D(7), ""]]), ev("Gone From WQED", [[D(2), ""]], "https://www.wqed.org/y")]}
        got = town.events(get, NOW, old)
        it = {e["t"]: e for e in got["items"]}
        self.assertEqual(set(it), {"Nutcracker", "Jazz Night", "Open Mic"})
        self.assertEqual((it["Jazz Night"]["d"], got["part"]), ([[D(2), "19:00"]], 1))
        asked = []
        def count(u):
            asked.append(u)
            raise OSError("down")
        for part, n in (({}, 0), ({"part": 1}, 1)):
            asked.clear()
            town.fetch({"events": dict({"items": [], "at": NOW - 2 * 3600}, **part)}, count, count, lambda: [], now=NOW, log=lambda *_: None)
            self.assertEqual(bool([u for u in asked if "vibemap" in u]), bool(n), part)

    def test_a_date_is_not_an_event_name(self):
        for t in ("Wednesday, December 30", "Week of December 27", "December 31, 2026"):
            self.assertTrue(town.DATE_ONLY.fullmatch(t), t)
        for t in ("Art & Making in December", "July 4th Fireworks", "First Friday, January 2 Gallery Crawl"):
            self.assertFalse(town.DATE_ONLY.fullmatch(t), t)

    def test_311_leaves_out_private_matters(self):
        rows = [{"subject": s, "neighborhood": "Bloomfield", "street": "PENN AVE", "created_date_et": D(-n) + "T08:00:00", "status": "Open"} for s in ("Potholes", "Police - Submit a Tip", "Homeless") for n in range(0, 34)]
        r = town.reports(lambda u: {"result": {"records": rows}}, NOW)
        self.assertEqual(r["subs"], ["Potholes"])
        self.assertEqual(r["city"], [["Potholes", 7, 7]])
        self.assertEqual(r["rows"][0], [0, 0, "Penn Ave", D(0), 0])

    def test_kitchens_say_when_a_place_later_passed(self):
        row = lambda n, d, p: {"facility_name": n, "num": "1", "street": "MAIN ST", "city": "PITTSBURGH", "category": "201-Restaurant with Liquor", "inspect_dt": D(-d), "placard_desc": p}
        k = town.kitchens(lambda u: {"result": {"records": [row("A", 1, "Inspected & Permitted"), row("A", 4, "Ordered to Close"), row("B", 5, "Consumer Alert"), row("C", 6, "Follow Up Required")]}}, NOW)
        self.assertEqual([(i[0], i[4], i[5]) for i in k["items"]], [("A", "ordered to close", D(-1)), ("B", "consumer alert", "")])

    def test_closures_say_their_hours(self):
        self.assertEqual(town.hours({"weekday_hours": "24/7 - 24/7"}), "")
        self.assertEqual(town.hours({"weekday_hours": "ALL", "weekend_hours": "ALL"}), "")
        self.assertEqual(town.hours({"weekday_hours": "07:00 - 17:00", "weekend_hours": "07:00 - 17:00"}), "7 AM to 5 PM")
        self.assertEqual(town.hours({"weekday_hours": "9AM-3PM", "weekend_hours": "7AM - 5PM"}), "9 AM to 3 PM weekdays, 7 AM to 5 PM weekends")
        self.assertEqual(town.hours({"weekday_hours": "8PM-5AM", "weekend_hours": None, "work_description": "ONLY 1 TUNNEL WILL BE CLOSED"}), "8 PM to 5 AM weekdays, one direction at a time")
        self.assertEqual(town.cap("LIBERTY TUNL"), "Liberty Tunnel")

    def test_everything_down_keeps_the_last_copy(self):
        def down(*_):
            raise OSError("down")
        old = {"air": {"aqi": 40, "at": 1}}
        t = town.fetch(old, down, down, down, now=NOW, log=lambda *_: None)
        self.assertEqual(t, old)
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "data"))
            town.write(t, d)
            self.assertIn("air 40", town.say(t))


@unittest.skipUnless(shutil.which("node"), "node not installed")
class PageTest(unittest.TestCase):
    def test_when(self):
        js = """global.window = {}; global.document = {head: {insertAdjacentHTML() {}}, addEventListener() {}}; global.localStorage = {}; require(process.argv[1]);
        const T = window.town._t, thu = new Date(2026, 11, 24, 15), sun = new Date(2026, 11, 27, 9);
        const items = [{t: "early", d: [["2026-12-24", "10:00"]]}, {t: "late", d: [["2026-12-24", "20:00"], ["2026-12-26", "20:00"]]}, {t: "run", d: [], r: ["2026-12-01", "2026-12-30"]}];
        console.log(JSON.stringify([T.range("weekend", thu), T.range("weekend", sun), T.pickEvents(items, "today", thu).map(l => l.map(x => (x[1] || x).t))]))"""
        out = json.loads(subprocess.run(["node", "-e", js, str(HERE / "town.js")], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out, [["2026-12-25", "2026-12-27"], ["2026-12-27", "2026-12-27"], [["late"], ["run"]]])

    def test_ships(self):
        read = lambda f: (HERE / f).read_text(encoding="utf-8")
        self.assertIn('"Around Town", "town.js"', read("frontpage.html"))
        self.assertIn('"/town.js"', read("frontpage.py"))
        self.assertEqual(read("moods.css").count("[data-mood=town], [data-mood=pittsburgh]"), 2)
