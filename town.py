"""Around Town: Pittsburgh's own public records and calendars, read at build time. All free, no keys.

  events     Pittsburgh Downtown Partnership's calendar and WQED's cultural calendar
  roads      the city's street closure permits (WPRDC open data) and PennDOT news about tunnels and bridges
  transit    Pittsburgh Regional Transit's official alerts feed, bus and T
  air        Open-Meteo's air quality (CAMS), plus what neighbors told Smell PGH in the last day
  council    City Council's agendas from the Clerk's Legistar system, shortened by rule (never by AI)
  311        what people reported to the city this week, by neighborhood (street names only, no people)
  kitchens   the county health department's inspections: only the ones that didn't simply pass

Each part keeps its last good copy and its own age, and a failure never sinks a build.
"""
import html
import json
import os
import re
import time
import urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York")
CKAN = "https://data.wprdc.org/api/3/action/datastore_search?"
R311, CLOSURES, KITCHENS = "5202679a-d243-402e-b82a-63189995a942", "a9a1d93a-9d3b-4c18-bd80-82ed6f86404a", "1c9cf8d8-f3db-4364-b925-d7078c2fb02f"


def text(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()


def ckan(get, rid, limit, sort, fields, **filters):
    q = {"resource_id": rid, "limit": limit, "sort": sort, "fields": ",".join(fields)}
    if filters:
        q["filters"] = json.dumps(filters)
    return get(CKAN + urllib.parse.urlencode(q))["result"]["records"]


def cap(s):
    """PENN AVE -> Penn Ave"""
    s = re.sub(r"\bTUNL\b", "TUNNEL", re.sub(r"\bBRG\b|\bBR$", "BRIDGE", (s or "").strip()))
    return re.sub(r"\bMc([a-z])", lambda m: "Mc" + m[1].upper(), re.sub(r"\d*[A-Za-z']+", lambda m: m.group(0).capitalize(), s))


# ------------------------------------------------------------------ events
JUNK = re.compile(r"sectional|audition|\bvirtual\b|information session|bible|story ?time|storytime|open hours|deals for every|recycling program|\bcalendar$|^(january|february|march|april|may|june|july|"
                  r"august|september|october|november|december) \d{4}|beginning with baby|worship|commission$|toddler|johnstown|networking|job fair|webinar", re.I)
KINDS = [("Comedy", r"comed|improv|stand-?up|open mic"), ("Film", r"harris theater|film|movie|cinema|screening|midnight mass"), ("Music", r"music|concert|jazz|symphony|citizens live|band\b|recital|sings?\b|tour\b"),
         ("Books & talks", r"alphabet city|poet|author|literature|story slam|lecture|book"), ("Stage", r"theater|theatre|ballet|nutcracker|opera|dance|magic|musical|benedum|byham|hazlett"),
         ("Sports", r"\bvs\.?\b|acrisure|ppg paints"), ("Museums & art", r"museum|gallery|galleries|exhibit|art\b|arts\b|frick|warhol")]


def kind(*bits):
    b = " ".join(x or "" for x in bits).lower()
    return next((k for k, r in KINDS if re.search(r, b)), "Other")


# Some listings are only a placeholder for a date ("Wednesday, December 30", "Week of December 27").
DATE_ONLY = re.compile(r"(?:week of )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,? )?(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?", re.I)


def events(get, now, old=None):
    """old: the last copy. When one of the two calendars refuses, its events are kept from there and "part" asks for a retry soon."""
    d0 = datetime.fromtimestamp(now, ET)
    today, last = d0.strftime("%Y-%m-%d"), (d0 + timedelta(days=21)).strftime("%Y-%m-%d")
    rows, errs, down = [], [], []
    try:
        for page in range(1, 7):
            got = get("https://downtownpittsburgh.com/wp-json/wp/v2/vibemap_event?" + urllib.parse.urlencode({"per_page": 100, "page": page, "_fields": "link,title,meta"}))
            for e in got:
                m = e.get("meta") or {}
                rows.append((text((e.get("title") or {}).get("rendered")), m.get("vibemap_event_start_date") or "", m.get("vibemap_event_end_date") or "", m.get("vibemap_event_venue_name") or "",
                             text(str(m.get("vibemap_event_price") or "")), e.get("link") or "", m.get("vibemap_event_tags") or ""))
            if len(got) < 100:
                break
    except Exception as x:
        errs.append(x)
        down.append("downtownpittsburgh.com")
    try:
        for page in (1, 2, 3):
            d = get("https://www.wqed.org/wp-json/tribe/events/v1/events?" + urllib.parse.urlencode({"per_page": 50, "page": page, "start_date": today, "end_date": last}))
            for e in d.get("events") or []:
                v = e.get("venue") or {}
                rows.append((text(e.get("title")), (e.get("start_date") or "").replace(" ", "T"), (e.get("end_date") or "").replace(" ", "T"), text(v.get("venue") if isinstance(v, dict) else ""),
                             text(e.get("cost")), e.get("url") or "", ",".join(c.get("name", "") for c in e.get("categories") or [])))
            if page >= (d.get("total_pages") or 1):
                break
    except Exception as x:
        errs.append(x)
        down.append("wqed.org")
    for x in errs:
        print("  town: events:", type(x).__name__, x)
    if not rows and errs:
        raise errs[0]
    out = {}
    for t, s, e, place, cost, url, tags in rows:
        day, end = s[:10], (e or s)[:10]
        if not t or not re.match(r"\d{4}-\d\d-\d\d", day) or JUNK.search(t) or DATE_ONLY.fullmatch(t) or end < today or day > last or not url.startswith("https://"):
            continue
        k = re.sub(r"[^a-z0-9]", "", t.lower())[:40]
        run = (datetime.fromisoformat(end) - datetime.fromisoformat(day)).days
        clock = "" if s[11:16] in ("", "00:00") or run > 1 else s[11:16]
        ev = out.setdefault(k, {"t": t, "p": place, "u": url, "k": kind(place, t, tags), "d": [], **({"c": cost} if cost else {}), **({"free": 1} if re.search(r"\bfree\b", cost + tags, re.I) else {})})
        if run > 1:
            ev["r"] = [day, end]
        elif [day, clock] not in ev["d"]:
            ev["d"].append([day, clock])
    for ev in (old or {}).get("items") or []:
        if not any(h in ev["u"] for h in down) or DATE_ONLY.fullmatch(ev["t"]):
            continue
        days = [d for d in ev["d"] if d[0] >= today]
        if days or ev.get("r", ["", ""])[1] >= today:
            out.setdefault(re.sub(r"[^a-z0-9]", "", ev["t"].lower())[:40], dict(ev, d=days))
    for ev in out.values():
        ev["d"] = sorted(ev["d"])[:12]
    return {"items": sorted(out.values(), key=lambda e: (e["d"] or [[e.get("r", [""])[0], ""]])[0])[:220], **({"part": 1} if down else {})}


# ------------------------------------------------------------------ roads
MAIN = re.compile(r"^(penn|liberty|forbes|fifth|5th|boulevard of the allies|blvd of the allies|(?:e|w|east|west) carson|bigelow|baum|centre|butler|saw mill run|banksville|greentree|grant|smithfield|fort (?:duquesne|pitt)|"
                  r"murray|beechwood|washington|negley|s negley|n negley|braddock|s braddock|stanwix|bates|second|2nd|e ohio|ohio river|west liberty|brownsville|perrysville|brighton|california|frankstown|highland|"
                  r"n highland|s highland|browns hill|squirrel hill|crane|noblestown|steuben|babcock|east st|arlington|warrington|bayard|craig|n craig|s craig|bloomfield|40th|31st|16th|10th)\b.*|.*\b(bridge|tunnel|br)$", re.I)
WHY = [(r"water|sewer|lead service", "water or sewer work"), (r"gas|peoples|columbia", "gas line work"), (r"fiber|telecom|verizon|comcast|cable|conduit", "cable work"), (r"pav|mill|resurfac|restoration", "paving"),
       (r"streetscape|project|construction|crane|building", "construction"), (r"event|parade|race|festival|block party", "an event"), (r"electric|duquesne light|pole", "electric work"), (r"moving|dumpster|pod", "a move or a dumpster")]


def hours(r):
    """"" when it's shut around the clock, otherwise the permit's own hours: a tunnel closed 8 PM to 5 AM isn't just "closed"."""
    def nice(t):
        m = re.fullmatch(r"\s*(\d{1,2})(?::(\d\d))?\s*([AP]M)?\s*(?:-|TO)\s*(\d{1,2})(?::(\d\d))?\s*([AP]M)?\s*", (t or "").upper())
        if not m:
            return ""
        def one(h, mi, ap):
            h = int(h)
            ap = ap or ("AM" if h % 24 < 12 else "PM")
            return f"{h % 12 or 12}{':' + mi if mi and mi != '00' else ''} {ap}"
        return one(*m.groups()[:3]) + " to " + one(*m.groups()[3:])
    a, b = nice(r.get("weekday_hours")), nice(r.get("weekend_hours"))
    none = lambda k: (r.get(k) or "NONE").strip().upper() == "NONE"
    side = ", one direction at a time" if re.search(r"only (?:1|one) (?:tunnel|direction|lane)", r.get("work_description") or "", re.I) else ""
    if a and (b == a):
        return a + side
    if a:
        return a + (f" weekdays, {b} weekends" if b else " weekdays" if none("weekend_hours") else "") + side
    return b + " weekends" if b and none("weekday_hours") else ""


def roads(get, now):
    today = datetime.fromtimestamp(now, ET).strftime("%Y-%m-%d")
    soon = datetime.fromtimestamp(now + 7 * 86400, ET).strftime("%Y-%m-%d")
    f = ["primary_street", "from_street", "to_street", "from_date", "to_date", "full_closure", "travel_lane", "permit_type", "work_description", "special_instructions", "weekday_hours", "weekend_hours"]
    seen = {}
    for full in (True, False):
        for r in ckan(get, CLOSURES, 6000, "to_date desc", f, full_closure=full):
            if not full and not (r.get("travel_lane") and MAIN.match(r.get("primary_street") or "")):
                continue
            a, b = (r.get("from_date") or "")[:10], (r.get("to_date") or "")[:10]
            if not r.get("primary_street") or b < today or a > soon:
                continue
            if full and re.search(r"\bway$", r["primary_street"].strip(), re.I) and "UNNAMED" in r["primary_street"].upper():
                continue
            w = f"{r.get('work_description')} {r.get('special_instructions')} {r.get('permit_type')}".lower()
            k = (r["primary_street"], r.get("from_street"), r.get("to_street"), full)
            if k not in seen or a < seen[k][3]:
                seen[k] = [cap(r["primary_street"]), cap(r.get("from_street")), cap(r.get("to_street")), a, b, 1 if full else 0, 1 if MAIN.match(r["primary_street"]) else 0,
                           next((y for x, y in WHY if re.search(x, w)), ""), hours(r)]
    rows = sorted(seen.values(), key=lambda r: (-r[6], -r[5], r[0], r[1]))
    return {"items": rows[:900]}


# ------------------------------------------------------------------ transit
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


def dates(w):
    """"9/21 - unknown" is how the feed says a detour has no end date yet."""
    day = lambda m, d: f"{MONTHS[int(m) - 1]} {int(d)}" if 1 <= int(m) <= 12 else f"{m}/{d}"  # noqa: E731
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})(?:/\d{2,4})?\s*[-–]\s*(?:(\d{1,2})/(\d{1,2})(?:/\d{2,4})?|unknown|tbd|until further notice|ongoing)\.?", w.strip(), re.I)
    return w if not m else f"{day(m[1], m[2])} to {day(m[3], m[4])}" if m[3] else f"Since {day(m[1], m[2])}, no end date yet"


