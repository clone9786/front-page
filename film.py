"""The Movies tab, read at build time. All free, no keys.

  screens   what Row House Cinemas (Lawrenceville and Hollywood) is showing for the next eight days, from the pages
            it shows everyone. The big theaters (AMC, Cinemark, Phoenix) don't allow their times to be read by a
            program, so the tab links to each one's own showtimes page instead. Don't work around that.
  money     what's in theaters, with each film's gross next to its budget, from Wikipedia (which cites Box Office Mojo
            and The Numbers)
  awards    the season so far, from each award's Wikipedia page
  scripts   screenplays the studios release free for awards season, from Deadline's "Read the Screenplay" series

Each part keeps its last good copy and its own age, and a failure never sinks a build.
"""
import html
import json
import os
import re
import time
import urllib.parse
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
WIKI = "https://en.wikipedia.org/w/api.php?"
ROW = "https://rowhousecinemas.com/"
DAYS = 8


def text(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()


def key(t):
    return re.sub(r"[\W_]+", "", (t or "").lower())


# ------------------------------------------------------------------ Row House
def row_day(page):
    """[(film, link, [series], [times])] from one theater's page for one day."""
    page = page.split('id="now-playing"', 1)[-1]
    out = []
    for block in re.split(r'<div class="show"', page)[1:]:
        m = re.search(r'<a href="(https://rowhousecinemas\.com/[^"]+/movies/[^"]+)"[^>]*>\s*<h2>(.*?)</h2>', block, re.S)
        block = block.split("</ol>", 1)[0]   # what comes after a film's times isn't about that film
        times = re.findall(r'class="showtime"[^>]*>\s*(\d{1,2}:\d\d [ap]m)', block)
        if m and times:
            series = [text(s) for s in re.findall(r'/film-series/[^"]+"[^>]*>(.*?)</a>', block, re.S)]
            out.append((text(m[2]), m[1], [s for s in series if s], times))
    return out


def screens(get_text, now, pause=1.0):
    d0, films = datetime.fromtimestamp(now, ET), {}
    for house in ("lawrenceville", "hollywood"):
        for n in range(DAYS):
            day = (d0 + timedelta(days=n)).strftime("%Y-%m-%d")
            for t, u, series, times in row_day(get_text(f"{ROW}{house}/{day}")):
                f = films.setdefault((house, u), {"t": t, "u": u, "h": house.capitalize(), "s": [s for s in series if s != "New Releases"], "new": "New Releases" in series, "d": []})
                f["d"].append([day, times])
            time.sleep(pause)
    return {"items": list(films.values())}


# ------------------------------------------------------------------ Wikipedia
def pages(get, titles, lead=False):
    """{title asked for: wikitext}. Fifty pages to a request; missing pages are left out."""
    out = {}
    for i in range(0, len(titles), 50):
        q = {"action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "revisions", "rvprop": "content", "rvslots": "main", "titles": "|".join(titles[i:i + 50])}
        if lead:
            q["rvsection"] = 0
        j = get(WIKI + urllib.parse.urlencode(q)).get("query") or {}
        hop = {}
        for r in (j.get("normalized") or []) + (j.get("redirects") or []):
            hop[r["from"]] = r["to"]
        got = {p["title"]: p["revisions"][0]["slots"]["main"]["content"] for p in j.get("pages") or [] if p.get("revisions")}
        for t in titles[i:i + 50]:
            x = t
            for _ in range(3):
                x = hop.get(x, x)
            if x in got:
                out[t] = got[x]
    return out


def bare(w):
    """Wikitext without references and comments, with italics always outside a link."""
    w = re.sub(r"<!--.*?-->", "", w or "", flags=re.S)
    w = re.sub(r"<ref[^>]*/>|<ref.*?</ref>", "", w, flags=re.S)
    return re.sub(r"\[\[([^\]|]+)\|('{2,5})([^\]']*(?:'[^\]']+)*)'{2,5}\]\]", r"\2[[\1|\3]]\2", w)


def film_in(line):
    """(name, Wikipedia page) of the film a line names: the title in italics."""
    m = re.search(r"(?<!')(?:'{5}|'{2})\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", line)
    if m:
        return (m[2] or m[1]).strip("' "), m[1].strip()
    m = re.search(r"(?<!')(?:'{5}|'{2})([^'\[{][^\[{]*?)''", line)
    return (m[1].strip(), "") if m else None


def field(w, name):
    m = re.search(r"^\s*\|\s*" + name + r"\s*=[ \t]*(.*?)(?=^\s*\|\s*[\w ]+=|^\s*\}\}\s*$)", w, re.S | re.M)
    return m[1].strip() if m else ""


def dollars(s):
    """'$400–500&nbsp;million' -> (400000000, 500000000). None when there's no dollar figure."""
    s = html.unescape(re.sub(r"\{\{(?:nbsp|nbs)\}\}", " ", s or "")).replace("\xa0", " ").replace(",", "")
    m = re.search(r"\$\s*([\d.]+)(?:\s*(million|billion))?(?:\s*(?:–|-|to)\s*\$?\s*([\d.]+))?\s*(million|billion)?", s)
    if not m:
        return None
    size = {"million": 1e6, "billion": 1e9, None: 1}
    try:
        hi_unit = size[m[4] or m[2]]
        lo = float(m[1]) * (size[m[2]] if m[2] else hi_unit)
        return round(lo), round(float(m[3]) * hi_unit) if m[3] else round(lo)
    except ValueError:
        return None


def us_date(s):
    """The US release day in {{Film date|2026|12|01|Washington, D.C.|2026|12|11|United States}}."""
    m = re.search(r"\{\{\s*film date\s*\|(.*?)\}\}", re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s or ""), re.S | re.I)
    if not m:
        return ""
    got, cur = [], []
    for p in [x.strip() for x in m[1].split("|") if "=" not in x] + ["2000"]:
        if re.fullmatch(r"(19|20)\d\d", p) and len(cur) != 1:
            if len(cur) >= 3:
                got.append(cur)
            cur = [p]
        elif cur:
            cur.append(p)
    days = []
    for g in got:
        if g[1].isdigit() and g[2].isdigit():
            days.append((f"{g[0]}-{int(g[1]):02d}-{int(g[2]):02d}", " ".join(g[3:])))
    us = [d for d, where in days if re.search(r"united states|north america|\bU\.?S\b", where, re.I)]
    return us[-1] if us else days[-1][0] if days else ""


def recent_titles(w, now):
    """Pages of the American films released this quarter and last, from the year's list."""
    qs = [("January", 1), ("April", 4), ("July", 7), ("October", 10)]
    marks = [(m.start(), next(n for q, n in qs if q == m[1])) for m in re.finditer(r"^==+[^=\n]*?(January|April|July|October)[^=\n]*==+\s*$", w, re.M)]
    d = datetime.fromtimestamp(now, ET)
    year = int((re.search(r"released in \[*(20\d\d)|scheduled for release in \[*(20\d\d)", w) or [0, d.year])[1] or d.year)
    want = {(d.year, (d.month - 1) // 3 * 3 + 1)}
    b = d - timedelta(days=75)
    want.add((b.year, (b.month - 1) // 3 * 3 + 1))
    out = []
    for i, (at, q) in enumerate(marks):
        if (year, q) in want:
            part = w[at:marks[i + 1][0] if i + 1 < len(marks) else len(w)]
            out += [m[1].strip() for m in re.finditer(r"^\|[^\n]*?''\[\[([^\]|]+)(?:\|[^\]]*)?\]\]''", part, re.M)]
    return list(dict.fromkeys(out))


def tops(page):
    """The weekend's number one, week by week, from the rendered table: [[weekend, film, gross]]."""
    out, film = [], ""
    for tr in re.findall(r"<tr.*?</tr>", page, re.S):
        cells = re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", re.sub(r"<sup.*?</sup>", "", tr, flags=re.S), re.S)
        flat = [text(c) for c in cells]
        day = next((c for c in flat if re.fullmatch(r"[A-Z][a-z]+ \d{1,2}, 20\d\d", c)), None)
        gross = next((c for c in flat if re.match(r"\$[\d,]{6,}", c)), None)
        if not day or not gross:
            continue
        i = flat.index(day)
        if i + 1 < len(flat) and not flat[i + 1].startswith("$"):
            film = flat[i + 1]
        out.append([datetime.strptime(day, "%B %d, %Y").strftime("%Y-%m-%d"), film, int(re.sub(r"\D", "", re.match(r"\$[\d,]+", gross)[0]))])
    return out


def money(get, now, old=None):
    d = datetime.fromtimestamp(now, ET)
    today, lo, hi = d.strftime("%Y-%m-%d"), (d - timedelta(days=75)).strftime("%Y-%m-%d"), (d + timedelta(days=21)).strftime("%Y-%m-%d")
    years = sorted({d.year, (d - timedelta(days=75)).year})
    lists = pages(get, [f"List of American films of {y}" for y in years])
    titles = [t for w in lists.values() for t in recent_titles(bare(w), now)][:200]
    hist = {k: {x: g for x, g in v.items() if x >= (d - timedelta(days=9)).strftime("%Y-%m-%d")} for k, v in ((old or {}).get("hist") or {}).items()}
    out, soon = [], []
    for t, w in pages(get, titles, lead=True).items():
        w = bare(w)
        day, gross, budget = us_date(field(w, "released")), dollars(field(w, "gross")), dollars(field(w, "budget"))
        name = re.sub(r" \((?:\d{4} )?(?:American )?film\)$", "", t)
        u = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_"), safe="():,!'")
        if today < day <= hi:
            soon.append({"t": name, "u": u, "day": day})
        if not (gross and lo <= day <= today):
            continue
        hist.setdefault(name, {})[today] = gross[1]
        was = [g for x, g in sorted(hist[name].items()) if x <= (d - timedelta(days=6)).strftime("%Y-%m-%d")]
        out.append(dict({"t": name, "u": u, "day": day, "g": gross[1]}, **({"b": list(budget)} if budget else {}), **({"wk": gross[1] - was[-1]} if was and gross[1] > was[-1] else {})))
    if not out:
        return None
    first = []
    for y in years:
        q = {"action": "parse", "format": "json", "formatversion": 2, "redirects": 1, "prop": "text", "page": f"List of {y} box office number-one films in the United States"}
        try:
            first += tops((get(WIKI + urllib.parse.urlencode(q)).get("parse") or {}).get("text") or "")
        except Exception:  # the films are the point; the weekly number one is a bonus
            pass
    first = sorted(x for x in first if x[0] <= today)[-5:]
    return {"items": sorted(out, key=lambda x: -x["g"])[:16], "soon": sorted(soon, key=lambda x: x["day"])[:14], "first": first, "hist": {k: v for k, v in hist.items() if v}}


# ------------------------------------------------------------------ awards
def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


# (short name, full name, critics' group?, possible Wikipedia pages for films of year y), in the order they're given out
SHOWS = [
    ("NYFCC", "New York Film Critics Circle", True, lambda y: [f"{ordinal(y - 1934)} New York Film Critics Circle Awards", f"{y} New York Film Critics Circle Awards"]),
    ("Gothams", "Gotham Awards", False, lambda y: [f"Gotham Independent Film Awards {y}", f"Gotham Film Awards {y}"]),
    ("NBR", "National Board of Review", True, lambda y: [f"National Board of Review Awards {y}"]),
    ("LAFCA", "Los Angeles Film Critics", True, lambda y: [f"{y} Los Angeles Film Critics Association Awards"]),
    ("Boston", "Boston Society of Film Critics", True, lambda y: [f"Boston Society of Film Critics Awards {y}"]),
    ("Critics", "Critics' Choice Awards", False, lambda y: [f"{ordinal(y - 1994)} Critics' Choice Awards"]),
    ("Globes", "Golden Globes", False, lambda y: [f"{ordinal(y - 1942)} Golden Globe Awards", f"{ordinal(y - 1942)} Golden Globes"]),
    ("Actors", "Actor Awards (SAG)", False, lambda y: [f"{ordinal(y - 1993)} Actor Awards", f"{ordinal(y - 1993)} Screen Actors Guild Awards"]),
    ("Directors", "Directors Guild", False, lambda y: [f"{ordinal(y - 1947)} Directors Guild of America Awards"]),
    ("Producers", "Producers Guild", False, lambda y: [f"{ordinal(y - 1988)} Producers Guild of America Awards"]),
    ("BAFTA", "BAFTA Film Awards", False, lambda y: [f"{ordinal(y - 1946)} British Academy Film Awards"]),
    ("Spirits", "Independent Spirit Awards", False, lambda y: [f"{ordinal(y - 1984)} Independent Spirit Awards"]),
    ("Writers", "Writers Guild", False, lambda y: [f"{ordinal(y - 1947)} Writers Guild of America Awards"]),
    ("Oscars", "Academy Awards", False, lambda y: [f"{ordinal(y - 1927)} Academy Awards"]),
]
PICTURE = re.compile(r"^(best (motion )?(picture|film|feature)( – (drama|musical or comedy))?|outstanding (producer of )?theatrical motion pictures?|outstanding performance by (a|the) (cast|ensemble) in a (theatrical )?motion picture)$", re.I)
DIRECTOR = re.compile(r"^(best (director|directing|direction)( [–-] (motion picture|film))?|outstanding directing [–-] feature film|(outstanding directorial achievement in )?(theatrical )?feature film)$", re.I)
SCRIPT = re.compile(r"^(best )?((original|adapted) )?(screenplay|writing \((original|adapted) screenplay\))( [–-] motion picture)?$|^best writing[, ]*\(?(original|adapted) screenplay\)?$", re.I)


def category(label):
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", label)
    s = re.sub(r"\s+", " ", re.sub(r"'{2,}|\{\{.*?\}\}|<[^>]+>", " ", s)).replace(" - ", " – ").strip(" :")
    return "p" if PICTURE.match(s) else "d" if DIRECTOR.match(s) else "s" if SCRIPT.match(s) else ""


def read_award(w, critics):
    """{film: [page, {"p"|"d"|"s": 1 nominated, 2 won}]} from one award's page."""
    w, out = bare(w), {}

    def mark(line, cat, won):
        f = film_in(line)
        if f and cat:
            e = out.setdefault(key(f[0]), [f[0], f[1], {}])
            e[2][cat] = max(e[2].get(cat, 0), 2 if won else 1)
    cat, heads = "", []
    for line in w.split("\n"):
        if re.match(r"==+[^=]", line):
            cat = "p" if critics and re.search(r"top (10|ten) films", line, re.I) else ""
            top10 = bool(cat)
            continue
        m = re.search(r"\{\{\s*award category\s*\|[^|]*\|(.*)\}\}", line, re.I)
        if m:
            cat, top10 = category(m[1]), False
            continue
        if line.startswith("{|"):
            heads = []
        if line.startswith("!"):
            heads += [category(re.sub(r"^!?[^\[\]|]*\|(?!\|)", "", x) if "|" in x.split("[[")[0] else x.lstrip("! ")) for x in re.split(r"!!|(?<=.)\n!", line)]
            cat = ""
            continue
        if line.startswith("|") and not line.startswith(("|-", "|}", "|+")) and heads:
            cat, top10 = heads.pop(0), False
        if critics:
            m = re.match(r"[*:;]*\s*'''\s*(.*?)\s*:?\s*'''\s*:?\s*$", line)
            if m and not film_in(line):
                cat, top10 = category(m[1]), False
                continue
        if re.match(r"\s*\*", line) and cat:
            if critics:
                if not re.search(r"runners?[- ]up", line, re.I):
                    mark(line, cat, not top10)
            else:
                mark(line, cat, bool(re.search(r"'{3}", line)))
    if critics and not any(e[2].get("p") == 2 for e in out.values()):   # the box at the top names the winner
        m = re.search(r"award1_winner\s*=([^\n]+)|Best (?:Film|Picture):?\s*<br\s*/?>\s*([^\n]*\n?[^\n]*)", w)
        if m:
            mark(m[1] or m[2], "p", True)
    return out


def awards(get, now):
    d = datetime.fromtimestamp(now, ET)
    y = d.year if d.month >= 9 else d.year - 1
    got = pages(get, [t for s in SHOWS for t in s[3](y)])
    shows, films = [], {}
    for short, full, critics, names in SHOWS:
        page = next((t for t in names(y) if t in got), None)
        w = got.get(page, "")
        m = re.search(r"\|\s*date\s*=\s*(?:\{\{start date\|)?\s*([A-Z][a-z]+ \d{1,2}, 20\d\d|20\d\d\|\d+\|\d+)", w)
        day = ""
        if m:
            day = "%04d-%02d-%02d" % tuple(map(int, m[1].split("|"))) if "|" in m[1] else datetime.strptime(m[1], "%B %d, %Y").strftime("%Y-%m-%d")
        marks = read_award(w, critics) if w else {}
        won = any(v == 2 for e in marks.values() for v in e[2].values())
        shows.append({"n": short, "full": full, "day": day, "u": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(page.replace(" ", "_"), safe="'") if page else "", "s": 2 if won else 1 if marks else 0})
        for k, (t, u, c) in marks.items():
            f = films.setdefault(k, {"t": t, "u": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(u.replace(" ", "_"), safe="():,!'") if u else "", "a": {}})
            f["a"][short] = c
    if not films:
        return None
    worth = {"p": (1, 3), "d": (0.5, 1.5), "s": (0.5, 1.5)}
    score = lambda f: sum(worth[c][v - 1] for a in f["a"].values() for c, v in a.items())
    return {"year": y, "shows": shows, "items": sorted(films.values(), key=lambda f: (-score(f), f["t"]))[:40]}


# ------------------------------------------------------------------ scripts
def scripts(get_text, now, old=None):
    had = {s["u"]: s for s in (old or {}).get("items") or []}
    for n in range(1, 2 if len(had) > 30 else 6):
        try:
            x = get_text("https://deadline.com/tag/read-the-screenplay/feed/" + (f"?paged={n}" if n > 1 else ""))
        except Exception:
            if n == 1:
                raise
            break
        for it in re.findall(r"<item>.*?</item>", x, re.S):
            g = lambda tag: text(re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", (re.search(rf"<{tag}>(.*?)</{tag}>", it, re.S) or ["", ""])[1], flags=re.S))
            t, u = g("title"), g("link")
            m = re.search(r"‘(.+?)’(?=[^\w]|$)", t)
            if m and re.search(r"screenplay|script", t, re.I) and u.startswith("https://deadline.com/"):
                rest = re.sub(r"^\W*(read the (screenplay|script)s?|script)\W*", "", t.split("’", 1)[1].strip(" :,"), flags=re.I)
                had[u] = {"t": m[1], "u": u, "h": rest[:1].upper() + rest[1:], "ts": int(parsedate_to_datetime(g("pubDate")).timestamp())}
    items = sorted((s for s in had.values() if now - s["ts"] < 550 * 86400), key=lambda s: -s["ts"])[:160]
    return {"items": items} if items else None


# ------------------------------------------------------------------ all of it
def fetch(old, get, get_text, now=None, log=print):
    now, old = now or time.time(), old or {}
    jobs = {"screens": (8, lambda: screens(get_text, now)), "money": (8, lambda: money(get, now, old.get("money"))),
            "awards": (8, lambda: awards(get, now)), "scripts": (8, lambda: scripts(get_text, now, old.get("scripts")))}
    out = {}
    for name, (hours, make) in jobs.items():
        had = old.get(name)
        if had and now - had["at"] < hours * 3600 - 600:
            out[name] = had
            continue
        try:
            v = make()
            out[name] = dict(v, at=int(now)) if v else had
            if not v:
                log(f"  film: nothing for {name}")
        except Exception as e:
            log(f"  film: {name}: {type(e).__name__} {e}")
            out[name] = had
    return {k: v for k, v in out.items() if v}


def write(f, town, out):
    """data/film.json. The Harris Theater's films come from Around Town's calendars."""
    j = {k: {x: y for x, y in v.items() if x != "hist"} for k, v in f.items()}
    j["harris"] = [e for e in ((town or {}).get("events") or {}).get("items") or [] if e.get("k") == "Film"][:20]
    with open(os.path.join(out, "data", "film.json"), "w", encoding="utf-8") as fh:
        json.dump(j, fh, ensure_ascii=False, separators=(",", ":"))


def say(f):
    n = lambda k: len((f.get(k) or {}).get("items") or [])
    a = f.get("awards") or {}
    return (f"Movies: {n('screens')} films at Row House, {n('money')} in theaters (top: {((f.get('money') or {}).get('items') or [{}])[0].get('t')}), number one {((f.get('money') or {}).get('first') or [['', '']])[-1][1]}, "
            f"awards {a.get('year')}: {sum(s['s'] > 0 for s in a.get('shows') or [])} of {len(a.get('shows') or [])} shows, leader {(a.get('items') or [{}])[0].get('t')}; {n('scripts')} screenplays")
