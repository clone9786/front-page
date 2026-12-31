"""Bus and T times for Around Town's commute card (bus.js).

Pittsburgh Regional Transit publishes its whole timetable as one zip (GTFS, the usual format for transit). This turns it
into one small file per line, so a phone reads only the lines it rides:

  data/bus/index.json   {routes: {id: [short name, long name, "bus"|"T"|"incline"]}, days: {"2026-12-31": [service, ...]}, odd: [dates], notice}
  data/bus/<id>.json    {stops: [[id, name, lat, lon]], dir: {"0": {h: [headsigns], s: [stop, ...]}},
                         pat: [[dir, headsign, [stop, ...]]], prof: [[minutes from the start, per stop]], trips: [[id, service, pat, prof, start minute]]}

The files are kept in transit/ (its own entry in the build's cache) and made again only when the agency posts a new timetable.
Nobody's stops or hours are in here: those stay in the reader's browser (localStorage.fpTown).
"""
import csv
import io
import json
import os
import re
import shutil
import time
import urllib.error
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timedelta

VERSION = 1       # raise it to have the files made again from the same timetable
ASK_EVERY = 12    # hours between asking whether there's a new timetable
KINDS = {"0": "T", "1": "T", "2": "T", "7": "incline"}
# The agency's data license asks for this notice, word for word, wherever its data is shown.
NOTICE = ("Reproduced with permission granted by Pittsburgh Regional Transit (PRT). The information has been provided by means of a nonexclusive, limited, and revocable license granted by PRT. "
          "PRT does not guarantee the accuracy, adequacy, completeness, or usefulness of any information. PRT provides this information \"as is\" without warranty of any kind, express or implied, "
          "including, but not limited to, warranties of merchantability or fitness for a particular purpose and assumes no responsibility for anyone's use of the information.")


def mins(t):
    """"25:10:30" (ten past one the next morning) -> 1510. Rounded down: a minute early at the stop beats a minute late."""
    h, m = t.split(":")[:2]
    return int(h) * 60 + int(m)


def nice(s):
    """"WOOD ST AT FIFTH AVE" -> "Wood St at Fifth Ave". The far-side and near-side marks at the end are for drivers."""
    s = re.sub(r"\s+(?:FS|NS)(?=$| \()", "", " ".join(s.split()))
    if s != s.upper():
        return s
    s = re.sub(r"[A-Za-z0-9']+", lambda m: m[0].lower() if re.match(r"\d", m[0]) or m[0] in ("AT", "AND", "OF", "THE", "TO") else m[0] if m[0] in ("T", "E", "W", "N", "S", "UPMC", "CCAC", "VA") else m[0].capitalize(), s)
    return re.sub(r"\b(Mc|O')([a-z])", lambda m: m[1] + m[2].upper(), s[:1].upper() + s[1:])


def heading(h):
    """"INBOUND-DOWNTOWN" -> "Inbound to Downtown"."""
    m = re.match(r"(INBOUND|OUTBOUND)\s*-\s*(.+)", h)
    return f"{m[1].capitalize()} to {nice(m[2])}" if m else nice(h)


def safe(rid):
    return re.sub(r"[^A-Za-z0-9_-]", "_", rid)


def in_order(pats):
    """One stop list for a direction out of its variants, the busiest first; a variant's extra stops go in after the one before them."""
    out = []
    for p in pats:
        at = -1
        for s in p:
            if s in out:
                at = out.index(s)
            else:
                at += 1
                out.insert(at, s)
    return out


def service_days(cal, exc, today):
    """{date: services running} from today on, and the dates that don't run their weekday's usual schedule (holidays)."""
    names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
    plus, minus = defaultdict(set), defaultdict(set)
    for r in exc:
        (plus if r["exception_type"] == "1" else minus)[r["date"]].add(r["service_id"])
    ends = [r["end_date"] for r in cal] + list(plus)
    days, usual, d = {}, defaultdict(Counter), today
    while ends and d.strftime("%Y%m%d") <= max(ends) and (d - today).days < 200:
        k, wd = d.strftime("%Y%m%d"), names[d.weekday()]
        base = {r["service_id"] for r in cal if r[wd] == "1" and r["start_date"] <= k <= r["end_date"]}
        run = (base | plus[k]) - minus[k]
        days[d.strftime("%Y-%m-%d")] = sorted(run)
        usual[d.weekday()][tuple(sorted(run))] += 1
        d += timedelta(days=1)
    normal = {wd: c.most_common(1)[0][0] for wd, c in usual.items()}
    return days, [k for k, v in days.items() if tuple(v) != normal[datetime.strptime(k, "%Y-%m-%d").weekday()]]