def alerts(raw):
    """The alerts feed's plain-text form: entity { alert { informed_entity { route_id } header_text { ... "en" } } }"""
    out = []
    for block in re.split(r"^entity \{", raw, flags=re.M)[1:]:
        def said(name):
            m = re.search(r"^    " + name + r" \{\s*translation \{\s*text: \"((?:[^\"\\]|\\.)*)\"", block, re.M)
            try:
                return json.loads('"' + m.group(1).replace("\\'", "'") + '"') if m else ""
            except ValueError:
                return ""
        routes = sorted(set(re.findall(r'route_id: "([^"]+)"', block)))
        head = re.sub(r"\bO/S\b", "out of service", said("header_text")).strip()
        body = [l.strip() for l in re.sub(r"\bO/S\b", "out of service", said("description_text")).split("\n") if l.strip()]
        when = next((l for l in body if re.search(r"\d+/\d+|until|further notice", l, re.I) and l != head), "")
        rest = " ".join(l for l in body if l not in (head, when) and not re.fullmatch(r"[A-Z0-9 ,&/-]{1,60}|\w+-[\w ]+", l))
        url = said("url")
        if head:
            out.append({"r": routes, "h": head, **({"w": dates(when)} if when else {}), **({"x": rest[:400]} if rest and rest.lower() not in head.lower() else {}), **({"u": url} if url.startswith("https://") else {}),
                        **({"d": 1} if "effect: DETOUR" in block else {})})
    return out


