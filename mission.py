"""Mission Control's data, fetched at build time: rocket launches, deep space probes, the space station's orbit,
which AI leads at what, companies that lost customer data, and security fixes for everyday devices.

All public and keyless: The Space Devs' Launch Library, JPL Horizons, CelesTrak, LMArena's leaderboard dataset
on Hugging Face, Have I Been Pwned's breach list (CC BY 4.0), endoflife.date and CISA's Known Exploited
Vulnerabilities list. Each part has its own refresh hours and keeps its last good copy in cache.json; a failure
never sinks a build. The sky itself (planets, Moon, passes) is worked out in mission.js.
"""
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

LAUNCHES = "https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=12&mode=detailed&hide_recent_previous=true"
STATION = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"
ARENA = "https://datasets-server.huggingface.co/rows?dataset=lmarena-ai/leaderboard-dataset&config={}&split=latest&offset=0&length=60"
BREACHES = "https://haveibeenpwned.com/api/v3/breaches"
KEV = "https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json"
EOL = "https://endoflife.date/api/{}.json"


def _day(now, plus=0):
    return (datetime.fromtimestamp(now, timezone.utc) + timedelta(days=plus)).strftime("%Y-%m-%d")


# ---- launches

def launches(get, now):
    out = []
    for r in get(LAUNCHES)["results"]:
        net = datetime.fromisoformat(r["net"].replace("Z", "+00:00")).timestamp()
        if net < now - 3600:
            continue
        rocket, _, cargo = r["name"].partition(" | ")
        about = re.sub(r"\s+", " ", re.sub(r"^Note:.*?(?:\n|$)", "", ((r.get("mission") or {}).get("description") or "").strip())).strip()
        about = "" if re.match(r"(details )?tbd", about, re.I) else about
        first = re.match(r"(.{30,220}?[.!?])(?:\s|$)", about)
        it = {"r": rocket.replace(" Block 5", ""), "c": cargo or rocket, "t": int(net), "who": (r.get("launch_service_provider") or {}).get("name") or "",
              "at": r["pad"]["location"]["name"], "x": first[1] if first else about[:200], "sure": (r.get("net_precision") or {}).get("name") in ("Second", "Minute"),
              "hour": (r.get("net_precision") or {}).get("name") in ("Second", "Minute", "Hour"), "go": (r.get("status") or {}).get("name") or ""}
        for key, field in (("v", "vid_urls"), ("u", "info_urls")):
            url = next((x["url"] for x in r.get(field) or [] if str(x.get("url", "")).startswith("https://")), None)
            if url:
                it[key] = url
        out.append(it)
    return {"items": out[:10]} if out else None


# ---- deep space: how far each probe is from Earth, and how fast that is changing

PROBES = [
    ("-31", "Voyager 1", "Left in 1977. The farthest thing people have ever made, now in the space between the stars."),
    ("-32", "Voyager 2", "Left in 1977. The only craft to visit Uranus and Neptune, also out between the stars."),
    ("-98", "New Horizons", "Showed us Pluto in 2015 and is still heading out through the Kuiper Belt."),
    ("-49", "Lucy", "On a tour of the Trojan asteroids that share Jupiter's orbit."),
    ("-159", "Europa Clipper", "On its way to Jupiter's icy moon Europa, due in 2030."),
    ("-28", "JUICE", "Europe's trip to Jupiter's big moons, due in 2031."),
    ("-255", "Psyche", "Headed for an asteroid that may be mostly metal, due in 2029."),
    ("-96", "Parker Solar Probe", "Dives closer to the Sun than anything ever has, faster than anything ever has."),
    ("-170", "James Webb telescope", "Parked about a million miles out, looking at the first galaxies."),
]


def horizons_url(pid, now):
    q = {"COMMAND": f"'{pid}'", "OBJ_DATA": "'NO'", "MAKE_EPHEM": "'YES'", "EPHEM_TYPE": "'VECTORS'", "CENTER": "'500@399'",
         "START_TIME": f"'{_day(now)}'", "STOP_TIME": f"'{_day(now, 1)}'", "STEP_SIZE": "'1d'", "VEC_TABLE": "'3'"}
    return "https://ssd.jpl.nasa.gov/api/horizons.api?format=json&" + "&".join(f"{k}={quote(v, safe='')}" for k, v in q.items())


