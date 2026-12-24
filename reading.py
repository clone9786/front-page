"""The Reading Room's daily pieces, fetched at build time (never from the reader's browser). All free, no keys.

  novels     public-domain books from Project Gutenberg, each read ONCE, cut into ten-minute installments and
             kept in ./books (its own actions/cache entry, never in git). A book is never asked for again.
  poem       one short classic a day (PoetryDB, public domain)
  long read  one piece a week, on Sunday, from the editors' picks at Longreads (headline, blurb and link)
  art        one highlight a day from the Cleveland Museum of Art's open access API (CC0): the museum's
             own words, plus Wikipedia's on the artist and the movement. Never pottery or tableware (b's rule).

Every part keeps its last good copy, and a failure never sinks a build.
"""
import html
import json
import os
import random
import re
import time
import urllib.parse
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

WORDS = 2200        # about ten minutes
BOOKS_PER_BUILD = 3  # the shelf fills over a few builds instead of asking Gutenberg for everything at once
BOOK_VERSION = {120: 2, 2554: 2}  # part of the file name (1 if not listed): bump a book here to have it cut again

# Gutenberg number, title, author, year, one line on why. The title is checked against the file itself.
SHELF = [
    (345, "Dracula", "Bram Stoker", 1897, "Told in diaries, letters and telegrams, so it feels like evidence. Made for a page a night."),
    (1184, "The Count of Monte Cristo", "Alexandre Dumas", 1844, "The great revenge story. It first ran as a newspaper serial, exactly like this."),
    (2852, "The Hound of the Baskervilles", "Arthur Conan Doyle", 1902, "Holmes, a moor, and something with very large footprints."),
    (64317, "The Great Gatsby", "F. Scott Fitzgerald", 1925, "Short, sharp, and better than you remember from school."),
    (84, "Frankenstein", "Mary Shelley", 1818, "She was eighteen when she started it. The monster does a lot of the talking."),
    (36, "The War of the Worlds", "H. G. Wells", 1898, "Every alien invasion movie starts here."),
    (120, "Treasure Island", "Robert Louis Stevenson", 1883, "Where nearly everything you think you know about pirates comes from."),
    (43, "The Strange Case of Dr. Jekyll and Mr. Hyde", "Robert Louis Stevenson", 1886, "A week of reading, and a master class in holding back a reveal."),
    (174, "The Picture of Dorian Gray", "Oscar Wilde", 1890, "Gothic horror with the best dialogue in the genre."),
    (175, "The Phantom of the Opera", "Gaston Leroux", 1910, "Stranger and scarier than the musical, and written like a true-crime report."),
    (2554, "Crime and Punishment", "Fyodor Dostoyevsky", 1866, "You know who did it. The suspense is all inside his head."),
    (2701, "Moby-Dick", "Herman Melville", 1851, "Funny, weird and enormous. Far easier in ten-minute pieces."),
]
GUTENBERG = ["https://www.gutenberg.org/cache/epub/{0}/pg{0}.txt", "https://www.gutenberg.org/ebooks/{0}.txt.utf-8"]

NUM = r"(?:[IVXLCDM]+|\d+|(?i:one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|last|the (?:first|second|third|last)))"
HEAD = re.compile(r"^(?:(?i:chapter|letter|book|part|volume|stave)\s+" + NUM + r"\b.{0,90}|"
                  r"(?i:prologue|epilogue|preface|the preface|introduction|conclusion|etymology|extracts)\b.{0,40}|(?:[IVXLCDM]{1,7}|\d{1,3})\.?(?:\n[A-Z].{0,90})?)$", re.S)
PART = re.compile(r"^((?i:book|part|volume)\s+" + NUM + r"|(?i:epilogue))\b")
CAPS = re.compile(r"^[A-Z0-9][A-Z0-9 ,.'’“”\"—:;!?&-]{3,80}$")