def transit(get_text):
    items, ok, err = [], 0, None
    for f, name in (("gtfsrt-train", "T"), ("gtfsrt-bus", "bus")):
        try:
            for a in alerts(get_text(f"https://truetime.portauthority.org/{f}/alerts?debug")):
                if not any(a["h"] == b["h"] and a["r"] == b["r"] for b in items):
                    items.append(dict(a, m=name))
            ok = 1
        except Exception as e:
            err = e
    if not ok:
        raise err
    return {"items": items[:120]}


# ------------------------------------------------------------------ air
SMELLS = [("rotten eggs", r"sul(?:f|ph)ur|rotten|egg"), ("industry", r"industr|clairton|coke|mill\b|steel|factory|metal|tar\b|asphalt"), ("smoke", r"smok|burn|fire|wood|soot"), ("sewage", r"sew|poop|feces|manure"),
          ("chemicals", r"chemic|paint|solvent|glue|plastic|acrid|bleach"), ("gas or fuel", r"gas|fuel|diesel|exhaust|petrol"), ("garbage", r"trash|garbage")]


def air(get, now):
    d = get("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=40.44&longitude=-79.99&current=us_aqi,pm2_5,ozone&hourly=us_aqi&forecast_days=2&timezone=America%2FNew_York")
    c, h = d["current"], d.get("hourly") or {}
    t0 = c["time"][:13]
    ahead = [(t, v) for t, v in zip(h.get("time") or [], h.get("us_aqi") or []) if t[:13] >= t0 and v is not None][:18]
    out = {"aqi": round(c["us_aqi"]), "why": "ozone" if (c.get("ozone") or 0) > 140 else "fine soot and dust"}
    if ahead:
        t, v = max(ahead, key=lambda x: x[1])
        out["peak"] = [t, round(v)]
    try:
        rs = [r for r in get(f"https://api.smellpittsburgh.org/api/v2/smell_reports?start_time={int(now - 86400)}") if 40.18 < r["latitude"] < 40.70 and -80.38 < r["longitude"] < -79.68]
        bad = [r for r in rs if (r.get("smell_value") or 0) >= 3]
        said = Counter(n for r in bad for n, x in SMELLS if re.search(x, (r.get("smell_description") or "").lower()))
        out["smell"] = {"n": len(bad), "said": [n for n, k in said.most_common(2) if k >= 2 or len(bad) < 6]}
    except Exception as e:
        print("  town: smells:", type(e).__name__, e)
    return out