def probes(get, now, pause=time.sleep):
    out = []
    for pid, name, what in PROBES:
        text = get(horizons_url(pid, now)).get("result") or ""
        m = re.search(r"\$\$SOE\s+[\d.]+ = A\.D\..*?RG=\s*([-+.\dE]+)\s+RR=\s*([-+.\dE]+)", text, re.S)
        if m:
            out.append({"n": name, "x": what, "km": round(float(m[1])), "v": round(float(m[2]), 3)})
        pause(1)
    day = int(datetime.strptime(_day(now), "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp())
    return {"items": out, "t": day} if len(out) >= 4 else None


def station(get_text, now):
    lines = [x.strip() for x in get_text(STATION).splitlines() if x.strip()]
    tle = [x for x in lines if re.match(r"[12] 25544", x)]
    return {"tle": tle} if len(tle) == 2 else None


# ---- who leads at what

JOBS = [("text", "Talking and writing"), ("webdev", "Building apps and websites"), ("agent", "Long jobs on its own"), ("search", "Looking things up"),
        ("document", "Reading long files"), ("vision", "Understanding pictures"), ("text_to_image", "Making pictures"), ("text_to_video", "Making video")]
MAKERS = {"microsoft-ai": "Microsoft", "openai": "OpenAI", "google": "Google", "anthropic": "Anthropic", "meta": "Meta", "xai": "xAI", "alibaba": "Alibaba", "bytedance": "ByteDance", "deepseek": "DeepSeek", "amazon": "Amazon",
          "mistral": "Mistral", "microsoft": "Microsoft", "moonshot": "Moonshot", "zai": "Z.ai", "minimax": "MiniMax", "nvidia": "Nvidia", "tencent": "Tencent", "baidu": "Baidu", "xiaomi": "Xiaomi"}


def scoreboard(get, now, pause=time.sleep, log=print):
    out = []
    for cfg, label in JOBS:
        try:
            rows = [r["row"] for r in get(ARENA.format(cfg))["rows"] if r["row"].get("category") == "overall"]
        except Exception as e:
            log(f"  mission: arena {cfg}: {type(e).__name__} {e}")
            continue
        pause(1)
        rows.sort(key=lambda r: r["rank"])
        if not rows:
            continue
        low = lambda r: r.get("rating_lower", r.get("score_ci_lower"))
        high = lambda r: r.get("rating_upper", r.get("score_ci_upper"))
        who = lambda r: [re.sub(r"\s*\([^)]*\)$", "", r["model_name"]), MAKERS.get(r["organization"], (r["organization"] or "").title())]
        top, rival = rows[0], next((r for r in rows if r["organization"] != rows[0]["organization"]), None)
        it = {"j": label, "top": who(top), "d": top["leaderboard_publish_date"]}
        if rival:
            it["next"] = who(rival)
            it["close"] = int(None not in (low(top), high(rival)) and low(top) <= high(rival))
        free = next((r for r in rows if (r.get("license") or "Proprietary") != "Proprietary"), None)
        if free:
            it["open"] = who(free) + [free["rank"]]
        out.append(it)
    return {"items": out} if len(out) >= 3 else None


# ---- who got hacked, and what to do about it (by rule, from what was taken)

def advice(classes):
    c = " | ".join(classes).lower()
    out = []
    if re.search(r"\bpasswords\b|auth tokens|password hints", c):
        out.append("Change that password, and anywhere else you used it.")
    if re.search(r"(?<!partial )credit card|bank card|bank account", c):
        out.append("Watch your card and bank statements, and ask for a new card if you see anything odd.")
    if re.search(r"social security|government issued|passport|driver's licen", c):
        out.append("Freeze your credit at Equifax, Experian and TransUnion. It's free.")
    if re.search(r"health", c):
        out.append("Check insurance statements for visits that weren't yours.")
    if re.search(r"purchases|physical addresses|phone numbers|support tickets|booking", c):
        out.append("Expect convincing fake calls, texts and emails that know your details. Don't click; go to the site yourself.")
    return out[:3] or ["Expect more junk and phishing email at that address."]


def breaches(get, now, days=75):
    since, old = _day(now, -days), _day(now, -500)
    out = []
    for b in sorted(get(BREACHES), key=lambda b: b["AddedDate"], reverse=True):
        if b["AddedDate"][:10] < since:
            break
        kinds = b.get("DataClasses") or []
        health = any("health" in k.lower() for k in kinds)
        if (b.get("IsSensitive") and not health) or b.get("IsFabricated") or b.get("IsSpamList") or b.get("IsMalware") or b.get("IsStealerLog") or not b.get("IsVerified") \
                or not b.get("Domain") or b["BreachDate"] < old or re.search(r"forum|hack|breach|leak|crack", b["Title"], re.I) or re.search(r"sex|adult|porn|escort", " ".join(kinds) + b["Title"], re.I):
            continue
        out.append({"n": re.sub(r"\s*\(\d{4}\)$", "", b["Title"]), "site": b["Domain"], "day": b["BreachDate"], "k": b["PwnCount"], "took": [k.lower().replace(" ids", " IDs") for k in kinds if k != "Email addresses"][:5], "do": advice(kinds),
                    "u": "https://haveibeenpwned.com/Breach/" + quote(b["Name"])})
    out.sort(key=lambda b: (b["day"] < _day(now, -45), -b["k"]))
    return {"items": out[:12]} if out else None


# ---- fixes for the things you own

DEVICES = [  # id, name, endoflife.date product, what CISA calls it, how to update
    ("iphone", "iPhone or iPad", "ios", r"Apple \| .*(iOS|iPadOS|Multiple|WebKit)", "Settings, General, Software Update."),
    ("windows", "Windows PC", None, r"Microsoft \| (Windows|Office|Win32k|Internet Explorer)", "Start, Settings, Windows Update, then restart."),
    ("chrome", "Chrome or Edge", "chrome", r"Google \| .*(Chrom|V8|Skia|ANGLE|Dawn)|Microsoft \| .*Edge", "Open the menu, Help, About. It updates itself, then relaunch."),
    ("mac", "Mac", "macos", r"Apple \| .*(macOS|Multiple|WebKit)", "Apple menu, System Settings, General, Software Update."),
    ("android", "Android phone", "android", r"Android \| |Google \| (Android|Pixel)|Qualcomm \| |Samsung \| Mobile", "Settings, System, Software update."),
    ("firefox", "Firefox", "firefox", r"Mozilla \| ", "Menu, Help, About Firefox, then restart it."),
    ("router", "Home router", None, r"(TP-Link|NETGEAR|ASUS|D-Link|Linksys|Zyxel|Tenda) \| ", "Open your router's app or settings page and look for a firmware update. If it no longer gets any, replace it."),
    ("adobe", "Adobe Reader", None, r"Adobe \| .*(Acrobat|Reader)", "Help, Check for Updates."),
]


def fixes(get, now, log=print, days=30):
    year = int(_day(now)[:4])
    known = [v for v in get(KEV)["vulnerabilities"] if v["dateAdded"] >= _day(now, -days) and int(v["cveID"].split("-")[1]) >= year - 1]
    out = []
    for did, name, product, pat, how in DEVICES:
        hits = sorted((v for v in known if re.match(pat, f"{v['vendorProject']} | {v['product']}", re.I)), key=lambda v: v["dateAdded"], reverse=True)
        it = {"id": did, "n": name, "how": how, "hits": len(hits)}
        if hits:
            it["day"] = hits[0]["dateAdded"]
        if product:
            try:
                c = get(EOL.format(product))[0]
                if c.get("latest"):
                    it["v"], it["vd"] = str(c["latest"]), c.get("latestReleaseDate") or ""
            except Exception as e:
                log(f"  mission: {product}: {type(e).__name__} {e}")
        out.append(it)
    return {"items": out, "days": days}


# ---- all together

def fetch(old, get, get_text, now=None, log=print, pause=time.sleep):
    now, old = now or time.time(), old or {}
    jobs = {"launches": (2, lambda: launches(get, now)), "probes": (20, lambda: probes(get, now, pause)), "station": (8, lambda: station(get_text, now)),
            "ai": (12, lambda: scoreboard(get, now, pause, log)), "breaches": (6, lambda: breaches(get, now)), "fixes": (4, lambda: fixes(get, now, log))}
    out = {}
    for name, (hours, make) in jobs.items():
        had = old.get(name)
        if had and now - had["at"] < hours * 3600 - 600:
            out[name] = had
            continue
        try:
            v = make()
            if not v:
                log(f"  mission: nothing for {name}")
            out[name] = dict(v, at=int(now)) if v else had
        except Exception as e:
            log(f"  mission: {name}: {type(e).__name__} {e}")
            out[name] = had
    return {k: v for k, v in out.items() if v}


def write(m, place, out):
    j = dict(m, place={k: place[k] for k in ("place", "lat", "lon") if k in (place or {})})
    with open(os.path.join(out, "data", "mission.json"), "w", encoding="utf-8") as f:
        json.dump(j, f, ensure_ascii=False, separators=(",", ":"))


def say(m):
    it = lambda k: (m.get(k) or {}).get("items") or []
    return (f"Mission Control: {len(it('launches'))} launches (next: {(it('launches') or [{}])[0].get('c')}), {len(it('probes'))} probes, station {'ok' if m.get('station') else 'missing'}, "
            f"AI {', '.join(x['j'] + ': ' + x['top'][0] for x in it('ai')[:3])}; {len(it('breaches'))} breaches (top: {', '.join(b['n'] for b in it('breaches')[:4])}); "
            f"fixes {', '.join(d['id'] + ' ' + str(d['hits']) for d in it('fixes'))}")
