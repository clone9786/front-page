"""The Kitchen Table: what things cost, the scams going around, and where the trout truck went. Read at build time, free, no keys.

  gas       AAA's daily average for each city (four state pages a day, ten seconds apart as their robots.txt asks)
  rent      Zillow's observed rent index, what a typical new lease costs in each metro
  prices    the Bureau of Labor Statistics: average grocery prices, plus inflation and unemployment
  parity    the Bureau of Economic Analysis's price levels by metro, through the St. Louis Fed (100 = the US average)
  scams     the FTC's consumer alerts and the Pennsylvania Attorney General's warnings
  trout     the Fish and Boat Commission's stocking list for the counties around Pittsburgh

Gas is kept day by day in cache.json, so it becomes our own Pittsburgh price record: nobody publishes that history for free.
The things that don't change (planting dates, the economic calendar, exercises) are in almanac.json.
"""
import csv
import html
import io
import json
import os
import re
import time
import urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
# name, AAA state and city, Zillow metro, the Fed's metro number, a college town?
CITIES = [("Pittsburgh", "PA", "Pittsburgh", "Pittsburgh, PA", "38300", 0), ("Columbus", "OH", "Columbus", "Columbus, OH", "18140", 0),
          ("Cleveland", "OH", "Cleveland-Lorain-Elyria", "Cleveland, OH", None, 0), ("Cincinnati", "OH", "Cincinnati (OH only)", "Cincinnati, OH", "17140", 0),
          ("Baltimore", "MD", "Baltimore", "Baltimore, MD", "12580", 0), ("State College", "PA", "State College", "State College, PA", "44300", 1),
          ("Morgantown", "WV", "Morgantown", "Morgantown, WV", "34060", 1), ("Athens", None, None, "Athens, OH", None, 1)]
ITEMS = [("708111", "Eggs", "a dozen"), ("709112", "Milk", "a gallon"), ("702111", "White bread", "a pound"), ("703112", "Ground beef", "a pound"), ("717311", "Coffee", "a pound"),
         ("FF1101", "Chicken breast", "a pound"), ("704111", "Bacon", "a pound"), ("FS1101", "Butter", "a pound"), ("711211", "Bananas", "a pound"), ("720111", "Beer at the store", "16 ounces")]
COUNTIES = ["Allegheny", "Armstrong", "Beaver", "Butler", "Fayette", "Lawrence", "Washington", "Westmoreland"]


def _day(now, off=0):
    return (datetime.fromtimestamp(now, ET) + timedelta(days=off)).strftime("%Y-%m-%d")


def text(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(t or "")))).strip()


def gas(get_text, old, now, pause):
    """{city: {p price, w week ago, m month ago, y year ago}} and our own daily record, h = {city: [[day, price], ...]}."""
    pages, items, hist = {}, {}, {k: list(v) for k, v in (old or {}).get("h", {}).items()}
    for st in ("PA", "OH", "MD", "WV"):
        if pages:
            pause(10)
        pages[st] = get_text(f"https://gasprices.aaa.com/?state={st}")
    m = re.search(r"Price as of\s*(\d+)/(\d+)/(\d+)", pages["PA"])
    day = f"20{m[3]}-{int(m[1]):02d}-{int(m[2]):02d}" if m else _day(now)
    for name, st, city, *_ in CITIES:
        if not st:
            continue
        block = re.search(r"<h3[^>]*>\s*" + re.escape(city) + r"\s*</h3>(.*?)</table>", pages[st], re.S)
        rows = dict(re.findall(r"<td>\s*(Current|Week Ago|Month Ago|Year Ago) Avg\.\s*</td>\s*<td>\s*\$([\d.]+)", block[1])) if block else {}
        if not rows.get("Current"):
            continue
        items[name] = {k: round(float(rows[r]), 3) for k, r in (("p", "Current"), ("w", "Week Ago"), ("m", "Month Ago"), ("y", "Year Ago")) if r in rows}
        h = [x for x in hist.get(name, []) if x[0] != day] + [[day, items[name]["p"]]]
        hist[name] = sorted(h)[-1100:]
    return {"items": items, "day": day, "h": hist} if items else None


def rent(get_text):
    rows = csv.reader(io.StringIO(get_text("https://files.zillowstatic.com/research/public_csvs/zori/Metro_zori_uc_sfrcondomfr_sm_month.csv")))
    head = next(rows)
    want, out = {c[3]: c[0] for c in CITIES}, {}
    for r in rows:
        if r[2] in want and r[-1]:
            v = lambda i: round(float(r[i])) if len(r) >= -i and r[i] and head[i][:2] == "20" else None  # noqa: E731
            out[want[r[2]]] = {"p": v(-1), "y": v(-13), "f": v(-61)}
    return {"items": out, "month": head[-1][:7]} if out else None