# ------------------------------------------------------------------ council
NUMS = ("one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|"
        "million|billion|zero|no")


def money(t):
    """Four Million Dollars ($4,000,000.00) -> $4 million"""
    def nice(n):
        n = float(n.replace(",", ""))
        return f"${n / 1e6:.2f}".rstrip("0").rstrip(".") + " million" if n >= 1e6 else f"${n:,.0f}"
    m = [float(x.replace(",", "")) for x in re.findall(r"\$\s?([\d,]+(?:\.\d\d)?)", t) if re.search(r"\d", x)]
    return nice(str(max(m))) if m else ""


def plain(t, limit=230):
    """An agenda title in everyday words, by rule: the legal lead-in goes, the point stays. The official wording is always shown too."""
    t, cost = re.sub(r"\s+", " ", t or "").strip(), money(t or "")
    t = re.sub(r"(?:\b(?:" + NUMS + r")\b[\s-]*(?:and\s+)?)+Dollars(?:\s+and\s+[a-z -]+?Cents)?\s*\(\$[\d,.]+\)", lambda m: money(m.group(0)) or m.group(0), t, flags=re.I)
    t = re.sub(r"^(Resolution|Ordinance|Proclamation|Communication)\s+", "", t)
    m = re.match(r"providing for the sale of certain property.*?tax sales", t)
    if m:
        return f"Sell {n if (n := len([x for x in re.findall(r'\[[A-Z]+:[^\]]*', t) if 'DELETED' not in x])) > 1 else 'some'} city-owned properties taken for unpaid taxes", ""
    m = re.match(r"authorizing the issuance of a warrant in favor of (.+?),? (?:\d[^$]*?)?in an amount not to exceed .*?,? (?:for|to) (.+)", t)
    if m:
        t = f"Pay {re.split(r', (?=[A-Z0-9])', m.group(1))[0]} for {m.group(2)}"
    else:
        was = re.match(r"(?:further )?amending (?:Resolution|Ordinance)(?: No\.?)? \w+ of \d{4},?(?: effective [^,]+, \d{4},)?(?: entitled)?,?\s*(?:[“\"]?Resolution )?", t)
        t = t[was.end():] if was else t
        z = re.match(r"amending(?: and supplementing)? the (?:Pittsburgh|City) Code(.*?),? by (.+)", t)
        if z:
            t = f"Change the {'zoning rules' if 'Zoning' in z.group(1) else 'city code'} by {z.group(2)}"
        t = re.sub(r"^authorizing the reappropriation of (.+?) of (\d{4}) funds into (\d{4})", r"Move \1 of \2 money into \3", t)
        t = re.sub(r"^authorizing the (?:Mayor|Director|City|Department|Chief|Office).*? to (?=enter|accept|apply|execute|submit|issue|purchase|sell|acquire|make|pay|file|transfer)", "", t)
        t = re.sub(r"^(?:providing for|to? ?enter into|enter into|authorizing)\s+(?:an? )?(?:amended )?((?:[A-Z][a-z]+ |Professional Services )*Agreements?(?: or Agreements)?)", lambda m: m.group(1).replace(" or Agreements", ""), t)
        t = re.sub(r"^((?:[A-Z]\w+ )*)Agreements?(?: or Contracts?)? with ", r"Make a deal with ", t)
        t = re.sub(r"^authorizing ", "Approve ", t)
        t = re.sub(r"^providing for ", "Approve ", t)
        t = re.sub(r"for costs associated with |for the purpose of |; providing for the payment of the costs thereof.*|, (?:at a )?cost not to exceed.*|,? in an amount not to exceed.*|,? not to exceed \$[\d.,]+(?: million)?.*", lambda m: "for " if m.group(0).startswith("for costs") else "for " if m.group(0).startswith("for the") else "", t)
        if was:
            t = "Update an earlier decision: " + t
    t = re.sub(r"for receiving", "to receive", t).strip(" ,;.")
    if len(t) > limit:
        t = t[:limit].rsplit(" ", 1)[0].rstrip(",;") + "…"
    return t[:1].upper() + t[1:], cost