def today_et(now=None):
    return datetime.fromtimestamp(now or time.time(), ZoneInfo("America/New_York"))


# ------------------------------------------------------------------ novels
def paragraphs(text):
    """The book itself (Gutenberg's notes cut off), one string per paragraph. Verse and letters keep their lines."""
    text = text.replace("\ufeff", "").replace("\r\n", "\n")
    m = re.search(r"\*\*\*\s*START OF TH.*?\*\*\*", text, re.S)
    if m:
        text = text[m.end():]
    m = re.search(r"\*\*\*\s*END OF TH", text)
    if m:
        text = text[:m.start()]
    text = re.sub(r"\[(?:Illustration|Transcriber)[^\]]*\]", "", text)
    out = []
    for p in re.split(r"\n\s*\n", text):
        lines = [l.strip() for l in p.split("\n") if l.strip()]
        if not lines:
            continue
        verse = len(lines) >= 2 and max(map(len, lines[:-1])) < 48
        out.append(("\n" if verse else " ").join(lines))
    return out


def words(ps):
    return sum(len(p.split()) for p in ps)


def chapters(ps):
    """[(heading, paragraphs)]. Tables of contents and title pages fall away: they're headings with no text under them."""
    def cut(is_head):
        secs = []
        for p in ps:
            if is_head(p):
                secs.append([re.sub(r"\s+", " ", p).strip(" ."), []])
            elif secs:
                secs[-1][1].append(p)
        return secs
    secs = cut(lambda p: bool(HEAD.match(p)))
    if sum(1 for _, b in secs if words(b) > 300) < 3:
        secs = cut(lambda p: bool(CAPS.match(p)) and "\n" not in p)
    # "CHAPTER I" / "The Old Sea-dog": a short line right under a bare number is the chapter's name.
    out, part = [], ""
    for h, b in secs:
        if b and re.match(r"[A-Z’' ]*(?:PREFACE|INTRODUCTION)\.?$", b[0]):   # it sits right under the contents list's last line
            h, b, part = b[0], b[1:], ""
        m = PART.match(h)
        if m and words(b) < 60:   # "PART TWO" on its own page: say so in front of each of its chapters
            part = re.sub(r"[A-Za-z]+", lambda x: x[0] if re.fullmatch(r"[IVXLCDM]+", x[0]) else x[0].capitalize(), m.group(1)) + ", "
            continue
        if m:
            part = ""
        if not PART.match(h) and re.match(r"(?i:preface|the preface|prologue|conclusion)", h):
            part = ""
        if len(b) > 1 and len(h.split()) <= 3 and len(b[0].split()) <= 12 and not re.search(r"[.,;:!?”\"]$", b[0].replace("Dr.", "Dr")) and b[0][:1].isupper():
            h, b = h + ": " + re.sub(r"\s+", " ", b[0]), b[1:]
        if words(b) >= 60:
            out.append((part + nice(re.sub(r"^([IVXLCDM]+|\d+)(?:(?=$|[:.])|\.? (?=[A-Z]))", lambda x: "Chapter " + x[1] + (": " if x[0] != x[1] else ""), h)), b))
    while out and words(out[0][1]) < 150:   # leftovers of a title page
        out.pop(0)
    return out


def nice(h):
    """CHAPTER IV: JONATHAN HARKER'S JOURNAL -> Chapter IV: Jonathan Harker's Journal"""
    def w(m):
        x = m.group(0)
        if x in ("OF", "THE", "A", "AN", "AND", "IN", "AT", "TO", "ON", "BY", "FOR", "WITH", "FROM") and m.start() and h[m.start() - 2] not in ":.":
            return x.lower()
        return x if re.fullmatch(r"[IVXLCDM]+", x) else x[0] + x[1:].lower()
    if h.upper() != h:
        return re.sub(r"^[A-Z]{4,}\b", lambda m: m.group(0).capitalize(), h)
    return re.sub(r"[A-Za-z]+(?:['’][A-Za-z]+)?", w, h)


