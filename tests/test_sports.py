import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import sports  # noqa: E402

NOW = time.mktime((2026, 12, 24, 12, 0, 0, 0, 0, 0))
NONE = lambda s: None  # noqa: E731


def espn(url):
    if url == sports.ESPN_ROSTER:
        who = [(1, "Max Iheanachor", "OT", 0, "Active"), (2, "Derrick Harmon", "DT", 2, "Active"), (3, "Squad Guy", "WR", 0, "Practice Squad"),
               (4, "Old Hand", "QB", 12, "Active"), (5, "Free Agent", "S", 0, "Active"), (6, "Traded Rookie", "CB", 0, "Active"), (7, "Third Year", "G", 2, "Active")]
        return {"athletes": [{"items": [{"id": str(i), "fullName": n, "position": {"abbreviation": p}, "experience": {"years": y}, "status": {"name": s}} for i, n, p, y, s in who]}]}
    a = {"1": ("Rookie", "2026: Rd 1, Pk 21 (PIT)", []), "2": ("2nd Season", "2025: Rd 1, Pk 21 (PIT)", [("Solo Tackles", "12"), ("Sacks", "0"), ("Forced Fumbles", "--")]),
         "5": ("Rookie", None, None), "6": ("Rookie", "2026: Rd 4, Pk 110 (CLE)", []), "7": ("3rd Season", None, None)}[url.rsplit("/", 1)[1]]
    return {"athlete": {"age": 22, "displayExperience": a[0], "displayDraft": a[1], "statsSummary": {"statistics": [{"displayName": n, "displayValue": v} for n, v in a[2] or []]}}}


def nhl(url):
    P = lambda i, n, b, pos: {"id": i, "firstName": {"default": n}, "lastName": {"default": "X"}, "birthDate": b, "positionCode": pos}  # noqa: E731
    if url.endswith("roster/PIT/current"):
        return {"forwards": [P(1, "Kindel", "2007-04-19", "C"), P(2, "Crosby", "1987-08-07", "C")]}
    if url.endswith("prospects/PIT"):
        return {"forwards": [P(1, "Kindel", "2007-04-19", "C"), P(3, "Ruck", "2008-02-21", "R")], "goalies": [P(4, "Goalie", "2006-11-21", "G")]}
    S = lambda season, lg, gp, g, a, **k: dict({"season": season, "gameTypeId": 2, "leagueAbbrev": lg, "gamesPlayed": gp, "goals": g, "assists": a, "points": g + a, "teamName": {"default": "Club"}}, **k)  # noqa: E731
    return {"1": {"draftDetails": {"year": 2025, "round": 1, "overallPick": 11, "teamAbbrev": "PIT"}, "seasonTotals": [S(20262027, "NHL", 34, 7, 15)]},
            "3": {"draftDetails": {"year": 2026, "round": 1, "overallPick": 22, "teamAbbrev": "PIT"}, "seasonTotals": [S(20252026, "Prospects Challenge", 3, 0, 1), S(20262027, "WHL", 29, 12, 24)]},
            "4": {"seasonTotals": [S(20262027, "QMJHL", 20, 0, 0, savePctg=0.91)]}}[url.split("/")[-2]]


def mlb(url):
    if "/draft/2026" in url:
        return {"drafts": {"rounds": [{"picks": [{"person": {"id": 90, "fullName": "Derek Curiel", "currentAge": 21, "primaryPosition": {"abbreviation": "OF"}}, "pickRound": "1", "pickNumber": 5, "school": {"name": "LSU"}}]}]}}
    if "/draft/2024" in url:
        return {"drafts": {"rounds": [{"picks": [{"person": {"id": 10}, "pickRound": "1", "pickNumber": 9}, {"person": {"id": 11}, "pickRound": "CB-A", "pickNumber": 37}]}]}}
    if "/draft/" in url:
        return {"drafts": {"rounds": []}}
    if "40Man" in url:
        st = lambda **k: [{"group": {"displayName": "hitting"}, "splits": [{"stat": k}]}]  # noqa: E731
        return {"roster": [{"person": {"id": 10, "fullName": "Konnor Griffin", "currentAge": 20, "mlbDebutDate": "2026-04-03", "stats": st(ops=".790", homeRuns=20, stolenBases=30, plateAppearances=550)}, "position": {"abbreviation": "SS"}},
                           {"person": {"id": 12, "fullName": "Old Bat", "currentAge": 33, "mlbDebutDate": "2016-04-03", "stats": st(ops=".900", plateAppearances=500)}, "position": {"abbreviation": "RF"}},
                           {"person": {"id": 13, "fullName": "Cup Of Coffee", "currentAge": 23, "mlbDebutDate": "2026-09-20", "stats": st(ops=".100", plateAppearances=9)}, "position": {"abbreviation": "C"}}]}
    B = lambda i, n, pos, **k: {"player": {"id": i, "fullName": n}, "position": {"abbreviation": pos}, "stat": k}  # noqa: E731
    hit, team = "group=hitting" in url, url.split("teamId=")[1].split("&")[0]
    rows = {("477", True): [B(20, "Edward Florentino", "CF", age=19, ops=".844", homeRuns=24, stolenBases=10, plateAppearances=435), B(10, "Konnor Griffin", "SS", age=20, ops="1.0", plateAppearances=200), B(21, "Few Swings", "1B", age=20, ops=".999", plateAppearances=12)],
            ("484", True): [B(22, "Old Farmhand", "1B", age=29, ops="1.1", plateAppearances=500), B(20, "Edward Florentino", "CF", age=19, ops=".300", homeRuns=0, stolenBases=0, plateAppearances=101)],
            ("477", False): [B(11, "Levi Sterling", "P", age=19, era="4.31", strikeOuts=112, inningsPitched="96.0")]}
    return {"stats": [{"splits": rows.get((team, hit), [])}]}