def council(get, now):
    lo = datetime.fromtimestamp(now, ET).strftime("%Y-%m-%d")
    base = "https://webapi.legistar.com/v1/pittsburgh/events"
    evs = get(base + "?" + urllib.parse.urlencode({"$top": 40, "$orderby": "EventDate desc"}))
    evs = [e for e in evs if re.search(r"council|standing", e.get("EventBodyName") or "", re.I)]
    ahead = sorted([e for e in evs if e["EventDate"][:10] >= lo], key=lambda e: e["EventDate"])
    past = sorted([e for e in evs if e["EventDate"][:10] < lo], key=lambda e: e["EventDate"], reverse=True)
    for pool, up in ((ahead, 1), (past, 0)):
        for day in dict.fromkeys(e["EventDate"][:10] for e in pool):
            items, seen, link, when = [], set(), "", ""
            for e in [x for x in pool if x["EventDate"][:10] == day]:
                for i in get(f"{base}/{e['EventId']}/eventitems"):
                    title, no = i.get("EventItemTitle") or "", i.get("EventItemMatterFile")
                    if not no or no in seen or i.get("EventItemMatterType") not in ("Resolution", "Ordinance"):
                        continue
                    seen.add(no)
                    t, cost = plain(title)
                    items.append({"t": t, "n": no, "full": re.sub(r"\s+", " ", title).strip()[:1500], **({"c": cost} if cost else {})})
                    link, when = link or e.get("EventInSiteURL") or "", when or e.get("EventTime") or ""
            if items:
                return {"date": day, "time": when, "ahead": up, "u": link, "items": items[:60]}
    return None


