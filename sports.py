"""The Sports Desk's slower data, fetched at build time: the young players of the Steelers, Penguins and
Pirates, and what happened on this day in black and gold. Tonight's games and the playoff odds are read
by sports.js in the browser.

Sources, all public and keyless: ESPN's roster pages, the NHL's web API, MLB's Stats API (a few dozen
small requests a day), nflverse's game results (CC BY 4.0, already in blackgold.json), and hand-written
moments in blackgold.json. Kept in cache.json; a failure keeps the last good copy and never sinks a build.
"""
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
HOURS = 20          # the players are read about once a day
SEASONS_A_BUILD = 4  # past Penguins seasons are filled in a few at a time, then kept
MIN_PLAYERS = 4     # fewer than this from a team means its source changed, so keep the last good copy

ESPN_ROSTER = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams/23/roster"
ESPN_PLAYER = "https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/"
NHL = "https://api-web.nhle.com/v1/"
MLB = "https://statsapi.mlb.com/api/v1/"


def age_on(birth, now):
    b, d = datetime.strptime(birth, "%Y-%m-%d"), datetime.fromtimestamp(now, timezone.utc)
    return d.year - b.year - ((d.month, d.day) < (b.month, b.day))


def _draft_points(pick):
    return max(0.0, (120 - pick) / 40) if pick else 0.0


def _count(n, what):
    return f"{n} {what[:-1] if str(n) == '1' and what.endswith('s') else what}"


# ---- Steelers: everyone in his first or second season, in draft order

def steelers(get, now, pause=time.sleep):
    out = []
    for p in [p for g in get(ESPN_ROSTER)["athletes"] for p in g["items"]]:
        yrs = (p.get("experience") or {}).get("years")
        if yrs is None or yrs > 2 or (p.get("status") or {}).get("name") == "Practice Squad":
            continue
        pause(0.2)
        a = get(ESPN_PLAYER + str(p["id"]))["athlete"]
        rookie = a.get("displayExperience") == "Rookie"
        if not rookie and a.get("displayExperience") != "2nd Season":
            continue
        m = re.match(r"(\d{4}): Rd (\d+), Pk (\d+) \((\w+)\)", a.get("displayDraft") or "")
        year, rd, pick, by = (int(m[1]), int(m[2]), int(m[3]), m[4]) if m else (0, 0, 0, "")
        stats = [_count(s["displayValue"], s["displayName"].lower()) for s in (a.get("statsSummary") or {}).get("statistics") or []
                 if re.search(r"[1-9]", str(s.get("displayValue") or ""))][:3]
        it = {"n": p["fullName"], "pos": p["position"]["abbreviation"], "age": a.get("age") or p.get("age"), "here": 1,
              "at": "Rookie" if rookie else "Second season", "u": f"https://www.espn.com/nfl/player/_/id/{p['id']}",
              "how": f"Round {rd}, No. {pick} in {year}" if m else "Undrafted", "line": ", ".join(stats),
              "rank": round((300 - pick) / 60 if m else 0, 2)}
        if by == "PIT":  # a drafted rookie's deal always runs four seasons
            it["end"] = year + 3
        out.append(it)
    return sorted(out, key=lambda x: (x["at"] != "Rookie", -x["rank"], x["n"]))


# ---- Penguins: 24 and under, in the organization

# Roughly how much a point in each league is worth next to a point in the NHL.
LEAGUE = {"NHL": 1.0, "KHL": .75, "SHL": .6, "AHL": .5, "NCAA": .4, "Liiga": .45, "NL": .5, "Czechia": .45, "OHL": .3, "WHL": .3, "QMJHL": .28, "USHL": .22, "VHL": .35, "MHL": .2}