class Players(unittest.TestCase):
    def test_steelers_rookies_and_second_years_only(self):
        r = sports.steelers(espn, NOW, NONE)
        self.assertEqual([p["n"] for p in r], ["Max Iheanachor", "Traded Rookie", "Free Agent", "Derrick Harmon"])
        self.assertEqual(r[0]["end"], 2029)
        self.assertNotIn("end", r[1])  # another team drafted him, so we don't guess at his deal
        self.assertEqual(r[2]["how"], "Undrafted")
        self.assertEqual(r[3]["line"], "12 solo tackles")

    def test_penguins(self):
        r = sports.penguins(nhl, NOW, NONE)
        self.assertEqual([p["n"] for p in r][0], "Kindel X")
        self.assertEqual(len(r), 3)  # Crosby is too old, Kindel is listed twice
        ruck = next(p for p in r if p["n"] == "Ruck X")
        self.assertEqual((ruck["at"], ruck["line"], ruck["pos"], ruck["here"]), ("Club (WHL)", "12 goals, 24 assists in 29 games, 2026-27", "RW", 0))
        self.assertIn(".910 save percentage", next(p for p in r if p["pos"] == "G")["line"])

    def test_pirates(self):
        r = {p["n"]: p for p in sports.pirates(mlb, NOW, NONE)}
        self.assertEqual(set(r), {"Konnor Griffin", "Edward Florentino", "Levi Sterling", "Derek Curiel"})
        self.assertEqual(r["Konnor Griffin"]["at"], "In Pittsburgh")
        self.assertEqual(r["Edward Florentino"]["at"], "Greensboro (High-A)")  # where he played most
        self.assertEqual(r["Levi Sterling"]["how"], "Extra early pick, No. 37 in 2024")
        self.assertEqual(r["Derek Curiel"]["at"], "Just drafted, from LSU")

    def test_a_broken_source_keeps_the_last_good_copy(self):
        def dead(u):
            raise OSError("down")
        old = {"steelers": {"at": 1, "items": [1]}, "pens": {"1990": {}}}
        r = sports.fetch(old, dead, NOW, log=NONE, pause=NONE)
        self.assertEqual((r["steelers"], r["pens"]), (old["steelers"], old["pens"]))
        self.assertNotIn("pirates", r)