# ------------------------------------------------------------------ 311
PRIVATE = re.compile(r"police|homeless|smoke detector|questions|tip\b|feedback|personnel|employee|thank|welfare|drug", re.I)


def reports(get, now):
    f = ["subject", "neighborhood", "street", "created_date_et", "status"]
    rows = ckan(get, R311, 9000, "created_date_et desc", f)
    days = [r["created_date_et"][:10] for r in rows if r.get("created_date_et")]
    newest = max(days)
    d = datetime.fromisoformat(newest)
    wk, mo = (d - timedelta(days=6)).strftime("%Y-%m-%d"), (d - timedelta(days=34)).strftime("%Y-%m-%d")
    span = min(4.0, max(0.1, (datetime.fromisoformat(wk) - datetime.fromisoformat(max(mo, min(days)))).days / 7))
    now_c, was_c, hoods, subs, out = Counter(), Counter(), {}, {}, []
    for r in rows:
        s, day = r.get("subject") or "", (r.get("created_date_et") or "")[:10]
        if not s or PRIVATE.search(s) or "Duplicate" in (r.get("status") or ""):
            continue
        s = re.sub(r"\s*[-(].*(Utility Cuts|Parked on Street).*", "", s)
        if day >= wk:
            now_c[s] += 1
            if r.get("neighborhood"):
                out.append([hoods.setdefault(r["neighborhood"], len(hoods)), subs.setdefault(s, len(subs)), cap(r.get("street")), day, 1 if re.match("closed", r.get("status") or "", re.I) else 0])
        elif day >= mo:
            was_c[s] += 1
    city = [[s, n, round(was_c[s] / span)] for s, n in now_c.most_common(12)]
    return {"to": newest, "city": city, "hoods": list(hoods), "subs": list(subs), "rows": out[:3000]}


# ------------------------------------------------------------------ kitchens
VERDICT = {"Ordered to Close": "ordered to close", "Imminent Hazzard - Closure": "closed for an imminent hazard", "No Entry - Closure": "closed, inspector refused entry", "Consumer Alert": "consumer alert"}


