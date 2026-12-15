"""Pokémon cards: the newest sets and each set's most valuable cards, at build time.

Data comes from TCGdex (https://tcgdex.dev), a free, open card database with no key. Each card carries
market prices from TCGplayer (USD) and Cardmarket (EUR), which TCGdex refreshes about daily, so prices
are re-read at most every `REFRESH_H` hours and the last good copy is kept in cache.json.

The "chase" cards of a set are its secret rares: the cards numbered past the set's official count
(e.g. 141/103). A small set with no secret rares (a special collection) is priced whole.
The result is written to data/tcg.json and drawn by tcg.js on the Pokémon Cards board.
"""
import re
import time
from concurrent.futures import ThreadPoolExecutor

BASE = "https://api.tcgdex.net/v2/en"
REFRESH_H = 12
SETS = 4          # newest main-series sets shown
CHASE = 10        # most valuable cards kept per set
MAX_PRICED = 48   # card lookups per set, at most


def main_set(set_id):
    """Main-series sets only: TCG Pocket (the phone game) ids start with a capital (A1, B2a, P-A),
    and Black Star promo sets end in 'p' (svp, mep)."""
    return bool(set_id) and not set_id[0].isupper() and not re.search(r"p$", set_id)


def card_price(card):
    """(usd, eur, month_change) from a TCGdex card. usd is TCGplayer's market price (the highest variant,
    which is the one collectors chase); eur is Cardmarket's trend; month_change compares Cardmarket's
    7-day average with its 30-day average."""
    p = card.get("pricing") or {}
    tp, cm = p.get("tcgplayer") or {}, p.get("cardmarket") or {}
    usd, pid = None, None
    for k, v in tp.items():
        if isinstance(v, dict) and v.get("marketPrice"):
            if usd is None or v["marketPrice"] > usd:
                usd, pid = v["marketPrice"], v.get("productId")
    eur = cm.get("trend") or cm.get("avg") or None
    chg = None
    if cm.get("avg7") and cm.get("avg30"):
        chg = round(cm["avg7"] / cm["avg30"] - 1, 3)
    return usd, eur, chg, pid


def chase_ids(detail):
    """The cards worth pricing: past the official count, or the whole set if it has none past it."""
    official = (detail.get("cardCount") or {}).get("official") or 0
    cards = detail.get("cards") or []
    def num(c):
        m = re.match(r"\d+", str(c.get("localId", "")))
        return int(m.group()) if m else 0
    secret = [c for c in cards if official and num(c) > official]
    pick = secret or (cards if len(cards) <= MAX_PRICED else [])
    return [c["id"] for c in pick][-MAX_PRICED:]


def slim_card(card):
    usd, eur, chg, pid = card_price(card)
    if usd is None and eur is None:
        return None
    out = {"id": card["id"], "n": card.get("name", ""), "no": card.get("localId", ""),
           "r": card.get("rarity") or "", "img": card.get("image", "")}
    if usd is not None:
        out["usd"] = round(usd, 2)
    if eur is not None:
        out["eur"] = round(eur, 2)
    if chg is not None:
        out["chg"] = chg
    if pid:
        out["tp"] = pid
    return out


def fetch(get, old=None, now=None):
    """Returns {"at", "sets": [...]}, or `old` (the last good copy, kept in cache.json) when it's still
    fresh or TCGdex is down. `get(url)` returns parsed JSON."""
    now = now or time.time()
    if old and now - old.get("at", 0) < REFRESH_H * 3600:
        return old
    try:
        listing = get(BASE + "/sets")
        cands = [s for s in listing if main_set(s.get("id"))][-(SETS + 4):]
        details = []
        for s in reversed(cands):
            d = get(BASE + "/sets/" + s["id"])
            if not d.get("releaseDate") or not (d.get("cardCount") or {}).get("official"):
                continue
            d["id"], d["logo"] = s["id"], s.get("logo") or d.get("logo")
            details.append(d)
        details.sort(key=lambda d: d["releaseDate"], reverse=True)
        details = details[:SETS]
        sets = []
        with ThreadPoolExecutor(max_workers=4) as ex:
            for d in details:
                cards = list(ex.map(lambda cid: _safe(get, BASE + "/cards/" + cid), chase_ids(d)))
                slim = [c for c in (slim_card(x) for x in cards if x) if c]
                slim.sort(key=lambda c: (c.get("usd") or 0, c.get("eur") or 0), reverse=True)
                cc = d.get("cardCount") or {}
                sets.append({"id": d["id"], "name": d.get("name", ""), "date": d["releaseDate"],
                             "serie": (d.get("serie") or {}).get("name", ""), "logo": d.get("logo") or "",
                             "official": cc.get("official"), "total": cc.get("total"), "chase": slim[:CHASE]})
        if not sets:
            raise ValueError("no sets")
        return {"at": int(now), "sets": sets}
    except Exception as e:  # a nicety: never sink a build
        print("  tcg:", type(e).__name__, e)
        return old


def _safe(get, url):
    try:
        return get(url)
    except Exception:
        return None