def bls(post, now):
    y = int(_day(now)[:4])
    ids = {f"APU0000{c}": (n, u) for c, n, u in ITEMS}
    r = post("https://api.bls.gov/publicAPI/v2/timeseries/data/", {"seriesid": list(ids) + ["CUUR0000SA0", "LNS14000000"], "startyear": str(y - 2), "endyear": str(y)})
    data = {s["seriesID"]: [(d["year"] + "-" + d["period"][1:], float(d["value"])) for d in s["data"] if re.fullmatch(r"[\d.]+", d["value"]) and d["period"] < "M13"] for s in r["Results"]["series"]}

    def ago(sid):   # newest value, its month, and the same month a year before
        s = data.get(sid) or []
        if not s:
            return None
        last = f"{int(s[0][0][:4]) - 1}{s[0][0][4:]}"
        return s[0][1], s[0][0], dict(s).get(last)
    items = []
    for sid, (n, unit) in ids.items():
        a = ago(sid)
        if a:
            items.append({"n": n, "per": unit, "p": round(a[0], 2), "m": a[1], "y": round(a[2], 2) if a[2] else None})
    out = {"items": items}
    c, u = ago("CUUR0000SA0"), ago("LNS14000000")
    if c and c[2]:
        out["cpi"] = [round((c[0] / c[2] - 1) * 100, 1), c[1]]
    if u:
        out["jobless"] = [u[0], u[1]]
    return out if items else None


def parity(get_text, pause):
    out = {}
    for name, _, _, _, fed, _ in CITIES:
        for key, kind in (("all", "RPPALL"), ("goods", "RPPGOOD")):
            if fed:
                last = get_text(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={kind}{fed}").strip().split("\n")[-1].split(",")
                out.setdefault(name, {"year": last[0][:4]})[key] = round(float(last[1]), 1)
                pause(1)
    return {"items": out} if out else None


WARNS = re.compile(r"\b(warns|alerts?|tips|beware|cautious|stop and think|offers)\b", re.I)
SCAMMY = re.compile(r"scam|phish|impost|impersonat|fraud|fake|pretend|robocall|steer clear|bogus|spoof|may not be what|thie(f|ves)|trick", re.I)


def short(x, n=300):
    """The first whole sentences that fit; if even one doesn't, the text up to a whole word."""
    if x.endswith("…"):  # the site's own excerpt was cut off mid-sentence
        done = re.match(r"(.{60,}[.!?][”\"’]?)\s", x)
        return done.group(1) if done and len(done.group(1)) <= n else x if len(x) <= n else x[:n].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"
    if len(x) <= n:
        return x
    done = re.match(r"(.{60,}[.!?][”\"’]?)\s", x[:n + 1])
    return done.group(1) if done else x[:n].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def scams(get, get_text, now, log):
    out = []
    try:
        for b in re.findall(r"<item>(.*?)</item>", get_text("https://consumer.ftc.gov/blog/gd-rss.xml"), re.S):
            f = lambda t: text((re.search(rf"<{t}[^>]*>(.*?)</{t}>", b, re.S) or ["", ""])[1])  # noqa: E731
            d = datetime.strptime(f("pubDate").split("|")[0].strip(), "%B %d, %Y")
            x = re.sub(r"\s*Read more >?$", "", re.sub(r"^By .{0,60}?(Staff|Commission|FTC|Specialist|Director|Attorney)\s*", "", f("description")))
            if SCAMMY.search(f("title") + " " + x):
                out.append({"t": f("title"), "u": f("link"), "d": d.strftime("%Y-%m-%d"), "x": short(x), "s": "FTC"})
    except Exception as e:
        log(f"  kitchen: FTC alerts: {type(e).__name__} {e}")
    try:
        for p in get("https://www.attorneygeneral.gov/wp-json/wp/v2/posts?per_page=60&search=scam&_fields=date,link,title,excerpt"):
            t = text(p["title"]["rendered"])
            if p["date"][:10] >= _day(now, -240) and WARNS.search(t) and SCAMMY.search(t):
                x = re.sub(r"\s*\[(…|\.\.\.)\]$", "…", re.sub(r"^[A-Z .]{4,30}\s[–-]+\s", "", text(p["excerpt"]["rendered"])))
                out.append({"t": re.sub(r"^(Attorney General|AG) Sunday (Warns|Alerts) Pennsylvanians (of|to|about) (an? )?|^(Attorney General|AG) Sunday: ", "", t)[:160], "u": p["link"], "d": p["date"][:10], "x": short(x), "s": "Pa. Attorney General", "pa": 1})
    except Exception as e:
        log(f"  kitchen: Attorney General: {type(e).__name__} {e}")
    for i in out:
        i["t"] = i["t"][:1].upper() + i["t"][1:]
    out.sort(key=lambda i: i["d"], reverse=True)
    pa, us = [i for i in out if i.get("pa")][:5], [i for i in out if not i.get("pa")][:6]
    return {"items": sorted(pa + us, key=lambda i: i["d"], reverse=True)} if out else None


def trout(get, post_text, now, pause):
    lo, hi = get("https://fbweb.pa.gov/TroutStocking/Home/GetDates")
    seen, out = set(), []
    for c in COUNTIES:
        page = post_text("https://fbweb.pa.gov/TroutStocking/Home/Secondpage", {"County": c, "StartDate": lo, "EndDate": hi, "PageNumber": "", "Water": "", "Season": ""})
        for raw in re.findall(r'data-mapatt="([^"]+)"', page):
            f = html.unescape(raw).split("|")
            if len(f) > 13 and re.fullmatch(r"\d{4}-\d\d-\d\d", f[5]) and (f[0], f[2], f[5]) not in seen:
                seen.add((f[0], f[2], f[5]))
                h = re.match(r"(\d\d):(\d\d)", f[12])
                out.append({"w": f[0], "c": f[1] or c, "a": f[3], "b": f[4], "d": f[5], "meet": f[11], "at": f"{(int(h[1]) - 1) % 12 + 1}:{h[2]} {'AM' if int(h[1]) < 12 else 'PM'}" if h else "", "r": f[14] if len(f) > 14 else ""})
        pause(1)
    today = _day(now)
    ahead, past = sorted((i for i in out if i["d"] >= today), key=lambda i: i["d"]), sorted((i for i in out if i["d"] < today), key=lambda i: i["d"], reverse=True)
    return {"items": ahead[:60] + past[:12], "from": lo, "to": hi}


def poster(ua):
    """POST json, get text back: the two sources that need it."""
    def post(url, body):
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"User-Agent": ua, "Content-Type": "application/json; charset=utf-8", "Accept": "*/*"})
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.read().decode("utf-8", "replace")
    return post