def kitchens(get, now):
    f = ["facility_name", "num", "street", "city", "category", "inspect_dt", "placard_desc"]
    rows = [r for r in ckan(get, KITCHENS, 5000, "inspect_dt desc", f) if re.search(r"restaurant|bar\b|mobile|club", r.get("category") or "", re.I) and r.get("inspect_dt")]
    newest = rows[0]["inspect_dt"][:10]
    lo = (datetime.fromisoformat(newest) - timedelta(days=90)).strftime("%Y-%m-%d")
    rows = [r for r in rows if r["inspect_dt"][:10] >= lo]
    passed = {}
    for r in rows:
        if r["placard_desc"] == "Inspected & Permitted":
            k = (r["facility_name"], r["street"])
            passed[k] = max(passed.get(k, ""), r["inspect_dt"][:10])
    out = {}
    for r in rows:
        k, day = (r["facility_name"], r["street"]), r["inspect_dt"][:10]
        if r["placard_desc"] in VERDICT and k not in out:
            fixed = passed.get(k, "")
            out[k] = [r["facility_name"].strip(), cap(f"{r.get('num') or ''} {r.get('street') or ''}"), cap(r.get("city")), day, VERDICT[r["placard_desc"]], fixed if fixed > day else ""]
    return {"to": newest, "from": lo, "n": len(rows), "ok": sum(r["placard_desc"] == "Inspected & Permitted" for r in rows), "items": list(out.values())[:40]}


# ------------------------------------------------------------------ all of it
def fetch(old, get, get_text, get_news, now=None, log=print):
    """old: the last copy (cache.json). Each part is re-read when it's older than its hours."""
    now = now or time.time()
    old = old or {}
    jobs = {"events": (6, lambda: events(get, now, old.get("events"))), "roads": (6, lambda: roads(get, now)), "roadnews": (1, lambda: {"items": [
                {"t": i["title"], "u": i["url"], "s": i.get("domain") or "", "ts": int(i["ts"])} for i in sorted(get_news(), key=lambda i: -i["ts"])
                if now - i["ts"] < 6 * 86400 and re.search(r"tunnel|bridge|parkway|lane|route|closure|closed|detour|restriction|I-\d+", i["title"], re.I)][:6]}),
            "transit": (0, lambda: transit(get_text)), "air": (0, lambda: air(get, now)), "council": (6, lambda: council(get, now)),
            "reports": (6, lambda: reports(get, now)), "kitchens": (24, lambda: kitchens(get, now))}

    def run(name):
        hours, make = jobs[name]
        had = old.get(name)
        if name == "roads" and had and any(len(r) < 9 for r in had["items"]):   # kept from before closures carried their hours
            had = dict(had, at=0)
        if had and had.get("part"):   # one of its sources was down: ask again within the hour
            hours = min(hours, 1)
        if had and now - had["at"] < hours * 3600 - 600:
            return had
        try:
            v = make()
            if v:
                return dict(v, at=int(now))
            log(f"  town: nothing for {name}")
        except Exception as e:
            log(f"  town: {name}: {type(e).__name__} {e}")
        return had
    with ThreadPoolExecutor(4) as x:
        got = dict(zip(jobs, x.map(run, jobs)))
    return {k: v for k, v in got.items() if v}


def say(t):
    """One line for the build log."""
    n = lambda k: len((t.get(k) or {}).get("items") or [])
    k = t.get("kitchens") or {}
    return (f"Around Town: {n('events')} events, {n('roads')} street closures, {n('roadnews')} road stories, {n('transit')} transit alerts, air {(t.get('air') or {}).get('aqi')}, "
            f"{(t.get('air') or {}).get('smell')}, council {(t.get('council') or {}).get('date')} ({n('council')} items), 311 to {(t.get('reports') or {}).get('to')} ({len((t.get('reports') or {}).get('rows') or [])} rows), "
            f"kitchens to {k.get('to')} ({n('kitchens')} flagged)")


def write(t, out):
    with open(os.path.join(out, "data", "town.json"), "w", encoding="utf-8") as f:
        json.dump(t, f, ensure_ascii=False, separators=(",", ":"))