def installments(text):
    out, hold = [], None
    for h, b in chapters(paragraphs(text)):
        h = nice(h)
        if hold:                              # a very short chapter rides with the next one
            h, b = hold[0] + " and " + h, hold[1] + ["\u2042 " + h] + b
            hold = None
        n = words(b)
        if n < 700:
            hold = (h, b)
            continue
        parts = max(1, round(n / WORDS))
        size, cur, got, k = n / parts, [], 0, 1
        for p in b:
            cur.append(p)
            got += len(p.split())
            if got >= size * k and k < parts:
                out.append({"t": h + f", part {k} of {parts}", "p": cur})
                cur, k = [], k + 1
        if cur:
            out.append({"t": h + (f", part {k} of {parts}" if parts > 1 else ""), "p": cur})
    if hold:
        out.append({"t": hold[0], "p": hold[1]})
    return out


def books(folder, get_text, log=print):
    """The shelf, from ./books; books not there yet are fetched, a few per build."""
    os.makedirs(folder, exist_ok=True)
    shelf = []
    # A few of the missing ones, picked at random so one book that can't be read never blocks the rest.
    missing = [b[0] for b in SHELF if not os.path.exists(os.path.join(folder, f"{b[0]}-v{BOOK_VERSION.get(b[0], 1)}.json"))]
    ask = set(random.sample(missing, min(BOOKS_PER_BUILD, len(missing))))
    for num, title, author, year, why in SHELF:
        path = os.path.join(folder, f"{num}-v{BOOK_VERSION.get(num, 1)}.json")
        parts = None
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    parts = json.load(f)
            except ValueError:
                parts = None
        if parts is None and num in ask:
            for u in GUTENBERG:
                try:
                    text = get_text(u.format(num))
                    if max(re.findall(r"[a-z]+", title.lower()), key=len) not in text[:4000].lower():
                        raise ValueError("a different book came back")
                    parts = installments(text)
                    if len(parts) < 5:
                        raise ValueError(f"only {len(parts)} installments; couldn't find its chapters")
                    with open(path, "w", encoding="utf-8") as f:
                        json.dump(parts, f, ensure_ascii=False, separators=(",", ":"))
                    log(f"  novel: {title}, {len(parts)} installments, {sum(words(p['p']) for p in parts)} words; first: {parts[0]['t']}; last: {parts[-1]['t']}")
                    break
                except Exception as e:
                    parts = None
                    log(f"  novel: {title}: {type(e).__name__} {e}")
        if parts:
            shelf.append({"id": num, "title": title, "by": author, "year": year, "why": why, "n": len(parts), "parts": parts})
    return shelf


# ------------------------------------------------------------------ poem
def poem(get_json):
    for p in sorted(get_json("https://poetrydb.org/random/25"), key=lambda p: abs(int(p.get("linecount") or 99) - 16)):
        lines = [l.rstrip().replace("--", "—") for l in p.get("lines") or []]
        full = [l for l in lines if l]
        if 4 <= len(full) <= 30 and p.get("title") and p.get("author"):
            return {"title": p["title"], "by": p["author"], "lines": lines}
    return None


# ------------------------------------------------------------------ the long read
def longread(items, before):
    """The newest editors' pick that hasn't had its Sunday yet."""
    for it in sorted(items, key=lambda x: -x["ts"]):
        body = re.sub(r"\s+", " ", it.get("body") or "").strip()
        if it["url"] in before or len(body) < 120 or re.search(r"top 5|best of|newsletter|this week in|podcast", it["title"], re.I):
            continue
        cut = body[:520]
        if len(body) > 520:
            cut = cut.rsplit(" ", 1)[0] + "…"
        return {"title": it["title"], "url": it["url"], "by": it.get("author") or "", "x": cut, "image": it.get("image")}
    return None