def fetch(old, get, get_text, post, now=None, log=print, pause=time.sleep):
    now, old = now or time.time(), old or {}
    jobs = {"gas": (20, lambda: gas(get_text, old.get("gas"), now, pause)), "rent": (72, lambda: rent(get_text)), "prices": (20, lambda: bls(lambda u, b: json.loads(post(u, b)), now)),
            "parity": (24 * 14, lambda: parity(get_text, pause)), "scams": (6, lambda: scams(get, get_text, now, log)), "trout": (20, lambda: trout(get, post, now, pause))}
    out = {}
    for name, (hours, make) in jobs.items():
        had = old.get(name)
        if had and now - had["at"] < hours * 3600 - 600:
            out[name] = had
            continue
        try:
            v = make()
            if not v:
                log(f"  kitchen: nothing for {name}")
            out[name] = dict(v, at=int(now)) if v else had
        except Exception as e:
            log(f"  kitchen: {name}: {type(e).__name__} {e}")
            out[name] = had
    return {k: v for k, v in out.items() if v}


def write(k, place, out):
    j = dict(k, place={x: place[x] for x in ("place", "lat", "lon") if x in (place or {})}, cities=[[c[0], c[5]] for c in CITIES])
    if j.get("gas"):   # the page needs our record thinned: every day for the last month, then one a week
        def thin(h):
            return [x for i, x in enumerate(reversed(h)) if i < 31 or i % 7 == 0][::-1]
        j["gas"] = dict(j["gas"], h={c: thin(h) for c, h in j["gas"]["h"].items() if c == "Pittsburgh"})
    with open(os.path.join(out, "data", "kitchen.json"), "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))


def say(k):
    it = lambda x: (k.get(x) or {}).get("items") or []  # noqa: E731
    g = (k.get("gas") or {})
    return (f"Kitchen Table: gas in {len(it('gas'))} cities (Pittsburgh {(it('gas') or {}).get('Pittsburgh', {}).get('p')}, {len(g.get('h', {}).get('Pittsburgh', []))} days on record), rent in {len(it('rent'))}, "
            f"{len(it('prices'))} grocery prices, inflation {(k.get('prices') or {}).get('cpi')}, price levels for {len(it('parity'))}, {len(it('scams'))} scam alerts, {len(it('trout'))} stockings to {(k.get('trout') or {}).get('to')}")