class ThisDay(unittest.TestCase):
    def test_moments_file(self):
        with open(os.path.join(ROOT, "blackgold.json"), encoding="utf-8") as f:
            g = json.load(f)
        for m in g["moments"]:
            time.strptime(m[0], "%Y-%m-%d")
            self.assertIn(m[1], "spbtnr")
        self.assertIn([2005, "CLE", 41, 0, 0], g["steelers"]["12-24"])

    def test_history_and_window(self):
        season = {"games": [{"gameType": 2, "gameState": "OFF", "gameDate": "1988-12-31", "homeTeam": {"abbrev": "PIT", "score": 8}, "awayTeam": {"abbrev": "NJD", "commonName": {"default": "Devils"}, "score": 6}},
                            {"gameType": 1, "gameState": "OFF", "gameDate": "1988-09-20", "homeTeam": {"abbrev": "PIT", "score": 8}, "awayTeam": {"abbrev": "NJD", "score": 6}}]}
        seen = []
        h = sports.pens_history(lambda u: seen.append(u) or season, NOW, {}, NONE, NONE)
        self.assertEqual(len(h), sports.SEASONS_A_BUILD)
        self.assertTrue(seen[0].endswith("/20252026"))
        self.assertEqual(h["2025"], {"12-31": [[1988, "Devils", 8, 6, 1]]})
        r = sports.this_day({"moments": [["1972-12-23", "s", "a"], ["1988-12-31", "p", "b"], ["2001-04-09", "b", "c"]], "steelers": {}}, h, NOW)
        self.assertEqual([m[2] for m in r["next"]], ["b", "c", "a"])
        self.assertEqual(len(r["days"]["12-31"]["p"]), 4)

    def test_write(self):
        with tempfile.TemporaryDirectory() as d:
            os.mkdir(os.path.join(d, "data"))
            arc = {"k": [5, "Pirates' Konnor Griffin homers twice", "https://x.com/a", "PG", "Pirates"], "j": [6, "Griffin, Konnor", "u", "s", "b"]}
            j = sports.write({"pirates": {"at": 1, "items": [{"n": "Konnor Griffin"}]}}, arc, d, NOW)
            self.assertEqual(j["teams"]["pirates"]["items"][0]["h"], [["Pirates' Konnor Griffin homers twice", "https://x.com/a", "PG", 5]])
            self.assertIn("1 in the news", sports.say(j))


JS = """
const el = {insertAdjacentHTML() {}}; global.document = {head: el, addEventListener() {}, querySelector: () => null}; global.window = {};
require(process.argv[1]); const T = window.sports._t, A = require("assert");
const team = (w, n, s, r) => ({homeAway: w, team: {displayName: n}, score: s, curatedRank: r ? {current: r} : undefined, records: [{summary: "9-6"}]});
const ev = (h, a, b, st = "pre", r) => ({id: 7, date: "2026-12-26T18:00Z", links: [], status: {type: {state: st, shortDetail: "x"}}, competitions: [{competitors: [team("home", h, "3", r), team("away", a, "1")], broadcasts: b}]});
const tv = [{market: "national", names: ["ESPN+"]}, {market: "home", names: ["Home TV"]}, {market: "away", names: ["Away TV"]}];
let g = T.game("nhl", ev("Carolina Hurricanes", "Pittsburgh Penguins", tv)); A(g.mine); A.deepEqual(g.tv, ["ESPN+", "Away TV"]);
g = T.game("nhl", ev("Carolina Hurricanes", "Boston Bruins", tv)); A(!g.mine); A.deepEqual(g.tv, ["ESPN+"]);
A(!T.headliner(T.game("cbb", ev("Rider Broncs", "Iona Gaels", tv)))); A(T.headliner(T.game("cbb", ev("Duke Blue Devils", "Iona Gaels", tv, "pre", 3)))); A(T.headliner(T.game("cbb", ev("Rider Broncs", "Pittsburgh Panthers", tv))));
A.deepEqual(T.sorted([{st: "post", t: 1}, {st: "pre", t: 3}, {st: "in", t: 2}]).map(x => x.st), ["in", "pre", "post"]);
const o = {info: [{abbr: "PIT", short: "Steelers"}, {abbr: "CAR", short: "Panthers"}, {abbr: "BAL", short: "Ravens"}, {abbr: "CLE", short: "Browns"}], seeds: {AFC: ["BUF", "PIT"]}, record: [{abbr: "PIT", w: 9, l: 5, t: 0}],
  teams: [{abbr: "PIT", playoff: 0.87, division: 0.27, next: {opponent: "CAR", home: true, win: 0.958, lose: 0.76}, rootFor: {team: "BAL", over: "CLE", swing: 0.13}}]};
const n = T.needs("nfl", o, "PIT"); A.equal(n.lines.length, 3); A(n.lines[0].includes("9-5") && n.lines[0].includes("No. 2 seed")); A(n.lines[1].includes("against the Panthers") && n.lines[1].includes("96%")); A(n.lines[2].includes("Ravens over the Browns"));
o.teams[0].playoff = 0; A.equal(T.needs("nfl", o, "PIT").lines.length, 2); A.equal(T.needs("nfl", o, "XXX"), null);
A.equal(T.tally([[1, "a", 3, 1], [1, "a", 1, 3], [1, "a", 2, 2]]), "1-1-1"); A.equal(T.pct(0.999), ">99%"); A.equal(T.pct(0.001), "<1%");
A.deepEqual(T.best([[1990, "a", 9, 1, 1], [2000, "b", 2, 1, 1], [2005, "c", 1, 2, 0, "P"]], 2, 4).map(x => x[0]), [1990, 2005]);
"""


class Page(unittest.TestCase):
    def test_rules(self):
        r = subprocess.run(["node", "-e", JS, os.path.join(ROOT, "sports.js")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
