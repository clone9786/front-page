"""Best conversations: which pre-built discussions have real back-and-forth (build time, stdlib only).

A thread scores for people talking *with* each other, not for size or applause: comments with
something to say (25+ words), replies from a different person (an exchange), how many people took
part, and how many places it's discussed. Everything is on a log scale, so a 900-comment thread
doesn't bury a good 40-comment one. Votes are never used. Rage-bait and teaser headlines are left
out, because a fight a headline was written to start isn't a good conversation. Places count by quality
(`place_weight`: Lemmy at half, Bluesky at 0.7), because b finds Hacker News-style discussion far better.

data/talk.json:
  t    built at
  top  up to MAX picks, one per board (the page spreads them across sections): k (story key), pre (its discussion file), h (headline),
       b (board), n (comments), a (people), p (places), q (a top comment excerpt: a author,
       x text, s place, u thread link) and r (the best reply to it from someone else, or none)
  n    {pre id: comment count} for every pre-built discussion, so the page can say
       "N new comments" on a conversation you've already read
"""
import math
import re

MAX = 14  # the page shows 3-4, spread across sections (talk.js), and the rest behind "More"
MIN_SUBST = 3    # comments with 25+ words
MIN_EXCH = 2     # replies to a different person


def walk(nodes, parent=None):
    for c in nodes or []:
        yield c, parent
        yield from walk(c.get("replies"), c)


def words(t):
    return len((t or "").split())


def count(nodes):
    return sum(1 + count(c.get("replies")) for c in nodes or [])


def substance(c):
    """Same idea as the page's own "best" sort: length, the conversation it started, links."""
    t = c.get("text") or ""
    v = min(words(t), 150) / 30 + 1.5 * math.log2(1 + count(c.get("replies"))) + (0.7 if re.search(r"https?://", t) else 0)
    return v * 0.3 if len(t) < 70 and not c.get("replies") else v


def excerpt(t, n):
    t = re.sub(r"\s+", " ", t or "").strip()
    if len(t) <= n:
        return t
    cut = t[:n].rsplit(" ", 1)[0].rstrip(",;:-–—")
    return cut + "…"


def place_weight(source):
    """b, Dec 18: Hacker News-style discussion is worth far more than Lemmy's. A place's comments count
    at this weight. Lemmy communities show as "!name" or "Lemmy …"."""
    s = source or ""
    if s.startswith("!") or "lemmy" in s.lower():
        return 0.5
    if s.startswith("@") or "bluesky" in s.lower():
        return 0.7
    return 1.0


def flat_exchanges(comments):
    """Flat threads (MetaFilter, site comment sections) have no reply links, so a comment that names
    someone who commented earlier counts as a reply to them."""
    seen, n = [], 0
    for c in comments:
        a, t = c.get("author") or "", (c.get("text") or "").lower()
        if words(t) >= 8 and any(len(x) >= 3 and x != a and re.search(r"(?<![\w])" + re.escape(x.lower()) + r"(?![\w])", t) for x in seen):
            n += 1
        if a and a not in seen:
            seen.append(a)
    return n


def score(d):
    """(score, comments, people) for one discussion; score 0 when it isn't a conversation."""
    threads = [t for t in d.get("threads") or [] if t.get("comments")]
    people, subst, exch, n = set(), 0.0, 0.0, 0
    for t in threads:
        wt, nested = place_weight(t.get("source")), any(c.get("replies") for c in t["comments"])
        for c, p in walk(t["comments"]):
            n += 1
            a = c.get("author")
            if a:
                people.add((t.get("source"), a))
            w = words(c.get("text"))
            if w >= 25:
                subst += wt
            if p is not None and a and a != p.get("author") and w >= 8:
                exch += wt
        if not nested:
            exch += wt * flat_exchanges(t["comments"])
    if subst < MIN_SUBST or exch < MIN_EXCH:
        return 0, n, len(people)
    v = math.log2(1 + subst) + 1.5 * math.log2(1 + exch) + 0.5 * math.log2(1 + len(people)) + 0.5 * (len(threads) - 1)
    return round(v, 2), n, len(people)


def highlight(d):
    """The most substantial top comment (20+ words) and its best reply from someone else."""
    best, bv = None, 0
    for t in d.get("threads") or []:
        for c in t.get("comments") or []:
            if not c.get("author") or words(c.get("text")) < 20:
                continue
            v = substance(c) * place_weight(t.get("source"))
            if best is None or v > bv:
                best, bv = (c, t), v
    if not best:
        return None, None
    c, t = best
    q = {"a": c["author"], "x": excerpt(c.get("text"), 280), "s": t.get("source", ""), "u": t.get("thread_url", "")}
    rs = [r for r in c.get("replies") or [] if r.get("author") and r["author"] != c["author"] and words(r.get("text")) >= 8]
    r = max(rs, key=substance) if rs else None
    return q, ({"a": r["author"], "x": excerpt(r.get("text"), 200)} if r else None)


def pick(items, now, skip_boards=()):
    """items: [(story, discussion, pre id)]. Returns the talk.json dict."""
    out = {"t": int(now), "top": [], "n": {}}
    scored = []
    for s, d, sid in items:
        v, n, people = score(d)
        out["n"][sid] = n
        if v and not s.get("bait") and s["boards"][0] not in skip_boards:
            scored.append((v, s, d, sid, n, people))
    scored.sort(key=lambda x: -x[0])
    boards = set()
    for v, s, d, sid, n, people in scored:
        if s["boards"][0] in boards:
            continue
        q, r = highlight(d)
        if not q:
            continue
        boards.add(s["boards"][0])
        out["top"].append({"k": s["key"], "pre": sid, "h": s["title"], "b": s["boards"][0], "n": n, "a": people,
                           "p": list(dict.fromkeys(t.get("source", "") for t in d["threads"] if t.get("comments"))),
                           "q": q, **({"r": r} if r else {}), "v": v})
        if len(out["top"]) >= MAX:
            break
    return out