def penguins(get, now, pause=time.sleep):
    seen, out = set(), []
    for where in ("roster/PIT/current", "prospects/PIT"):
        for p in [p for g in get(NHL + where).values() for p in g]:
            if p["id"] in seen or age_on(p["birthDate"], now) > 24:
                continue
            seen.add(p["id"])
            pause(0.2)
            L = get(f"{NHL}player/{p['id']}/landing")
            rows = [s for s in L.get("seasonTotals") or [] if s.get("gameTypeId") == 2 and s.get("gamesPlayed")]
            if not rows:
                continue
            latest = max(s["season"] for s in rows)
            rows = [s for s in rows if s["season"] == latest]
            rows = [s for s in rows if s["leagueAbbrev"] in LEAGUE] or rows
            s = max(rows, key=lambda s: s["gamesPlayed"])
            d, age, gp, lg = L.get("draftDetails") or {}, age_on(p["birthDate"], now), s["gamesPlayed"], s["leagueAbbrev"]
            pick, w = d.get("overallPick"), LEAGUE.get(lg, .2)
            if p["positionCode"] == "G":
                sv = s.get("savePctg") or 0
                line = f"{sv:.3f}".lstrip("0") + f" save percentage in {gp} games"
                play = (sv - .885) * 60 * max(w, .3) if sv else 0
            else:
                line = f"{s.get('goals', 0)} goals, {s.get('assists', 0)} assists in {gp} games"
                play = s.get("points", 0) / gp * w * (4.5 if p["positionCode"] != "D" else 7)
            play *= min(1, gp / 15)
            yr = f"{latest // 10000}-{latest % 100:02d}"
            out.append({"n": f"{p['firstName']['default']} {p['lastName']['default']}", "pos": p["positionCode"].replace("L", "LW").replace("R", "RW"), "age": age, "here": int(lg == "NHL"),
                        "at": f"{plain_name(s['teamName']['default'])} ({lg})" if lg != "NHL" else "With the Penguins", "line": f"{line}, {yr}", "u": f"https://www.nhl.com/player/{p['id']}",
                        "how": f"Round {d['round']}, No. {pick} in {d['year']}" + ("" if d.get("teamAbbrev") == "PIT" else f" by {d.get('teamAbbrev')}") if d else "Undrafted",
                        "rank": round(play + (22 - age) * .35 + _draft_points(pick) * .6, 2)})
    return sorted(out, key=lambda x: -x["rank"])


# ---- Pirates: rookies up now, and the farm

FARM = [(484, 11, "Indianapolis (Triple-A)", 25.5), (452, 12, "Altoona (Double-A)", 24), (477, 13, "Greensboro (High-A)", 22.5), (3390, 14, "Bradenton (Single-A)", 21)]


