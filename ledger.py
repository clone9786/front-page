"""Diamond Ledger forecasts for upcoming games, matched to Front Page stories.

Diamond Ledger is b's own sports forecast site (clone9786/diamond-ledger). Its
public Pages build publishes one JSON file per league under data/. This module
reads those files at build time, keeps only the next few days of games in a
small form, and finds stories whose headline names both teams of a game.

Nothing here writes to the Ledger; it is a read-only client of public files.
"""
import json
import re
import time
from datetime import datetime

SPORTS = {  # sport key -> (Ledger data file, Ledger page)
    "nfl": ("nfl.json", "nfl.html"),
    "cfb": ("college-football.json", "football.html"),
    "nba": ("nba.json", "nba.html"),
    "nhl": ("nhl.json", "nhl.html"),
    "cbb": ("cbb.json", "cbb.html"),
}
LABEL = {"nfl": "NFL", "cfb": "College football", "nba": "NBA", "nhl": "NHL", "cbb": "College basketball"}
COLLEGE = ("cfb", "cbb")

# City and school words that name more than one team. Nicknames stay: a story only
# matches when it names both teams of one game in the same sport, so "Heat" and
# "Thunder" are safe enough.
WEAK = {"state", "city", "new", "york", "los", "angeles", "san", "bay", "tampa", "golden", "st", "the",
        "university", "college", "north", "south", "east", "west", "central", "texas", "florida",
        "carolina", "ohio", "michigan", "washington", "virginia", "georgia", "miami", "kansas", "arizona"}

# Short names headlines use that aren't part of the team's full name.
EXTRA = {"Pittsburgh Panthers": {"pitt"}, "Penn State Nittany Lions": {"psu"},
         "Philadelphia 76ers": {"sixers"}, "Utah Mammoth": {"utah"}}


def _ts(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00")).timestamp()
    except (TypeError, ValueError):
        return None


def compact(sport, data, base, now=None, days=4, names=None):
    """The Ledger's games that haven't finished and start within `days`, in a small form.

    `url` is relative to the Ledger's base address, which goes out once in stories.json.
    """
    now = now or time.time()
    page = SPORTS[sport][1]
    out = []
    for g in data.get("games") or []:
        p = g.get("prediction") or {}
        t = _ts(g.get("start_time"))
        if g.get("completed") or not t or p.get("home_probability") is None:
            continue
        if t < now - 4 * 3600 or t > now + days * 86400:
            continue
        gid = str(g.get("game_pk") or "")
        nm = names or {}  # the college hoops file uses short school names ("Penn St"); map b's teams to full names
        out.append({
            "id": f"{sport}:{gid}", "sp": sport, "t": int(t), "h": nm.get(g.get("home"), g.get("home")), "a": nm.get(g.get("away"), g.get("away")),
            "hp": round(float(p["home_probability"]), 3),
            "hs": round(float(p.get("home_runs") or 0), 1), "as": round(float(p.get("away_runs") or 0), 1),
            "url": f"{page}?view=prices&game={gid}&market=moneyline&period=upcoming" if gid.isdigit() and sport != "cbb" else page,
        })
    out.sort(key=lambda g: g["t"])
    return out


def fetch(cfg, get_json, now=None):
    """All sports' upcoming games. Returns (games, errors). A failing sport is skipped."""
    lc = cfg.get("ledger") or {}
    if not lc.get("enabled", True) or not lc.get("base"):
        return [], []
    base = lc["base"].rstrip("/") + "/"
    games, errors = [], []
    for sport in lc.get("sports") or list(SPORTS):
        try:
            data = get_json(base + "data/" + SPORTS[sport][0])
            games += compact(sport, data, base, now, int(lc.get("days", 4)), (lc.get("short_names") or {}).get(sport))
        except Exception as e:  # the Ledger being down must never sink a Front Page build
            errors.append(f"Diamond Ledger {LABEL.get(sport, sport)}: {type(e).__name__}: {e}")
    games.sort(key=lambda g: g["t"])
    return games, errors


def aliases(team, sport):
    """Ways a headline names a team: its nickname, and for colleges, the school too."""
    words = (team or "").split()
    out = set()
    if not words:
        return out
    out.add(team.lower())
    out |= EXTRA.get(team, set())
    if sport in COLLEGE:
        # "Penn State Nittany Lions": the school is everything before the mascot.
        for k in (1, 2):
            if len(words) > k:
                out.add(" ".join(words[:-k]).lower())
        out.add(" ".join(words[-2:]).lower())
    else:
        out.add(words[-1].lower())
        if len(words) > 2:
            out.add(" ".join(words[-2:]).lower())
    return {a for a in out if a and a not in WEAK and len(a) > 2}


def _has(text, alias):
    return re.search(r"(?<![a-z0-9])" + re.escape(alias) + r"(?![a-z0-9])", text) is not None


def names(game, team_key, text):
    return any(_has(text, a) for a in aliases(game[team_key], game["sp"]))


def match(stories, games, board_sports):
    """Story key -> game id, for stories whose headline names both teams of one upcoming game.

    Only boards that map to a sport are searched, and only that sport's games, so
    "Panthers" on the Pitt board never lands on a Carolina Panthers game.
    """
    found = {}
    for s in stories:
        sports = {sp for b in s.get("boards") or [] for sp in board_sports.get(b, [])}
        if not sports:
            continue
        text = " " + (s.get("title") or "").lower() + " "
        named = {(g["sp"], t) for g in games if g["sp"] in sports for k, t in (("h", g["h"]), ("a", g["a"]))
                 if names(g, k, text)}
        # Exactly the two teams of one game: a round-up ("Bulls vs Magic, Cavaliers vs Heat") names more.
        hits = [g for g in games if g["sp"] in sports and named == {(g["sp"], g["h"]), (g["sp"], g["a"])}]
        if len(hits) == 1:
            found[s["key"]] = hits[0]["id"]
    return found


def team_games(games, team):
    return [g for g in games if team in (g["h"], g["a"])]