def convert(blob, out, today):
    """The agency's zip -> the files above, in the folder out. Returns the index."""
    z = zipfile.ZipFile(io.BytesIO(blob))
    have = {os.path.basename(n): n for n in z.namelist()}

    def rows(name):
        if name in have:
            with z.open(have[name]) as f:
                for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig", newline="")):
                    yield {k: (v or "").strip() for k, v in r.items() if k}
    days, odd = service_days(list(rows("calendar.txt")), list(rows("calendar_dates.txt")), today)
    live = {s for v in days.values() for s in v}
    stops = {r["stop_id"]: [r["stop_id"], nice(r["stop_name"]), round(float(r["stop_lat"] or 0), 5), round(float(r["stop_lon"] or 0), 5)] for r in rows("stops.txt")}
    routes = {r["route_id"]: [r.get("route_short_name") or r["route_id"], nice(r.get("route_long_name", "")), KINDS.get(r["route_type"], "bus")] for r in rows("routes.txt")}
    trips = {r["trip_id"]: r for r in rows("trips.txt") if r["service_id"] in live}
    calls = defaultdict(list)
    for r in rows("stop_times.txt"):
        t = r["departure_time"] or r["arrival_time"]
        if t and r["trip_id"] in trips:
            calls[r["trip_id"]].append((int(r["stop_sequence"]), r["stop_id"], mins(t)))
    by = defaultdict(list)
    for tid in calls:
        by[trips[tid]["route_id"]].append(tid)
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith(".json"):
            os.remove(os.path.join(out, f))
    for rid, ids in by.items():
        idx, pats, profs, ts, heads, seen = {}, {}, {}, [], defaultdict(Counter), Counter()
        for tid in ids:
            c, t = sorted(calls[tid]), trips[tid]
            if len(c) < 2:
                continue
            head, way, start = heading(t.get("trip_headsign", "")), t.get("direction_id") or "0", c[0][2]
            p = pats.setdefault((way, head, tuple(idx.setdefault(s, len(idx)) for _, s, _ in c)), len(pats))
            q = profs.setdefault(tuple(m - start for _, _, m in c), len(profs))
            heads[way][head] += 1
            seen[p] += 1
            ts.append([tid, t["service_id"], p, q, start])
        plist = list(pats)
        dirs = {w: {"h": [h for h, _ in heads[w].most_common(3) if h], "s": in_order([plist[i][2] for i, _ in seen.most_common() if plist[i][0] == w])} for w in sorted(heads)}
        write(os.path.join(out, safe(rid) + ".json"), {"stops": [stops.get(s, [s, s, 0, 0]) for s in idx], "dir": dirs, "pat": [[w, h, list(p)] for w, h, p in plist],
                                                       "prof": [list(p) for p in profs], "trips": sorted(ts, key=lambda x: x[4])})
    ix = {"v": VERSION, "routes": {r: routes.get(r, [r, "", "bus"]) for r in sorted(by)}, "days": days, "odd": odd, "notice": NOTICE}
    write(os.path.join(out, "index.json"), ix)
    return ix


def write(path, v):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(v, f, ensure_ascii=False, separators=(",", ":"))


def index(folder):
    try:
        with open(os.path.join(folder, "index.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def fetch(old, url, folder, get, now=None, today=None, log=print):
    """old: {at, lm} from cache.json. get(url, headers) -> (bytes, its Last-Modified). A new zip is read only when the agency has posted one."""
    now, old = now or time.time(), old or {}
    ix = index(folder)
    good = ix and ix.get("v") == VERSION
    if good and now - old.get("at", 0) < ASK_EVERY * 3600 - 600:
        return old
    try:
        blob, lm = get(url, {"If-Modified-Since": old["lm"]} if good and old.get("lm") else {})
    except urllib.error.HTTPError as e:
        if e.code == 304:
            return dict(old, at=int(now))
        log(f"  bus: {e}")
        return old
    except Exception as e:
        log(f"  bus: {type(e).__name__} {e}")
        return old
    fresh = folder + ".new"
    shutil.rmtree(fresh, ignore_errors=True)
    try:
        got = convert(blob, fresh, today or datetime.fromtimestamp(now))
        if not got["routes"]:
            raise ValueError("the timetable has no trips from today on")
        shutil.rmtree(folder, ignore_errors=True)
        os.rename(fresh, folder)
        log(f"  bus: new timetable, {len(blob) / 1e6:.1f} MB")
        return {"at": int(now), "lm": lm or ""}
    except Exception as e:   # keep the last good files
        shutil.rmtree(fresh, ignore_errors=True)
        log(f"  bus: couldn't read the timetable: {type(e).__name__} {e}")
        return dict(old, at=int(now)) if good else old


def publish(folder, out):
    """Copy the files into the site; the line for the build log."""
    ix = index(folder)
    if not ix:
        return "Bus times: none"
    to = os.path.join(out, "data", "bus")
    shutil.copytree(folder, to, dirs_exist_ok=True)
    size = sum(os.path.getsize(os.path.join(to, f)) for f in os.listdir(to))
    return f"Bus times: {len(ix['routes'])} lines, {min(ix['days'])} to {max(ix['days'])}, {size / 1e6:.1f} MB; holiday schedules: {', '.join(ix['odd'][:6]) or 'none'}"