# ------------------------------------------------------------------ art
ART = "https://openaccess-api.clevelandart.org/api/artworks/?"
ART_FIELDS = "id,title,creators,creation_date,technique,type,culture,description,did_you_know,current_location,images,url,measurements"
ART_TYPES = {"Painting", "Sculpture", "Print", "Drawing", "Photograph", "Portrait Miniature", "Mask"}
POTS = re.compile(r"\b(pottery|ceramics?|earthenware|stoneware|porcelain|vessel|vase|jar|jug|bowl|cup|plate|dish|teapot|tableware|furniture|chair|textile)\b", re.I)
# Words in the museum's text that name a movement or a period -> its Wikipedia page. First match wins.
MOMENTS = [("Post-Impressionis", "Post-Impressionism"), ("Impressionis", "Impressionism"), ("Cubis", "Cubism"), ("Surrealis", "Surrealism"), ("Expressionis", "Expressionism"), ("Fauvis", "Fauvism"),
           ("Pre-Raphaelite", "Pre-Raphaelite Brotherhood"), ("Hudson River School", "Hudson River School"), ("Symbolis", "Symbolism (arts)"), ("Neoclassic", "Neoclassicism"), ("Rococo", "Rococo"),
           ("Baroque", "Baroque"), ("Mannerist", "Mannerism"), ("Romantic movement", "Romanticism"), ("Romanticism", "Romanticism"), ("Realist", "Realism (arts)"), ("Realism", "Realism (arts)"), ("Caravaggi", "Caravaggisti"),
           ("Renaissance", "Renaissance art"), ("Gothic", "Gothic art"), ("Romanesque", "Romanesque art"), ("Byzantine", "Byzantine art"), ("ukiyo-e", "Ukiyo-e"), ("Zen", "Zen"), ("Edo period", "Edo period"),
           ("Song dynasty", "Song dynasty"), ("Ming dynasty", "Ming dynasty"), ("Tang dynasty", "Tang dynasty"), ("Chola", "Chola dynasty"), ("Mughal", "Mughal painting"), ("Gandhara", "Gandhara"), ("Buddhis", "Buddhist art"),
           ("Cycladic", "Cycladic art"), ("Hellenistic", "Hellenistic art"), ("Yoruba", "Yoruba art"), ("Benin", "Benin Bronzes"), ("Maya", "Maya art"), ("Pharaoh", "Art of ancient Egypt"), ("Greek", "Ancient Greek art"), ("Roman", "Roman art")]


def clean(t):
    return re.sub(r"\s+\n|\n\s+", "\n", re.sub(r"[ \t]+", " ", html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"</p>\s*<p[^>]*>|<br\s*/?>", "\n", t or ""))))).strip()


def art_pool(get_json):
    """The Cleveland Museum of Art's highlights that are free to use (CC0) and come with the museum's own story."""
    d = get_json(ART + urllib.parse.urlencode({"cc0": 1, "has_image": 1, "highlight": 1, "limit": 1000, "fields": ART_FIELDS}))
    pool = []
    for a in d.get("data") or []:
        text, img = clean(a.get("description")), a.get("images") or {}
        web, big = (img.get("web") or {}).get("url"), (img.get("print") or {}).get("url")
        if not web or a.get("type") not in ART_TYPES or len(text) < 300 or POTS.search(f"{a.get('technique')} {a.get('title')}"):
            continue
        who = next((c for c in a.get("creators") or [] if c.get("role") == "artist"), {})
        full = f"{who.get('description') or ''} {(a.get('culture') or [''])[0]} {text}"
        name = re.sub(r"\s*\(.*", "", who.get("description") or "")
        pool.append({"id": a["id"], "title": a["title"], "artist": name, "about": clean(who.get("biography") or ""), "date": a.get("creation_date") or "", "from": (a.get("culture") or [""])[0],
                     "medium": a.get("technique") or "", "size": (a.get("measurements") or "").split(";")[0].split("(")[0].strip(), "x": text, "fact": clean(a.get("did_you_know")), "type": a["type"],
                     "style": next((p for w, p in MOMENTS if w in full), ""), "on": a.get("current_location") or "", "img": web, "big": big or web, "url": a.get("url") or ""})
    return pool