def plain_name(s):
    """The NHL sends some European club names with their accents garbled; put them back."""
    try:
        return s.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        try:
            return s.encode("latin-1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            return s


def _num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def _bat(st):
    return (_num(st.get("ops")) - .74) / .07, f"{st.get('ops')} OPS, {st.get('homeRuns', 0)} homers" + (f", {st['stolenBases']} steals" if st.get('stolenBases') else ""), st.get("plateAppearances") or 0


def _arm(st):
    ip = _num(st.get("inningsPitched"))
    k9 = (st.get("strikeOuts") or 0) * 9 / ip if ip else 0
    return ((k9 - 9) / 1.6 + (4.3 - _num(st.get("era"))) / 1.4) * .8, f"{st.get('era')} ERA, {st.get('strikeOuts', 0)} strikeouts in {st.get('inningsPitched')} innings", ip * 4


def pirates(get, now, pause=time.sleep):
    d = datetime.fromtimestamp(now, timezone.utc)
    season = d.year if d.month >= 5 else d.year - 1   # until May, last season says more
    draft, out = {}, {}
    for y in range(d.year - 4, d.year + 1):
        try:
            for p in [p for r in (get(f"{MLB}draft/{y}?teamId=134").get("drafts") or {}).get("rounds") or [] for p in r["picks"]]:
                if p.get("person", {}).get("id"):
                    draft[p["person"]["id"]] = (y, p["pickRound"], p.get("pickNumber"), p["person"], (p.get("school") or {}).get("name"))
        except Exception as e:
            if y < d.year:   # this year's draft may simply not exist yet
                raise e
        pause(0.3)
    how = lambda i: (f"Round {draft[i][1]}" if str(draft[i][1]).isdigit() else "Extra early pick") + f", No. {draft[i][2]} in {draft[i][0]}" if i in draft else ""
    page = lambda i: f"https://www.mlb.com/player/{i}"
    pros = get(f"{MLB}teams/134/roster?rosterType=40Man&hydrate=person(stats(type=season,season={season},group=[hitting,pitching]))")["roster"]
    since = f"{season}-01-01"
    for p in pros:
        q = p["person"]
        if not (q.get("mlbDebutDate") or "") >= since and not (q.get("mlbDebutDate") and q.get("currentAge", 99) <= 24):
            continue
        for g in q.get("stats") or []:
            sp = (g.get("splits") or [None])[0]
            arm = (g.get("group") or {}).get("displayName") == "pitching"
            if not sp or arm != (p["position"]["abbreviation"] == "P"):
                continue
            play, line, use = (_arm if arm else _bat)(sp["stat"])
            if use < 60:
                continue
            out[q["id"]] = {"n": q["fullName"], "pos": p["position"]["abbreviation"], "age": q["currentAge"], "here": 1, "at": "In Pittsburgh", "how": how(q["id"]), "line": f"{line}, {season}",
                            "u": page(q["id"]), "rank": round(play * min(1, use / 250) + 2 + (25 - q["currentAge"]) * .5 + _draft_points((draft.get(q["id"]) or [0] * 3)[2]) * .5, 2)}
    best = {}
    for team, sport, name, usual in FARM:
        for group, fn in (("hitting", _bat), ("pitching", _arm)):
            pause(0.3)
            j = get(f"{MLB}stats?stats=season&group={group}&teamId={team}&season={season}&sportId={sport}&playerPool=All&limit=100")
            for sp in (j.get("stats") or [{}])[0].get("splits") or []:
                i, st, pos = sp["player"]["id"], sp["stat"], (sp.get("position") or {}).get("abbreviation") or ""
                if i in out or (pos == "P") != (group == "pitching"):
                    continue
                play, line, use = fn(st)
                age = st.get("age") or 99
                if use < 100 or age > 25 or (i in best and best[i][0] > use):   # the stop where he played most
                    continue
                best[i] = (use, {"n": sp["player"]["fullName"], "pos": pos, "age": age, "here": 0, "at": name, "how": how(i), "line": f"{line}, {season}", "u": page(i),
                                 "rank": round(play * min(1, use / 250) + (usual - age) * .6 + _draft_points((draft.get(i) or [0] * 3)[2]) * .6, 2)})
    out.update({i: v for i, (_, v) in best.items()})
    # This summer's top picks have barely played, so their draft slot is the news.
    top = max((v[0] for v in draft.values()), default=0)
    for i, (y, rd, pick, person, school) in draft.items():
        if y == top and i not in out and (pick or 999) <= 60:
            out[i] = {"n": person["fullName"], "pos": (person.get("primaryPosition") or {}).get("abbreviation") or "", "age": person.get("currentAge"), "here": 0, "at": "Just drafted" + (f", from {school}" if school else ""),
                      "how": how(i), "line": "", "u": page(i), "rank": round(_draft_points(pick) * .9 + (21 - (person.get("currentAge") or 21)) * .4, 2)}
    return sorted(out.values(), key=lambda x: -x["rank"])[:40]


# ---- this day

def pens_season(j):
    """One past season as {MM-DD: [[year, opponent, us, them, home, 'P' for playoffs]]}."""
    out = {}
    for g in j.get("games") or []:
        if g.get("gameType") not in (2, 3) or g.get("gameState") not in ("OFF", "FINAL"):
            continue
        home = g["homeTeam"]["abbrev"] == "PIT"
        us, them = (g["homeTeam"], g["awayTeam"]) if home else (g["awayTeam"], g["homeTeam"])
        name = (them.get("commonName") or {}).get("default") or them["abbrev"]
        out.setdefault(g["gameDate"][5:], []).append([int(g["gameDate"][:4]), name, us["score"], them["score"], int(home)] + (["P"] if g["gameType"] == 3 else []))
    return out


def pens_history(get, now, old, pause=time.sleep, log=print):
    done = dict(old or {})
    d = datetime.fromtimestamp(now, timezone.utc)
    last = d.year - 1 if d.month >= 8 else d.year - 2   # the newest season that is over
    todo = [y for y in range(last, 1966, -1) if y != 2004 and str(y) not in done]
    for y in todo[:SEASONS_A_BUILD]:
        try:
            done[str(y)] = pens_season(get(f"{NHL}club-schedule-season/PIT/{y}{y + 1}"))
        except Exception as e:
            log(f"  sports: Penguins {y}: {type(e).__name__} {e}")
            break
        pause(0.5)
    return done


def this_day(gold, pens, now, days=9):
    """What each day from yesterday on holds, plus the next few dated moments after today."""
    start = datetime.fromtimestamp(now, timezone.utc) - timedelta(days=1)
    out = {}
    for i in range(days):
        k = (start + timedelta(days=i)).strftime("%m-%d")
        out[k] = {"m": [m for m in gold["moments"] if m[0][5:] == k], "s": gold["steelers"].get(k, []),
                  "p": [g for y in sorted(pens or {}) for g in pens[y].get(k, [])]}
    today = datetime.fromtimestamp(now, timezone.utc).strftime("%m-%d")
    after = sorted(gold["moments"], key=lambda m: (m[0][5:] <= today, m[0][5:]))[:8]
    return {"days": out, "next": after}


# ---- all together

def fetch(old, get, now=None, log=print, pause=time.sleep):
    now, old = now or time.time(), old or {}
    out = {}
    for name, make in (("steelers", steelers), ("penguins", penguins), ("pirates", pirates)):
        had = old.get(name)
        if had and now - had["at"] < HOURS * 3600:
            out[name] = had
            continue
        try:
            items = make(get, now, pause)
            if len(items) < MIN_PLAYERS:
                raise ValueError(f"only {len(items)} players")
            out[name] = {"items": items, "at": int(now)}
        except Exception as e:
            log(f"  sports: {name}: {type(e).__name__} {e}")
            if had:
                out[name] = had
    out["pens"] = pens_history(get, now, old.get("pens"), pause, log)
    return out


def headlines(name, arc):
    """The newest two headlines from the 30-day archive that name a player in full."""
    pat = re.compile(r"(?<!\w)" + re.escape(name).replace("'", "['’]") + r"(?!\w)", re.I)
    hits = sorted((a for a in arc if pat.search(a[1])), key=lambda a: -a[0])
    return [[a[1], a[2], a[3], a[0]] for a in hits[:2]]


def write(s, archive, out, now=None):
    now = now or time.time()
    with open(os.path.join(HERE, "blackgold.json"), encoding="utf-8") as f:
        gold = json.load(f)
    arc = [a for a in (archive or {}).values()]
    j = {"teams": {}}
    for t in ("steelers", "penguins", "pirates"):
        if s.get(t):
            j["teams"][t] = {"at": s[t]["at"], "items": [dict(p, h=h) if (h := headlines(p["n"], arc)) else p for p in s[t]["items"]]}
    j.update(this_day(gold, s.get("pens"), now))
    j["seasons"] = len(s.get("pens") or {})
    with open(os.path.join(out, "data", "sports.json"), "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))
    return j


def say(j):
    part = [f"{t} {len(v['items'])} (top: {', '.join(p['n'] for p in v['items'][:3])}; {sum('h' in p for p in v['items'])} in the news)" for t, v in j["teams"].items()]
    return f"Sports Desk: {'; '.join(part) or 'no players'}; Penguins history {j['seasons']} seasons"