def wiki(title, get_json):
    """Wikipedia's opening lines about a person or a movement, or None. Skips disambiguation pages."""
    if not title:
        return None
    try:
        d = get_json("https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"), safe=""))
    except Exception:
        return None
    if d.get("type") != "standard" or not d.get("extract"):
        return None
    return {"t": d.get("title") or title, "x": d["extract"][:900], "u": ((d.get("content_urls") or {}).get("desktop") or {}).get("page")}


def art_today(pool, day, seen, get_json):
    left = [a for a in pool if a["id"] not in seen] or pool
    if not left:
        return None
    a = dict(random.Random("art" + day).choice(sorted(left, key=lambda x: x["id"])))
    a["who"] = wiki(a["artist"], get_json) if a["artist"] and not re.search(r"unknown|unidentified|anonymous|workshop|follower|attributed", a["artist"], re.I) else None
    a["moment"] = wiki(a["style"], get_json)
    return a


# ------------------------------------------------------------------ all of it
def fetch(old, folder, get_json, get_text, get_longreads, now=None, log=print):
    """old is the last build's copy (cache.json). Returns the new one, plus the shelf with its text."""
    r = dict(old or {})
    d = today_et(now)
    day, sunday = d.strftime("%Y-%m-%d"), (d - timedelta(days=(d.weekday() + 1) % 7)).strftime("%Y-%m-%d")

    def part(name, key, stamp, make):
        if (r.get(name) or {}).get(key) == stamp:
            return
        try:
            v = make()
            if v:
                r[name] = dict(v, **{key: stamp})
            else:
                log(f"  reading: nothing usable for the {name}")
        except Exception as e:
            log(f"  reading: {name}: {type(e).__name__} {e}")

    part("poem", "day", day, lambda: poem(get_json))

    def lr():
        v = longread(get_longreads(), r.get("long_seen") or [])
        if v:
            r["long_seen"] = ((r.get("long_seen") or []) + [v["url"]])[-60:]
        return v
    part("long", "week", sunday, lr)

    def art():
        if not r.get("art_pool") or "big" not in r["art_pool"][0] or time.time() - r.get("art_at", 0) > 30 * 86400:
            pool = art_pool(get_json)
            if pool:
                r["art_pool"], r["art_at"] = pool, int(time.time())
        v = art_today(r.get("art_pool") or [], day, set(r.get("art_seen") or []), get_json)
        if v:
            r["art_seen"] = ((r.get("art_seen") or []) + [v["id"]])[-200:]
        return v
    if "big" not in (r.get("art") or {}):   # from before the switch to Cleveland (Chicago's pictures can't be shown on other sites)
        r.pop("art", None)
    part("art", "day", day, art)
    try:
        shelf = books(folder, get_text, log)
    except Exception as e:
        log(f"  novels: {type(e).__name__} {e}")
        shelf = []
    return r, shelf


def write(r, shelf, out):
    """data/read.json (what the Reading Room opens with) and data/n/<book>/<installment>.json."""
    for b in shelf:
        folder = os.path.join(out, "data", "n", str(b["id"]))
        os.makedirs(folder)
        for i, p in enumerate(b["parts"]):
            with open(os.path.join(folder, f"{i + 1}.json"), "w", encoding="utf-8") as f:
                json.dump(p, f, ensure_ascii=False, separators=(",", ":"))
    data = {k: r[k] for k in ("poem", "long", "art") if r.get(k)}
    data["books"] = [{k: v for k, v in b.items() if k != "parts"} for b in shelf]
    with open(os.path.join(out, "data", "read.json"), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    return data
