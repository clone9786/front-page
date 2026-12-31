"""Front Page: a personal, Reddit-style reader that runs on this PC.

Standard library only. Run:  python frontpage.py
Then open http://localhost:8765 (the launcher does this for you).

Pulls stories from Lemmy, Hacker News and RSS into boards, and builds a
discussion view from real comments (plus an optional, labeled AI take).
Votes, saves, hides and mutes are stored locally in state.json.
"""
import html
import hashlib
import http.client
import json
import secrets
import socket
import math
import os
import re
import sys
import threading
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request
import zlib
import webbrowser
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(HERE, "config.json")
STATE_PATH = os.path.join(HERE, "state.json")
KEY_PATH = os.path.join(HERE, "phone_key.txt")
AI_KEY_PATH = os.path.join(HERE, "ai_key.txt")
STATE_LOCK = threading.Lock()
REFRESHING = {"on": False}
CACHE_PATH = os.environ.get("FP_CACHE") or os.path.join(HERE, "cache.json")
VERSION = "0.9"
UA = "FrontPage/0.9 (personal feed reader)"

LOCK = threading.Lock()
CACHE = {"stories": [], "health": [], "fetched_at": 0, "rss_items": []}
AI_CACHE = {}


# ---------------------------------------------------------------- utilities

def load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


HOST_LIMITS = {}
HOST_LOCK = threading.Lock()


def _host_sem(url):
    host = urllib.parse.urlsplit(url).netloc
    with HOST_LOCK:
        if host not in HOST_LIMITS:
            # be polite: max 4 requests at once per site, 2 for lemmy.world (it rate-limits hard) and MetaFilter (small)
            HOST_LIMITS[host] = threading.Semaphore(2 if host == "lemmy.world" or host.endswith("metafilter.com") else 4)
        return HOST_LIMITS[host]


def read_all(r, seconds):
    """Read a whole response, but give up after `seconds` in all. A socket's own timeout starts over with every
    few bytes, so a site that trickles its answer could hold a build until the 20-minute limit killed it."""
    end, parts = time.monotonic() + seconds, []
    while True:
        chunk = r.read1(65536)
        if not chunk:
            break
        parts.append(chunk)
        if time.monotonic() > end:
            raise TimeoutError(f"still sending after {seconds} s")
    if getattr(r, "length", None):  # cut off early: read() would say so, read1() doesn't
        raise http.client.IncompleteRead(b"".join(parts), r.length)
    return b"".join(parts)


# How many requests each site has refused to the end (rate limit) or left hanging in this update. After HOST_GIVE_UP
# of them the rest aren't sent, and those sources show their last good copy. Without this, one evening when Google
# News turned us away, 130 searches each waited and retried in line until the 20-minute limit killed the build.
HOST_GIVE_UP = 4
HOST_REFUSED = {}


class HostBusy(OSError):
    pass


def _refused(host):
    with HOST_LOCK:
        HOST_REFUSED[host] = n = HOST_REFUSED.get(host, 0) + 1
    if n == HOST_GIVE_UP:
        print(f"  GAVE UP on {host} for this update: {n} requests refused or timed out", flush=True)


def http_get(url, timeout=20, accept="application/json", tries=5, extra=None):
    req = urllib.request.Request(url, headers=dict({"User-Agent": UA, "Accept": accept}, **(extra or {})))
    host = urllib.parse.urlsplit(url).netloc
    for attempt in range(tries):
        with _host_sem(url):
            if HOST_REFUSED.get(host, 0) >= HOST_GIVE_UP:
                raise HostBusy(f"{host} is turning requests away; asking again next update")
            try:
                with urllib.request.urlopen(req, timeout=timeout) as r:
                    return read_all(r, max(60, timeout * 3))
            except urllib.error.HTTPError as e:
                body = ""
                if e.code == 400:
                    try:
                        body = e.read(400).decode("utf-8", "replace")
                    except Exception:
                        pass
                # Lemmy answers a rate limit with HTTP 400 "rate_limit_error", not 429
                limited = e.code in (429, 502, 503) or "rate_limit" in body
                if not limited or attempt == tries - 1:
                    if limited:
                        _refused(host)
                    if body:
                        raise urllib.error.HTTPError(url, e.code, f"{e.reason}: {body[:120]}", e.headers, None)
                    raise
            except OSError as e:
                if isinstance(e, TimeoutError) or isinstance(getattr(e, "reason", None), TimeoutError):
                    _refused(host)
                raise
        time.sleep(3 * (2 ** attempt))  # 3, 6, 12, 24 s


def get_json(url, timeout=20, tries=5):
    return json.loads(http_get(url, timeout, tries=tries).decode("utf-8", "replace"))


class _Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []

    def handle_starttag(self, tag, attrs):
        if tag in ("p", "br", "li", "div"):
            self.out.append("\n\n" if tag == "p" else "\n")
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self._href = href

    def handle_endtag(self, tag):
        if tag == "a" and getattr(self, "_href", None):
            self.out.append(" (" + self._href + ")")
            self._href = None

    def handle_data(self, data):
        self.out.append(data)


def html_to_text(s):
    if not s:
        return ""
    p = _Text()
    try:
        p.feed(s)
    except Exception:
        return re.sub(r"<[^>]+>", " ", s)
    text = "".join(p.out)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def norm_url(u):
    if not u:
        return ""
    try:
        p = urllib.parse.urlsplit(u.strip())
    except ValueError:
        return u
    host = p.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    if host.startswith("m."):
        host = host[2:]
    q = urllib.parse.parse_qsl(p.query)
    q = [(k, v) for k, v in q if not k.lower().startswith(("utm_", "fbclid", "gclid", "ref"))]
    path = p.path.rstrip("/")
    return host + path + ("?" + urllib.parse.urlencode(q) if q else "")


def domain(u):
    try:
        h = urllib.parse.urlsplit(u).netloc.lower()
        return h[4:] if h.startswith("www.") else h
    except ValueError:
        return ""


def iso_to_ts(s):
    if not s:
        return time.time()
    try:
        s = s.replace("Z", "+00:00")
        d = datetime.fromisoformat(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.timestamp()
    except ValueError:
        pass
    try:
        return parsedate_to_datetime(s).timestamp()
    except (TypeError, ValueError):
        return time.time()


# ------------------------------------------------------------------ sources

def fetch_hn_front(src, cfg):
    data = get_json("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=60")
    return [hn_hit(h) for h in data.get("hits", [])]


def fetch_hn_search(src, cfg):
    since = int(time.time() - cfg.get("max_age_days", 4) * 86400)
    q = urllib.parse.quote(src["query"].replace(" OR ", " "))
    url = ("https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=40"
           f"&query={q}&optionalWords={q}&numericFilters=created_at_i>{since},points>5")
    data = get_json(url)
    return [hn_hit(h) for h in data.get("hits", [])]


def hn_hit(h):
    oid = h.get("objectID")
    link = h.get("url") or f"https://news.ycombinator.com/item?id={oid}"
    return {
        "id": f"hn:{oid}",
        "title": h.get("title") or h.get("story_title") or "(untitled)",
        "url": link,
        "source": "Hacker News",
        "source_kind": "hn",
        "author": h.get("author"),
        "score": h.get("points") or 0,
        "comments": h.get("num_comments") or 0,
        "ts": h.get("created_at_i") or time.time(),
        "thread_url": f"https://news.ycombinator.com/item?id={oid}",
        "body": html_to_text(h.get("story_text") or ""),
    }


RESOLVED = {}  # topic query -> list of community names (cached for the session + cache.json)


def resolve_lemmy_topic(inst, query, how_many):
    ck = f"{inst}|{query}|{how_many}"
    hit = RESOLVED.get(ck)
    # Kept 3 to 9 days, a different length for each topic. When they all ran out together, one build a day asked
    # about 200 questions at once, ran into the server's rate limit and took 11 to 13 minutes.
    if hit and time.time() - hit["at"] < 86400 * (3 + zlib.crc32(ck.encode()) % 144 / 24):
        return hit["names"]
    url = (f"https://{inst}/api/v3/search?q={urllib.parse.quote(query)}&type_=Communities"
           "&listing_type=All&sort=TopAll&limit=20")
    try:
        data = get_json(url, tries=2 if hit else 5)
    except Exception:
        if hit:  # the old answer is still good; ask again next time
            return hit["names"]
        raise
    rows = []
    want = re.sub(r"[^a-z0-9]", "", query.lower())
    for cv in data.get("communities", []):
        c = cv.get("community", {})
        if c.get("nsfw") or c.get("removed") or c.get("deleted"):
            continue
        hay = re.sub(r"[^a-z0-9]", "", ((c.get("name") or "") + " " + (c.get("title") or "")).lower())
        if want not in hay:
            continue
        host = urllib.parse.urlsplit(c.get("actor_id", "")).netloc or inst
        subs = (cv.get("counts") or {}).get("subscribers") or 0
        posts = (cv.get("counts") or {}).get("posts") or 0
        if posts < 5:
            continue
        rows.append((subs, f"{c.get('name')}@{host}"))
    rows.sort(reverse=True)
    names = [n for _, n in rows[:how_many]]
    RESOLVED[ck] = {"at": time.time(), "names": names}
    return names


def fetch_lemmy_topic(src, cfg):
    inst = src.get("instance", "lemmy.world")
    names = resolve_lemmy_topic(inst, src["query"], src.get("communities", 2))
    if not names:
        if src.get("optional"):  # a best-effort replacement for an old subreddit: absent is fine, not an error
            raise SkipSource(f"no Lemmy community for '{src['query']}' yet")
        raise LookupError(f"no Lemmy community found for '{src['query']}'")
    out = []
    for n in names:
        out += fetch_lemmy({"instance": inst, "community": n, "limit": src.get("limit", 25)}, cfg)
    return out


def fetch_news(src, cfg):
    # A quiet subject can look further back: its max_age_days, when that's more than the usual 3 days.
    q = urllib.parse.quote(f'{src["query"]} when:{max(3, src.get("max_age_days", 3))}d')
    url = f"https://news.google.com/rss/search?q={q}&hl=en-US&gl=US&ceid=US:en"
    return fetch_rss({"url": url, "name": src.get("name") or "News: " + src["query"],
                      "keywords": src.get("keywords", []), "limit": src.get("limit", 20)}, cfg)


def bsky_post_to_story(p):
    rec = p.get("record", {})
    handle = p.get("author", {}).get("handle", "?")
    rkey = p.get("uri", "").rsplit("/", 1)[-1]
    ext = ((p.get("embed") or {}).get("external") or {})
    text = rec.get("text", "")
    title = ext.get("title") or (text.split("\n")[0][:140] if text else "(post)")
    return {
        "id": "bsky:" + p.get("uri", ""),
        "title": title,
        "url": ext.get("uri") or f"https://bsky.app/profile/{handle}/post/{rkey}",
        "source": "Bluesky",
        "source_kind": "bsky",
        "author": handle,
        "score": (p.get("likeCount") or 0) + 2 * (p.get("repostCount") or 0),
        "comments": p.get("replyCount") or 0,
        "ts": iso_to_ts(rec.get("createdAt") or p.get("indexedAt")),
        "thread_url": f"https://bsky.app/profile/{handle}/post/{rkey}",
        "body": text,
        "image": ext.get("thumb") or next((i.get("thumb") for i in ((p.get("embed") or {}).get("images") or [])), None),
    }


BSKY = {"jwt": None, "at": 0}


class SkipSource(Exception):
    pass


def bsky_token():
    login = dict(load_json(CONFIG_PATH, {}).get("bluesky_login") or {})
    # the hosted build passes these in as repository secrets instead of config.json
    login["handle"] = os.environ.get("FP_BSKY_HANDLE") or login.get("handle")
    login["app_password"] = os.environ.get("FP_BSKY_APP_PASSWORD") or login.get("app_password")
    if not login.get("handle") or not login.get("app_password"):
        return None
    if BSKY["jwt"] and time.time() - BSKY["at"] < 3600:
        return BSKY["jwt"]
    body = json.dumps({"identifier": login["handle"], "password": login["app_password"]}).encode()
    req = urllib.request.Request("https://bsky.social/xrpc/com.atproto.server.createSession", data=body,
                                 headers={"content-type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        BSKY["jwt"] = json.loads(r.read())["accessJwt"]
        BSKY["at"] = time.time()
    return BSKY["jwt"]


def bsky_search(params):
    """Bluesky search needs a login since 2025; skip quietly without one."""
    tok = bsky_token()
    if not tok:
        raise SkipSource("off: add a Bluesky handle + app password in config.json to turn on")
    req = urllib.request.Request("https://bsky.social/xrpc/app.bsky.feed.searchPosts?" + params,
                                 headers={"Authorization": "Bearer " + tok, "User-Agent": UA,
                                          "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read())


def fetch_bsky_search(src, cfg):
    q = urllib.parse.quote(src["query"])
    since = datetime.fromtimestamp(time.time() - 3 * 86400, timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    d = bsky_search(f"q={q}&sort=top&limit=40&since={since}")
    out = []
    for p in d.get("posts", []):
        st = bsky_post_to_story(p)
        if src.get("links_only", True) and not ((p.get("embed") or {}).get("external")):
            continue
        if st["score"] < src.get("min_likes", 10):
            continue
        out.append(st)
    return out


BAD_HOMES = {}  # home instance -> when it failed (or didn't speak the Lemmy API); retried after an hour


def lemmy_posts(inst, comm, limit):
    """Read a community's posts from its own home server when it lives elsewhere (spreads the load
    off lemmy.world, which rate-limits hard, and the home copy has the full comment threads),
    falling back to the configured instance. Returns (instance_used, data)."""
    local, _, home = comm.partition("@")
    if home and home != inst and time.time() - BAD_HOMES.get(home, 0) > 3600:
        url = (f"https://{home}/api/v3/post/list?type_=All&sort=Hot&limit={limit}"
               f"&community_name={urllib.parse.quote(local)}")
        try:
            data = get_json(url, timeout=12, tries=1)
            if isinstance(data, dict) and isinstance(data.get("posts"), list):
                return home, data
        except Exception:
            pass
        BAD_HOMES[home] = time.time()
    name = comm if "@" in comm else f"{comm}@{inst}"
    url = (f"https://{inst}/api/v3/post/list?type_=All&sort=Hot&limit={limit}"
           f"&community_name={urllib.parse.quote(name)}")
    return inst, get_json(url)


def fetch_lemmy(src, cfg):
    comm = src["community"]
    inst, data = lemmy_posts(src["instance"], comm, src.get("limit", 40))
    out = []
    for pv in data.get("posts", []):
        p = pv.get("post", {})
        c = pv.get("counts", {})
        cr = pv.get("creator", {})
        if p.get("nsfw") or (pv.get("community") or {}).get("nsfw"):
            continue  # the site is public, on GitHub: never carry a post its own community marks NSFW
        out.append({
            "id": f"lemmy:{inst}:{p.get('id')}",
            "title": p.get("name") or "(untitled)",
            "url": p.get("url") or p.get("ap_id"),
            "source": "!" + comm.split("@")[0],
            "source_kind": "lemmy",
            "author": cr.get("name"),
            "author_since": iso_to_ts(cr.get("published")),
            "score": c.get("score") or 0,
            "comments": c.get("comments") or 0,
            "ts": iso_to_ts(p.get("published")),
            "thread_url": f"https://{inst}/post/{p.get('id')}",
            "body": (p.get("body") or "")[:4000],
            "nsfw": bool(p.get("nsfw")),
            "image": p.get("thumbnail_url") or (p.get("url") if IMG_EXT.search(p.get("url") or "") else None),
        })
    return out


XML_NS = {"a": "http://www.w3.org/2005/Atom",
          "content": "http://purl.org/rss/1.0/modules/content/",
          "dc": "http://purl.org/dc/elements/1.1/",
          "media": "http://search.yahoo.com/mrss/",
          "wfw": "http://wellformedweb.org/CommentAPI/",
          "slash": "http://purl.org/rss/1.0/modules/slash/"}

IMG_RE = re.compile(r'<img[^>]+src="(https?://[^"]+)"', re.I)
IMG_EXT = re.compile(r"\.(jpe?g|png|webp|gif)(\?|$)", re.I)


def rss_image(it, desc_raw):
    """Best picture for a feed item: media:content / media:thumbnail / enclosure, else the first <img>."""
    for path in ("media:content", "media:group/media:content", "media:thumbnail", "media:group/media:thumbnail"):
        for el in it.findall(path, XML_NS):
            u = el.get("url")
            typ = el.get("type") or ""
            if u and (typ.startswith("image") or el.get("medium") == "image" or path.endswith("thumbnail")
                      or (not typ and not el.get("medium") and IMG_EXT.search(u))):
                return u
    enc = it.find("enclosure")
    if enc is not None and (enc.get("type") or "").startswith("image"):
        return enc.get("url")
    m = IMG_RE.search(desc_raw or "")
    if m and not re.search(r"(pixel|feedburner|doubleclick|gravatar|1x1|emoji)", m.group(1), re.I):
        return html.unescape(m.group(1))
    return None


def _xml_text(el, *names):
    for n in names:
        found = el.find(n, XML_NS)
        if found is not None:
            if found.text and found.text.strip():
                return found.text.strip()
            href = found.get("href")
            if href:
                return href
    return ""


def xml_repair(raw):
    """Fix the usual ways a feed breaks XML: a bare '&', control characters, junk before the first tag."""
    t = raw.decode("utf-8", "replace")
    t = t[t.find("<"):] if "<" in t else t
    t = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", t)
    t = re.sub(r"&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#x[0-9a-fA-F]+);)", "&amp;", t)
    # HTML-only named entities aren't defined in XML; turn them into characters
    t = re.sub(r"&([a-zA-Z][a-zA-Z0-9]*);", lambda m: m.group(0) if m.group(1) in ("amp", "lt", "gt", "quot", "apos")
               else html.unescape(m.group(0)).replace("&", "&amp;").replace("<", "&lt;"), t)
    return t.encode("utf-8")


def fetch_rss(src, cfg):
    try:
        raw = http_get(src["url"], accept="application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5")
    except urllib.error.HTTPError as e:
        # Some WordPress firewalls answer feed readers with 406/415; ask the way a browser would (same honest UA).
        if e.code not in (403, 406, 415):
            raise
        raw = http_get(src["url"], accept="text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", tries=1,
                       extra={"Accept-Language": "en-US,en;q=0.9"})
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        root = ET.fromstring(xml_repair(raw))
    ns = XML_NS
    items = root.findall(".//item") or root.findall(".//a:entry", ns)
    keywords = [k.lower() for k in src.get("keywords", [])]
    out = []
    for i, it in enumerate(items[:src.get("limit", 50)]):
        title = _xml_text(it, "title", "a:title")
        if not title:
            continue
        publisher = it.find("source")
        pub_name = publisher.text.strip() if publisher is not None and publisher.text else None
        if pub_name and title.endswith(" - " + pub_name):
            title = title[: -len(" - " + pub_name)]
        link = _xml_text(it, "link", "a:link")
        alt = it.find("a:link[@rel='alternate']", ns)
        if alt is not None and alt.get("href"):
            link = alt.get("href")
        desc_raw = (_xml_text(it, "content:encoded", "description", "a:content", "a:summary"))
        date = _xml_text(it, "pubDate", "dc:date", "a:published", "a:updated")
        author = _xml_text(it, "dc:creator", "author", "a:author/a:name")
        body = re.sub(r"\s*\(https?://[^)\s]+\)", "", html_to_text(desc_raw))[:1500]
        if "news.google.com" in src["url"]:
            body = ""  # Google News descriptions only repeat the headline and a tracking link
        if keywords and not any(k in (title + " " + body).lower() for k in keywords):
            continue
        # WordPress and similar sites publish each post's reader comments as a feed (wfw:commentRss).
        cfeed = _xml_text(it, "wfw:commentRss")
        try:
            ncom = int(_xml_text(it, "slash:comments") or 0)
        except ValueError:
            ncom = 0
        out.append({
            "id": "rss:" + norm_url(link or (src["url"] + "#" + str(i))),
            "title": html.unescape(title),
            "url": link,
            "source": pub_name or src.get("outlet") or src.get("name") or domain(src["url"]),
            "feed": src.get("name"),
            "pub_domain": domain(publisher.get("url")) if pub_name and publisher.get("url") else None,
            "source_kind": "rss",
            "author": author,
            "score": 0,
            "comments": 0,
            "cfeed": cfeed if cfeed.startswith("http") else None,
            "ccount": ncom if cfeed.startswith("http") else 0,
            "ts": iso_to_ts(date),
            "thread_url": link,
            "body": body,
            "_links": re.findall(r'href="(https?://[^"]+)"', desc_raw or ""),
            "image": None if "news.google.com" in src["url"] else rss_image(it, desc_raw),
        })
    return out


# ------------------------------------------------------------------ MetaFilter
# A small, moderated community (members paid a one-time $5 to join, which keeps bots out) with unusually
# thoughtful comments. Its public RSS feeds are read like any feed; each post's comments come from its own
# feed (<site>/<id>/rss), at build time only (the site doesn't allow reading from other pages).
MEFI_RE = re.compile(r"https?://(www|ask|fanfare|metatalk)\.metafilter\.com/(\d+)(?:/|$)")
MEFI_NAMES = {"www": "MetaFilter", "ask": "Ask MetaFilter", "fanfare": "FanFare", "metatalk": "MetaTalk"}


def fetch_mefi(src, cfg):
    out = []
    for it in fetch_rss(dict(src, type="rss"), cfg):
        m = MEFI_RE.match(it.get("url") or "")
        if not m:
            continue
        host, pid = m.groups()
        ext = [l for l in it.get("_links") or [] if "metafilter.com" not in l]
        it.update({"id": f"mefi:{host}:{pid}", "thread_url": it["url"], "url": ext[0] if ext and host == "www" else it["url"],
                   "source": src.get("name") or MEFI_NAMES[host], "source_kind": "mefi", "cfeed": None, "ccount": 0})
        out.append(it)
    return out


# Comment feeds (MetaFilter threads, WordPress posts): flat, oldest first. Each feed is read at most once
# every 80 minutes, kept in cache.json (cfeeds) for 4 days, so a busy build doesn't hammer small sites.
CFEED_FRESH, CFEED_KEEP = 80 * 60, 4 * 86400


def comment_feed_tree(url):
    memo = CACHE.setdefault("cfeeds", {})
    hit = memo.get(url)
    if hit and time.time() - hit["at"] < CFEED_FRESH:
        return hit["c"]
    raw = http_get(url, accept="application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5", tries=2)
    try:
        root = ET.fromstring(raw)
    except ET.ParseError:
        root = ET.fromstring(xml_repair(raw))
    items = root.findall(".//item")
    anchored = any("#" in _xml_text(it, "link") for it in items)
    out = []
    for it in items:
        if anchored and "#" not in _xml_text(it, "link"):
            continue  # the post itself, not a comment
        title = _xml_text(it, "title")
        m = re.search(r"\bby:?\s+(.+?)\s*$", title, re.I)
        author = _xml_text(it, "dc:creator") or (m.group(1) if m else "")
        text = html_to_text(_xml_text(it, "content:encoded", "description"))
        if not text or not author:
            continue
        out.append({"author": html.unescape(author), "text": text, "ts": iso_to_ts(_xml_text(it, "pubDate", "dc:date")),
                    "score": None, "replies": []})
    out.sort(key=lambda c: c["ts"] or 0)
    memo[url] = {"at": time.time(), "c": out}
    for k in [k for k, v in memo.items() if time.time() - v["at"] > CFEED_KEEP]:
        memo.pop(k, None)
    return out


# ------------------------------------------------------------------ 4chan (picture boards only)
# 4chan's API rules: at most one request a second, If-Modified-Since on every request, and say the
# pictures come from 4chan with a link (the gallery header does). We read the catalog plus a few
# threads per build, about 7 requests every half hour, and link to 4chan's own image server.
CHAN_LOCK = threading.Lock()
CHAN_LAST = [0.0]


def chan_get(url):
    """GET a 4chan API URL politely. Remembers Last-Modified and the body in CACHE so a 304 reuses it."""
    memo = CACHE.setdefault("chan_http", {})
    old = memo.get(url)
    headers = {"User-Agent": UA, "Accept": "application/json"}
    if old and old.get("lm"):
        headers["If-Modified-Since"] = old["lm"]
    with CHAN_LOCK:
        wait = CHAN_LAST[0] + 1.1 - time.time()
        if wait > 0:
            time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as r:
                data = chan_slim(json.loads(r.read().decode("utf-8", "replace")))
                lm = r.headers.get("Last-Modified")
        except urllib.error.HTTPError as e:
            if e.code == 304 and old:
                return old["data"]
            raise
        finally:
            CHAN_LAST[0] = time.time()
    memo[url] = {"lm": lm, "data": data}
    return data


CHAN_KEEP = ("no", "sticky", "closed", "sub", "com", "time", "tim", "ext", "w", "h", "tn_w", "tn_h")


def chan_slim(data):
    """Keep only what the gallery uses, so remembered copies stay small in cache.json."""
    def post(p):
        q = {k: p[k] for k in CHAN_KEEP if k in p}
        if "com" in q:
            q["com"] = q["com"][:300]
        return q
    if isinstance(data, dict):
        return {"posts": [post(p) for p in data.get("posts", [])]}
    return [{"threads": [dict(post(t), last_replies=[post(r) for r in t.get("last_replies") or []])
                         for t in page.get("threads", [])]} for page in data]


# Only 4chan's worksafe boards may ever be read (GitHub's rules bar adult content from this public site).
CHAN_WORKSAFE = {"wg", "w", "p", "out", "diy", "ck", "an", "toy", "po", "n", "g", "lit", "sci", "his", "tv", "sp", "vg", "v"}
CHAN_PIC = (".jpg", ".jpeg", ".png", ".webp")


def chan_title(op):
    t = html.unescape(op.get("sub") or "") or html_to_text(op.get("com") or "").strip().split("\n")[0][:80]
    return t.strip() or "Wallpapers"


def fetch_fourchan(src, cfg):
    """Full-size pictures from a worksafe 4chan board (e.g. /wg/ Wallpapers), one story per picture."""
    b = src["board"]
    if b not in CHAN_WORKSAFE:
        raise SkipSource(f"/{b}/ is not one of 4chan's worksafe boards")
    cat = chan_get(f"https://a.4cdn.org/{b}/catalog.json")
    threads = [t for page in cat for t in page.get("threads", []) if not t.get("sticky") and not t.get("closed")]
    min_w = src.get("min_width", 1280)
    per_thread, total = src.get("per_thread", 25), src.get("limit", 120)
    picked = threads[:src.get("threads", 6)]
    out, live, stats = [], set(), {"threads": len(picked), "thread_errors": 0, "posts": 0, "pics": 0, "small": 0}
    for t in picked:
        live.add(f"https://a.4cdn.org/{b}/thread/{t['no']}.json")
        try:
            posts = chan_get(f"https://a.4cdn.org/{b}/thread/{t['no']}.json").get("posts", [])
        except Exception as e:
            stats["thread_errors"] += 1
            stats["last_error"] = f"{type(e).__name__}: {e}"[:120]
            posts = [t] + (t.get("last_replies") or [])
        stats["posts"] += len(posts)
        title = chan_title(posts[0] if posts else t)
        allpics = [p for p in posts if p.get("tim") and (p.get("ext") or "").lower() in CHAN_PIC]
        pics = [p for p in allpics if p.get("w", 0) >= min_w]
        stats["pics"] += len(pics)
        stats["small"] += len(allpics) - len(pics)
        for p in sorted(pics, key=lambda p: -p.get("time", 0))[:per_thread]:
            full = f"https://i.4cdn.org/{b}/{p['tim']}{p['ext']}"
            out.append({
                "id": f"4chan:{b}:{p['no']}", "title": title, "url": full,
                "source": src.get("name") or f"4chan /{b}/", "source_kind": "4chan", "feed": f"4chan/{b}",
                "author": None, "score": 0, "comments": 0, "ts": p.get("time") or t.get("time") or time.time(),
                "thread_url": f"https://boards.4chan.org/{b}/thread/{t['no']}#p{p['no']}", "body": "",
                "image": f"https://i.4cdn.org/{b}/{p['tim']}s.jpg", "w": p.get("w"), "h": p.get("h"),
                "tw": p.get("tn_w"), "th": p.get("tn_h"),
            })
    # forget remembered threads that fell off the catalog, so cache.json doesn't grow
    memo = CACHE.get("chan_http", {})
    for u in [u for u in memo if u.startswith(f"https://a.4cdn.org/{b}/thread/") and u not in live]:
        memo.pop(u, None)
    out.sort(key=lambda x: -x["ts"])
    if out:
        stats["newest_h"] = round((time.time() - out[0]["ts"]) / 3600, 1)
        stats["oldest_h"] = round((time.time() - out[-1]["ts"]) / 3600, 1)
    print(f"  4chan /{b}/: {json.dumps(stats)}", flush=True)
    return out[:total]


FETCHERS = {"hn_front": fetch_hn_front, "hn_search": fetch_hn_search,
            "lemmy": fetch_lemmy, "lemmy_topic": fetch_lemmy_topic, "rss": fetch_rss,
            "news": fetch_news, "bsky_search": fetch_bsky_search, "fourchan": fetch_fourchan, "mefi": fetch_mefi}


def source_label(src):
    t = src["type"]
    if t == "lemmy":
        return f"Lemmy !{src['community']}@{src['instance']}"
    if t == "rss":
        return f"RSS {src.get('name') or src['url']}"
    if t == "hn_search":
        return f"HN search '{src['query']}'"
    if t == "lemmy_topic":
        names = RESOLVED.get(f"{src.get('instance', 'lemmy.world')}|{src['query']}|{src.get('communities', 2)}", {}).get("names")
        return f"Lemmy topic '{src['query']}'" + (f" -> {', '.join(names)}" if names else "")
    if t == "news":
        return f"News search '{src['query']}'"
    if t == "bsky_search":
        return f"Bluesky search '{src['query']}'"
    if t == "fourchan":
        return f"4chan /{src['board']}/"
    if t == "mefi":
        return f"MetaFilter {src.get('name') or src['url']}"
    return "HN front page"


# ------------------------------------------------------------------ refresh

STOP = set("""the a an and or of to in on for with from by at as is are was were be been it its this that these
those after over into about than then out up new says said will can could would should may not no but how why what
who when where which more most just your you our their his her they them we us he she has have had do does did
amid after before during against under first last next year years week day today says report reports
january february march april may june july august september october november december what's here's""".split())


def title_tokens(t):
    return {w for w in re.findall(r"[a-z0-9']+", (t or "").lower().replace("\u2019", "'"))
            if len(w) > 2 and w not in STOP and not w.isdigit()}


def cluster(stories):
    """Fold stories about the same event (similar titles, close in time) into one entry."""
    toks = [set() if s.get("source_kind") == "4chan" else title_tokens(s["title"]) for s in stories]
    index = {}
    for i, ts in enumerate(toks):
        for w in ts:
            index.setdefault(w, []).append(i)
    parent = list(range(len(stories)))
    size = [1] * len(stories)

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i, ts in enumerate(toks):
        if len(ts) < 3:
            continue
        counts = {}
        for w in ts:
            lst = index[w]
            if len(lst) > 40:  # very common word (e.g. "football"), not informative
                continue
            for j in lst:
                if j > i:
                    counts[j] = counts.get(j, 0) + 1
        for j, shared in counts.items():
            if shared < 3 or abs(stories[i]["ts"] - stories[j]["ts"]) > 36 * 3600:
                continue
            jac = shared / len({w for w in ts | toks[j] if len(index[w]) <= 40})
            if (shared >= 4 and jac >= 0.35) or jac >= 0.5:
                a, b = find(i), find(j)
                # cap: stops topic chains (e.g. every fantasy column); newsroom feeds may gather more outlets
                cap = 10 if stories[i]["source_kind"] == "rss" and stories[j]["source_kind"] == "rss" else 6
                if a != b and size[a] + size[b] <= cap:
                    parent[b] = a
                    size[a] += size[b]
    groups = {}
    for i in range(len(stories)):
        groups.setdefault(find(i), []).append(stories[i])
    out = []
    for g in groups.values():
        g.sort(key=lambda s: (s["comments"] > 0, s["norm"]), reverse=True)
        lead = g[0]
        for other in g[1:]:
            lead["related"].append({"title": other["title"], "source": other["source"], "url": other["url"],
                                    "thread_url": other["thread_url"], "id": other["id"],
                                    "comments": other["comments"], "desk": other.get("desk"), "ts": other.get("ts")})
            lead["related"] += other.get("related", [])
            lead["also"] += other["also"]
            lead["comments"] += other["comments"]
            for b in other["boards"]:
                if b not in lead["boards"]:
                    lead["boards"].append(b)
            lead["norm"] = max(lead["norm"], other["norm"])
        out.append(lead)
    return out


# ---- importance --------------------------------------------------------------------------
# How much a story matters, from free signals only: how many separate outlets cover it, whether it
# comes from a newsroom or is one person's post, how much real discussion it drew (kept internal,
# never shown), and a nudge down for listicles, deals and "anyone else...?" posts. The front page
# still gives every board its turn; this decides which of a board's stories it puts forward.
TRUSTED = {
    "apnews.com", "reuters.com", "bbc.co.uk", "bbc.com", "nytimes.com", "wsj.com", "washingtonpost.com",
    "theguardian.com", "npr.org", "text.npr.org", "bloomberg.com", "ft.com", "economist.com", "axios.com",
    "politico.com", "propublica.org", "theatlantic.com", "newyorker.com", "latimes.com", "semafor.com",
    "cbsnews.com", "nbcnews.com", "abcnews.go.com", "cnbc.com", "aljazeera.com", "time.com", "usatoday.com",
    "arstechnica.com", "theverge.com", "wired.com", "techcrunch.com", "404media.co", "krebsonsecurity.com",
    "nature.com", "science.org", "quantamagazine.org", "scientificamerican.com", "nasa.gov", "spacenews.com",
    "espn.com", "nfl.com", "nhl.com", "mlb.com", "nba.com", "theathletic.com", "si.com", "cbssports.com",
    "post-gazette.com", "triblive.com", "wesa.fm", "publicsource.org", "wtae.com", "wpxi.com",
    "variety.com", "deadline.com", "hollywoodreporter.com", "indiewire.com", "pitchfork.com",
    "billboard.com", "rollingstone.com", "marketwatch.com", "lawfaremedia.org", "anthropic.com", "openai.com",
    "simonwillison.net",
}
SOFT_RE = re.compile(r"gift guide|\bdeals?\b|on sale|% off|promo code|bonus code|sponsored|how to watch|where to (?:watch|stream)"
                     r"|horoscope|\brecipes?\b|\bquiz\b|wordle|connections hint|\branked\b|\btop \d+\b|\b\d+ best\b"
                     r"|best songs of the week|start 'em|sit 'em", re.I)
# A running match page ("Aston Villa vs Liverpool LIVE"): fine on its board, not the day's top story.
MATCH_LIVE_RE = re.compile(r"\bvs?\b\.?.*\blive\b(?!\s+(?:in|at|on)\b)", re.I)
PERSONAL_RE = re.compile(r"^(?:i|i'm|im|i've|my|me|we|our|anyone|does anyone|has anyone|is it just me"
                         r"|what's your|what is your|help|psa|rant)\b", re.I)
# Bait: headlines written to make you angry or curious rather than tell you what happened. They still show,
# but rank lower, and the page says so ("rage-bait headline", "teaser headline").
RAGE_RE = re.compile(r"(?i:\b(?:slams?|slammed|blasts|rips|eviscerates|trashes|mocks|roasts"
                     r"|lambasts|savages|bashes|humiliates)\s+(?:back\s+at\s+)?)['\"‘“]?[A-Z]"
                     r"|(?i:\b(?:claps|fires|hits|lashes|strikes|snaps)\s+(?:back|out)\b|\bgoes off on\b|\bmelts? ?down\b|\bunhinged\b"
                     r"|\bsparks? (?:outrage|fury|backlash)|\boutrage (?:over|as|after)\b|\b(?:furious|livid|seething|fuming)\b"
                     r"|\bhumiliat\w*|\bepic takedown\b|\bdestroyed by\b|\bslammed (?:for|over|as)\b|\binternet (?:is )?(?:furious|outraged)\b)")
TEASE_RE = re.compile(r"you won'?t believe|you'?ll never guess|what happen(?:ed|s) next|\bhere'?s (?:why|what|how|the reason)"
                      r"|\bthis is (?:why|what|how)\b|\bthe reason why\b|will (?:shock|blow|surprise|amaze) you|\bshocking\b|jaw-?dropping"
                      r"|mind-?blowing|\bcan'?t stop\b|everyone(?:'s| is) talking|\b(?:goes|went|going) viral\b|breaks the internet"
                      r"|internet (?:is )?(?:losing it|reacts|can'?t)|you need to (?:see|know|watch|hear)|before it'?s too late"
                      r"|one (?:simple|weird) trick|nobody (?:is talking|expected|saw)|wait (?:until|till) you see|not what you think"
                      r"|the answer (?:may|will) surprise|\bthe truth about\b", re.I)


def bait(title):
    """'rage-bait', 'teaser' or None, from the headline alone."""
    t = title or ""
    if RAGE_RE.search(t):
        return "rage-bait"
    shout = len([w for w in re.findall(r"\b[A-Z]{5,}\b", t)]) >= 2 or "!!" in t or "?!" in t or "!?" in t
    if TEASE_RE.search(t) or shout:
        return "teaser"
    return None


def is_self_post(s):
    """A post with no outside link: a text, photo or meme post on the community itself."""
    url, kind = s.get("url") or "", s.get("source_kind")
    if kind == "lemmy":
        return not url or url == s.get("thread_url") or bool(re.search(r"/post/\d+$", url)) or bool(IMG_EXT.search(url))
    if kind in ("hn", "bsky"):
        return url == s.get("thread_url")
    return False


NAME_RE = re.compile(r"\b[A-Z][\w\u2019'-]{3,}")
NAME_STOP = {"season", "first", "video", "trailer", "official", "report", "watch", "review", "news", "week",
             "today", "says", "after", "with", "from", "this", "that", "what", "when", "where", "will", "your",
             "their", "about", "over", "into", "here", "more", "best", "year", "game", "games", "live", "update",
             "updates", "december", "january", "november", "monday", "tuesday", "wednesday", "thursday", "friday",
             "saturday", "sunday", "breaking", "exclusive", "opinion", "analysis", "photos", "how", "why", "the"}


def buzz(stories, window_h=36, max_stories=25):
    """How many separate sources are naming the same person, place or thing right now. Clustering only
    joins near-identical headlines; this catches the follow-ups ("Trump congratulates Eisenkot",
    "Eisenkot's rise sends oil prices up") so a story the press is chasing counts as big.
    A name counts only if it never shows up as an ordinary lowercase word in any headline (so "Reveals"
    in a Title Case headline doesn't), and only if it's rising: more stories in the last day and a half
    than in the days before, so everyday topics like "Pittsburgh" don't count."""
    now = time.time()
    lower = set()
    for s in stories:
        for w in re.findall(r"(?:^|[\s(\u201c\"\u2018-])([a-z][\w\u2019'-]{3,})", s.get("title") or ""):
            lower.add(re.sub(r"[\u2019']s$", "", w))
    names, recent, older = [], {}, {}
    for s in stories:
        ns = set()
        for w in NAME_RE.findall(s.get("title") or ""):
            w = re.sub(r"[\u2019']s$", "", w.lower())
            if w not in NAME_STOP and w not in STOP and w not in lower:
                ns.add(w)
        fresh = now - s.get("ts", 0) < window_h * 3600
        names.append(ns if fresh else set())
        for w in ns:
            if fresh:
                r = recent.setdefault(w, [0, set()])
                r[0] += 1
                r[1].update({s.get("source")} | {x.get("source") for x in s.get("related", [])})
            else:
                older[w] = older.get(w, 0) + 1
    rising = {w for w, (n, _) in recent.items() if 2 <= n <= max_stories and n > 0.6 * older.get(w, 0)}
    return [max([len(recent[w][1]) for w in ns if w in rising] or [1]) for ns in names]


def importance(s, trusted=TRUSTED, buzz_sources=1):
    kind = s.get("source_kind")
    outlets = {s.get("source")} | {a.get("source") for a in s.get("also", [])} | {r.get("source") for r in s.get("related", [])}
    base = {"rss": 1.0, "hn": 1.0, "lemmy": 0.7, "bsky": 0.5}.get(kind, 0.8)
    if is_self_post(s):
        base = 0.3
    dom = (s.get("domain") or "").lower()
    if dom in trusted or any(dom.endswith("." + t) for t in trusted):
        base += 0.5
    coverage = (1.1 * math.log2(max(1, len(outlets))) + 0.3 * max(0, len(s.get("boards", [])) - 1)
                + 0.4 * math.log2(min(max(1, buzz_sources), 8)))
    talk = 0.0 if kind == "rss" else (0.45 * math.log2(1 + min(s.get("norm") or 0, 10))
                                       + 0.2 * math.log2(1 + (s.get("comments") or 0) / 20))
    title = s.get("title") or ""
    penalty = 0.0
    if SOFT_RE.search(title):
        penalty += 0.6
    if MATCH_LIVE_RE.search(title):
        penalty += 1.5
    if PERSONAL_RE.search(title) or (base <= 0.3 and title.rstrip().endswith("?")):
        penalty += 0.5
    if len(title.split()) < 4:
        penalty += 0.4
    b = bait(title)
    if b:
        penalty += 0.9 if b == "rage-bait" else 0.6
    return round(max(0.05, base + coverage + talk - penalty), 2)


def _squash(t):
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())


def sub_coverage(cfg, results):
    """Where each old subreddit went: the sources that replace it, and whether they delivered this run."""
    rows = []
    srcs = []
    for board, src, items, err, dt, stale in results:
        srcs.append({"board": board, "label": source_label(src), "covers": {_squash(x) for x in src.get("covers", [])},
                     "hay": _squash(source_label(src) + " " + json.dumps(src)),
                     "words": set(re.findall(r"[a-z0-9]+", (source_label(src) + " " + json.dumps(src)).lower())),
                     "ok": bool(items), "count": len(items)})
    for b in cfg.get("boards", []):
        for sub in b.get("reddit", []):
            k = _squash(sub.rstrip("."))
            if len(k) < 3:
                continue
            via = [s for s in srcs if k in s["covers"] or k in s["words"] or (len(k) >= 4 and k in s["hay"])]
            live = [s for s in via if s["ok"]]
            rows.append({"sub": sub.rstrip("."), "board": b["name"],
                         "via": [{"source": s["label"], "board": s["board"], "count": s["count"]} for s in live][:4],
                         "status": "direct" if live else "board"})
    rows.sort(key=lambda r: r["sub"].lower())
    return rows


# Feeds that fix themselves. A feed that fails (or comes back empty) HEAL_AFTER updates in a row switches to a
# backup: a news search for its own website, so its board keeps that outlet's stories. It's still tried every
# HEAL_RETRY-th update and switches back by itself once it works. Each switch is logged (heal_log) and shown in Tune.
HEAL_AFTER, HEAL_RETRY, HEAL_EMPTY = 3, 4, True
NO_BACKUP_HOSTS = {"feeds.feedburner.com", "feedproxy.google.com", "news.google.com", "rss.app", "fetchrss.com"}


def backup_for(src):
    """The backup search for a source, or None. Set "backup" in config.json to choose the query, or false for none."""
    if src.get("backup") is False:
        return None
    if src.get("backup"):
        return {"query": src["backup"]}
    if src["type"] != "rss" or not src.get("url"):
        return None
    host = (urllib.parse.urlparse(src["url"]).hostname or "").lower()
    if not host or host in NO_BACKUP_HOSTS:
        return None
    for pre in ("feeds.", "feed.", "rss.", "www."):
        if host.startswith(pre) and host.count(".") > 1:
            host = host[len(pre):]
    return {"query": "site:" + host}


def _run_backup(bk, src, cfg):
    """Fetch a source's backup search; items keep the source's name so votes and mutes still apply."""
    try:
        items = FETCHERS["news"]({"type": "news", "query": bk["query"], "name": src.get("name"),
                                  "keywords": src.get("keywords", []), "limit": src.get("limit", 20),
                                  "max_age_days": src.get("max_age_days", 3)}, cfg)
    except Exception as e:
        return [], f"backup search failed: {type(e).__name__}: {e}"
    for it in items:
        if src.get("name"):
            it["source"] = src["name"]
        it["feed"] = src.get("name") or source_label(src)
    return items, None if items else "backup search found nothing"


def refresh():
    REFRESHING["on"] = True
    try:
        _refresh()
    finally:
        REFRESHING["on"] = False


def _refresh():
    HOST_REFUSED.clear()
    cfg = load_json(CONFIG_PATH, {})
    jobs = []
    for b in cfg.get("boards", []):
        for s in b.get("sources", []):
            jobs.append((b["name"], s))

    with LOCK:
        heal = {k: dict(v) for k, v in (CACHE.get("heal") or {}).items()}
        heal_log = list(CACHE.get("heal_log") or [])

    def run(job):
        board, src = job
        t0 = time.time()
        sk = board + "|" + json.dumps(src, sort_keys=True)
        h = heal.get(sk) or {}
        bk = backup_for(src)
        # A source on its backup is still tried every HEAL_RETRY-th update, and switches back once it works.
        if h.get("backup") and bk and h.get("tries", 0) % HEAL_RETRY:
            h["tries"] = h.get("tries", 0) + 1
            heal[sk] = h
            return board, src, *_run_backup(bk, src, cfg), time.time() - t0
        try:
            items, err = FETCHERS[src["type"]](src, cfg), None
        except SkipSource as e:
            return board, src, [], "SKIP " + str(e), time.time() - t0
        except Exception as e:  # keep going when one source is down
            items, err = [], f"{type(e).__name__}: {e}"
        # An empty feed counts too, unless it filters by keywords (those are often empty on a quiet day).
        bad = err is not None or (HEAL_EMPTY and src["type"] == "rss" and not items and not src.get("keywords"))
        if not bad:
            if h.get("backup"):
                heal_log.append({"t": int(time.time()), "board": board, "source": source_label(src), "what": "restored"})
            heal.pop(sk, None)
            return board, src, items, None, time.time() - t0
        h["fails"] = h.get("fails", 0) + 1
        h["tries"] = h.get("tries", 0) + 1
        h["last_error"] = err or "the feed came back empty"
        heal[sk] = h
        if bk and h["fails"] >= HEAL_AFTER:
            if not h.get("backup"):
                h.update(backup=True, since=int(time.time()), tries=1)
                heal_log.append({"t": int(time.time()), "board": board, "source": source_label(src), "what": "backup",
                                 "why": h["last_error"][:120], "via": bk["query"]})
            got, berr = _run_backup(bk, src, cfg)
            if got:
                return board, src, got, None, time.time() - t0
        return board, src, items, err, time.time() - t0

    with ThreadPoolExecutor(max_workers=16) as ex:
        results = list(ex.map(run, jobs))

    # If a source is down (or the PC is offline), keep showing what it had last time instead of losing it.
    with LOCK:
        last = dict(CACHE.get("last_items") or {})
    new_last = {}
    fixed = []
    for board, src, items, err, dt in results:
        sk = board + "|" + json.dumps(src, sort_keys=True)
        if err is None:
            new_last[sk] = [dict(i, body=(i.get("body") or "")[:600]) for i in items]
            fixed.append((board, src, items, None, dt, False))
        else:
            old = last.get(sk, [])
            if old and not err.startswith("SKIP "):
                new_last[sk] = old
                fixed.append((board, src, [dict(i) for i in old], err, dt, True))
            else:
                fixed.append((board, src, [], err, dt, False))

    cutoff = time.time() - cfg.get("max_age_days", 4) * 86400
    merged = {}
    health = []
    rss_items = []
    for board, src, items, err, dt, stale in fixed:
        skipped = bool(err and err.startswith("SKIP "))
        hh = heal.get(board + "|" + json.dumps(src, sort_keys=True)) or {}
        health.append({"source": source_label(src), "board": board, "skipped": skipped,
                       "ok": err is None, "count": len(items),
                       "error": err[5:] if skipped else (err + " (showing last good copy)" if stale else err),
                       "seconds": round(dt, 1)})
        if hh.get("backup") and err is None:
            health[-1]["backup"] = backup_for(src)["query"]
            health[-1]["since"] = hh.get("since")
        # per-source normalisation so a 30-point Lemmy post can compete with a 400-point HN post
        scores = sorted(i["score"] for i in items if i["score"] > 0)
        median = scores[len(scores) // 2] if scores else 1
        for it in items:
            if it["source_kind"] == "rss":
                rss_items.append({"title": it["title"], "url": it["url"], "source": it["source"],
                                  "author": it["author"], "ts": it["ts"], "body": it["body"][:600],
                                  "links": [norm_url(l) for l in it.get("_links", [])]})
            if it["ts"] < (time.time() - src["max_age_days"] * 86400 if "max_age_days" in src else cutoff):
                continue
            it.pop("_links", None)
            if src.get("desk"):
                it["desk"] = src["desk"]
            it["norm"] = (it["score"] / median) if it["score"] > 0 else 0.6
            key = norm_url(it["url"]) or it["id"]
            if key in merged:
                m = merged[key]
                if board not in m["boards"]:
                    m["boards"].append(board)
                if it["id"] == m["id"] or any(a["id"] == it["id"] for a in m["also"]):
                    continue
                m["also"].append({"source": it["source"], "thread_url": it["thread_url"],
                                  "score": it["score"], "comments": it["comments"], "id": it["id"]})
                m["norm"] = max(m["norm"], it["norm"]) + 0.25 * min(m["norm"], it["norm"])
                m["comments"] += it["comments"]
                if it.get("desk") and m.get("desk") in (None, "top"):
                    m["desk"] = it["desk"]
                if not m.get("image") and it.get("image"):
                    m["image"] = it["image"]
                m["score"] = max(m["score"], it["score"])
            else:
                it["boards"] = [board]
                it["also"] = []
                it["related"] = []
                it["key"] = key
                it["domain"] = it.get("pub_domain") or domain(it["url"] or "")
                merged[key] = it
    stories = cluster(list(merged.values()))
    trusted = TRUSTED | set(cfg.get("trusted_domains", []))
    for st, bz in zip(stories, buzz(stories)):
        st["imp"] = importance(st, trusted, bz)
        if bait(st.get("title")):
            st["bait"] = bait(st.get("title"))
    subs = sub_coverage(cfg, fixed)
    with LOCK:
        CACHE["stories"] = stories
        CACHE["health"] = health
        CACHE["subs"] = subs
        CACHE["rss_items"] = rss_items
        CACHE["fetched_at"] = time.time()
        CACHE["resolved"] = RESOLVED
        CACHE["last_items"] = new_last
        live = {b + "|" + json.dumps(x, sort_keys=True) for b, x in jobs}
        CACHE["heal"] = {k: v for k, v in heal.items() if k in live}
        CACHE["heal_log"] = [e for e in heal_log if e["t"] > time.time() - 30 * 86400][-60:]
        CACHE["version"] = VERSION
        save_json(CACHE_PATH, CACHE)


def refresher_loop():
    while True:
        cfg = load_json(CONFIG_PATH, {})
        time.sleep(max(5, cfg.get("refresh_minutes", 45)) * 60)
        try:
            refresh()
        except Exception:
            traceback.print_exc()


# --------------------------------------------------------------- discussion

def hn_tree(item_id):
    data = get_json(f"https://hn.algolia.com/api/v1/items/{item_id}")

    def conv(node, depth):
        out = []
        for ch in node.get("children", []) or []:
            if not ch.get("text"):
                continue
            out.append({"author": ch.get("author") or "[deleted]",
                        "text": html_to_text(ch.get("text")),
                        "ts": ch.get("created_at_i"),
                        "score": None,
                        "replies": conv(ch, depth + 1) if depth < 6 else []})
        return out
    return conv(data, 0)


def lemmy_tree(instance, post_id):
    url = (f"https://{instance}/api/v3/comment/list?post_id={post_id}&sort=Top"
           f"&limit=150&max_depth=8&type_=All")
    data = get_json(url)
    nodes = {}
    roots = []
    rows = data.get("comments", [])
    for cv in rows:
        c = cv.get("comment", {})
        if c.get("deleted") or c.get("removed"):
            continue
        nodes[c["id"]] = {"author": cv.get("creator", {}).get("name") or "?",
                          "author_since": iso_to_ts(cv.get("creator", {}).get("published")),
                          "text": c.get("content") or "",
                          "ts": iso_to_ts(c.get("published")),
                          "score": cv.get("counts", {}).get("score"),
                          "replies": [], "_path": c.get("path", "0")}
    for cid, n in nodes.items():
        parts = n["_path"].split(".")
        parent = int(parts[-2]) if len(parts) > 2 else None
        if parent and parent in nodes:
            nodes[parent]["replies"].append(n)
        else:
            roots.append(n)
    for n in nodes.values():
        n.pop("_path", None)
        n["replies"].sort(key=lambda x: -(x["score"] or 0))
    roots.sort(key=lambda x: -(x["score"] or 0))
    return roots


def bsky_tree(uri):
    d = get_json("https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread"
                 f"?uri={urllib.parse.quote(uri, safe='')}&depth=6")

    def conv(node):
        out = []
        for r in node.get("replies", []) or []:
            p = r.get("post")
            if not p:
                continue
            out.append({"author": p.get("author", {}).get("handle", "?"),
                        "text": p.get("record", {}).get("text", ""),
                        "ts": iso_to_ts(p.get("record", {}).get("createdAt")),
                        "score": p.get("likeCount"),
                        "replies": conv(r)})
        out.sort(key=lambda x: -(x["score"] or 0))
        return out
    return conv(d.get("thread", {}))


def thread_for(source_id):
    kind, _, rest = source_id.partition(":")
    if kind == "bsky":
        return bsky_tree(rest)
    if kind == "hn":
        return hn_tree(rest)
    if kind == "lemmy":
        inst, _, pid = rest.partition(":")
        return lemmy_tree(inst, pid)
    if kind == "mefi":
        host, _, pid = rest.partition(":")
        if host in MEFI_NAMES and pid.isdigit():
            return comment_feed_tree(f"https://{host}.metafilter.com/{pid}/rss")
    if kind == "feed" and rest.startswith("http"):
        return comment_feed_tree(rest)
    return []


def elsewhere(url, exclude_ids):
    """Find the same link being discussed on other platforms."""
    found = []
    errors = []
    if not url:
        return found, errors
    q = urllib.parse.quote(url)

    def hn():
        d = get_json("https://hn.algolia.com/api/v1/search?tags=story&restrictSearchableAttributes=url"
                     f"&query={q}&hitsPerPage=5")
        for h in d.get("hits", []):
            if f"hn:{h['objectID']}" in exclude_ids or norm_url(h.get("url")) != norm_url(url):
                continue
            found.append({"platform": "Hacker News", "title": h.get("title"),
                          "thread_url": f"https://news.ycombinator.com/item?id={h['objectID']}",
                          "id": f"hn:{h['objectID']}",
                          "score": h.get("points"), "comments": h.get("num_comments")})

    def lemmy():
        d = get_json(f"https://lemmy.world/api/v3/search?q={q}&type_=Url&listing_type=All&limit=5")
        for pv in d.get("posts", []):
            p = pv["post"]
            pid = f"lemmy:lemmy.world:{p['id']}"
            if pid in exclude_ids:
                continue
            found.append({"platform": "Lemmy !" + pv.get("community", {}).get("name", "?"),
                          "title": p.get("name"),
                          "thread_url": f"https://lemmy.world/post/{p['id']}", "id": pid,
                          "score": pv.get("counts", {}).get("score"),
                          "comments": pv.get("counts", {}).get("comments")})

    def bsky():
        d = bsky_search(f"q={q}&url={q}&sort=top&limit=25")
        for p in d.get("posts", []):
            rec = p.get("record", {})
            handle = p.get("author", {}).get("handle", "?")
            rkey = p.get("uri", "").rsplit("/", 1)[-1]
            found.append({"platform": "Bluesky", "author": handle,
                          "text": rec.get("text", ""),
                          "thread_url": f"https://bsky.app/profile/{handle}/post/{rkey}",
                          "score": p.get("likeCount"), "comments": p.get("replyCount")})

    for name, fn in (("Hacker News", hn), ("Lemmy", lemmy), ("Bluesky", bsky)):
        try:
            fn()
        except SkipSource:
            pass
        except Exception as e:
            errors.append(f"{name}: {type(e).__name__}: {e}")
    return found, errors


def similar(a, b):
    ta, tb = title_tokens(a), title_tokens(b)
    if not ta or not tb:
        return 0
    return len(ta & tb) / len(ta | tb)


def by_headline(story, exclude_ids):
    """News stories usually have no thread of their own. Look for HN and Lemmy posts about the same story."""
    found, errors = [], []
    toks = sorted(title_tokens(story["title"]), key=len, reverse=True)[:6]
    if len(toks) < 3:
        return found, errors
    q = urllib.parse.quote(" ".join(toks))
    since = int(story["ts"] - 3 * 86400)

    def hn():
        d = get_json(f"https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=10&query={q}"
                     f"&optionalWords={q}&numericFilters=created_at_i>{since},num_comments>2")
        for h in d.get("hits", []):
            hid = f"hn:{h['objectID']}"
            if hid in exclude_ids or similar(h.get("title"), story["title"]) < 0.34:
                continue
            found.append({"platform": "Hacker News", "title": h.get("title"), "id": hid,
                          "thread_url": f"https://news.ycombinator.com/item?id={h['objectID']}",
                          "comments": h.get("num_comments"), "match": "headline"})

    def lemmy():
        d = get_json(f"https://lemmy.world/api/v3/search?q={q}&type_=Posts&listing_type=All&sort=TopWeek&limit=10")
        for pv in d.get("posts", []):
            p = pv["post"]
            pid = f"lemmy:lemmy.world:{p['id']}"
            n = (pv.get("counts") or {}).get("comments") or 0
            if pid in exclude_ids or n < 2 or similar(p.get("name"), story["title"]) < 0.34:
                continue
            found.append({"platform": "Lemmy !" + pv.get("community", {}).get("name", "?"), "title": p.get("name"),
                          "id": pid, "thread_url": f"https://lemmy.world/post/{p['id']}", "comments": n,
                          "match": "headline"})

    for name, fn in (("Hacker News headline search", hn), ("Lemmy headline search", lemmy)):
        try:
            fn()
        except Exception as e:
            errors.append(f"{name}: {type(e).__name__}: {e}")
    return found, errors


def published_takes(url, story_key):
    n = norm_url(url)
    out = []
    with LOCK:
        items = list(CACHE.get("rss_items", []))
    for it in items:
        if norm_url(it["url"]) == n:
            continue
        if n and n in it.get("links", []):
            out.append(it)
    return out[:10]


def flatten(tree, limit=60):
    out = []

    def walk(nodes, depth):
        for n in nodes:
            if len(out) >= limit:
                return
            out.append(("  " * depth) + f"{n['author']}: {n['text'][:700]}")
            walk(n.get("replies", []), depth + 1)
    walk(tree, 0)
    return out


def ai_key():
    cfg = load_json(CONFIG_PATH, {}).get("ai_take", {})
    k = os.environ.get(cfg.get("api_key_env", "ANTHROPIC_API_KEY"))
    if k:
        return k
    try:
        with open(AI_KEY_PATH, "r", encoding="utf-8") as f:
            return f.read().strip() or None
    except FileNotFoundError:
        return None


def call_claude(prompt, max_tokens=8000, effort="low"):
    """One Messages API call over plain HTTP (the app has no third-party packages)."""
    cfg = load_json(CONFIG_PATH, {}).get("ai_take", {})
    key = ai_key()
    if not key:
        raise RuntimeError("no API key set")
    payload = {
        "model": cfg.get("model", "claude-opus-5-5"),
        "max_tokens": max_tokens,
        "output_config": {"effort": cfg.get("effort", effort)},
        "fallbacks": "default",  # if a safety check declines, let the API retry on a fallback model
        "messages": [{"role": "user", "content": prompt}],
    }
    headers = {"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json",
               "anthropic-beta": "server-side-fallback-2026-07-01", "User-Agent": UA}
    for attempt in range(2):
        req = urllib.request.Request("https://api.anthropic.com/v1/messages",
                                     data=json.dumps(payload).encode(), headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                d = json.loads(r.read())
            break
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            if e.code == 401:
                raise RuntimeError("the API key was rejected (401). Check it in Settings.")
            if e.code == 400 and "fallback" in detail.lower() and attempt == 0:
                payload.pop("fallbacks", None)  # account without the fallback beta: plain request
                headers.pop("anthropic-beta", None)
                continue
            if e.code == 400 and "credit" in detail.lower():
                raise RuntimeError("the Anthropic account has no credit left. Add some in the Console.")
            raise RuntimeError(f"HTTP {e.code}: {detail}")
    if d.get("stop_reason") == "refusal":
        raise RuntimeError("Claude declined to analyze this one.")
    text = "".join(b.get("text", "") for b in d.get("content", []) if b.get("type") == "text")
    return text.strip(), d.get("model"), d.get("usage", {})


def ai_take(story, threads):
    cfg = load_json(CONFIG_PATH, {}).get("ai_take", {})
    if not (cfg.get("enabled") or os.environ.get("FP_AI_ON") == "1"):
        return {"status": "off", "text": "The AI take is off. Turn it on in Settings (on the PC)."}
    if not ai_key():
        return {"status": "error", "text": "The AI take is on, but there's no API key yet. Add one in Settings (on the PC)."}
    if story["key"] in AI_CACHE:
        return AI_CACHE[story["key"]]
    lines = []
    for t in threads:
        lines.append(f"--- comments from {t['source']} ---")
        lines += flatten(t["comments"], 50)
    real = sum(1 for l in lines if not l.startswith("---"))
    prompt = (
        "You write a short analysis box for a personal news reader. Readers know it is AI-written; never imitate "
        "a commenter or invent quotes, names or facts. Using only the story and the real comments below, write "
        "four short labeled parts:\n"
        "Summary: two sentences.\nContext: what a reader might be missing (say plainly if you are unsure).\n"
        "The discussion: where commenters agree and where they split, attributing views to 'commenters', not names.\n"
        "Other side: the strongest counter-argument to the prevailing view.\n"
        f"There are {real} real comments. If there are fewer than 5, say the discussion is thin and keep it brief. "
        "Plain text, under 220 words.\n\n"
        f"STORY: {story['title']}\nSOURCE: {story.get('source')}\nLINK: {story.get('url')}\n"
        f"TEXT: {(story.get('body') or '')[:3000]}\n\nCOMMENTS:\n" + "\n".join(lines)[:60000])
    try:
        text, model, usage = call_claude(prompt)
        res = {"status": "ok", "text": text, "model": model, "comments_used": real}
        AI_CACHE[story["key"]] = res
        return res
    except Exception as e:
        return {"status": "error", "text": f"AI take failed: {e}"}


def discussion(key, want_ai=False):
    with LOCK:
        story = next((s for s in CACHE["stories"] if s["key"] == key), None)
    if not story:
        return {"error": "That story has dropped out of the feed. Try Refresh."}
    ids = [{"id": story["id"], "source": story["source"], "thread_url": story["thread_url"]}]
    ids += [{"id": a["id"], "source": a["source"], "thread_url": a["thread_url"]} for a in story["also"]]
    ids += [{"id": r["id"], "source": r["source"], "thread_url": r["thread_url"]}
            for r in story.get("related", []) if r.get("comments")]
    # readers' comments on the article itself, where the site publishes them as a feed
    ids += [{"id": "feed:" + x["cfeed"], "source": x["source"] + " readers", "thread_url": (x.get("url") or "") + "#comments"}
            for x in [story] if x.get("cfeed") and x.get("ccount")]
    seen_ids = set()
    ids = [t for t in ids if not (t["id"] in seen_ids or seen_ids.add(t["id"]))]
    known = {t["id"] for t in ids}
    with ThreadPoolExecutor(max_workers=2) as ex:
        f_else = ex.submit(elsewhere, story.get("url"), known)
        f_head = ex.submit(by_headline, story, known)
        other, err2 = f_else.result()
        head, err3 = f_head.result()
    errors = err2 + err3
    other_ids = {o.get("id") for o in other}
    other += [h for h in head if h["id"] not in other_ids]
    # threads: the story's own, merged copies, then up to 3 matching discussions found elsewhere
    want = [t for t in ids if not t["id"].startswith("rss:")][:8]
    want += [{"id": o["id"], "source": o["platform"], "thread_url": o["thread_url"]}
             for o in sorted([o for o in other if o.get("id")], key=lambda o: -(o.get("comments") or 0))[:3]]

    def get(t):
        try:
            return {"source": t["source"], "thread_url": t["thread_url"], "comments": thread_for(t["id"])}, None
        except Exception as e:
            return None, f"{t['source']}: {type(e).__name__}: {e}"
    threads = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        for th, err in ex.map(get, want):
            if th:
                threads.append(th)
            if err:
                errors.append(err)
    full = dict(story)
    full["body"] = story.get("body", "")
    result = {"story": full, "threads": threads, "elsewhere": other,
              "takes": published_takes(story.get("url"), key), "errors": errors,
              "ai_ready": bool(load_json(CONFIG_PATH, {}).get("ai_take", {}).get("enabled") and ai_key())}
    if want_ai:
        result["ai"] = ai_take(story, threads)
    elif key in AI_CACHE:
        result["ai"] = AI_CACHE[key]
    return result


# ------------------------------------------------------------------- server

def phone_enabled():
    return bool(load_json(CONFIG_PATH, {}).get("phone_access", True))


def phone_key():
    try:
        with open(KEY_PATH, "r", encoding="utf-8") as f:
            k = f.read().strip()
            if k:
                return k
    except FileNotFoundError:
        pass
    k = secrets.token_urlsafe(12)
    with open(KEY_PATH, "w", encoding="utf-8") as f:
        f.write(k)
    return k


def lan_ips():
    ips = []
    try:
        sk = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sk.connect(("192.168.1.1", 80))  # no packet is sent; this just picks the Wi-Fi/Ethernet address
        ips.append(sk.getsockname()[0])
        sk.close()
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips and not ip.startswith("127.") and not ip.startswith("169.254."):
                ips.append(ip)
    except OSError:
        pass
    # Tailscale addresses (100.64.0.0/10) work from anywhere once Tailscale is on the phone
    return sorted(ips, key=lambda ip: (ip.startswith("100."), ip))


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="application/json"):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _local(self):
        return self.client_address[0] in ("127.0.0.1", "::1")

    def _authed(self, qs):
        if self._local():
            return True
        key = phone_key()
        cookie = self.headers.get("Cookie") or ""
        return qs.get("unlock") == key or f"fp_key={key}" in cookie

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        qs = dict(urllib.parse.parse_qsl(u.query))
        if not self._authed(qs):
            return self._send(403, "<h2>Front Page</h2><p>Open the phone link shown on your PC (the Phone button) "
                                   "to unlock this device.</p>", "text/html")
        if qs.get("unlock") and not self._local():
            self.send_response(302)
            self.send_header("Set-Cookie", f"fp_key={phone_key()}; Max-Age=31536000; Path=/; SameSite=Lax")
            self.send_header("Location", "/")
            self.end_headers()
            return
        try:
            if u.path == "/manifest.webmanifest":
                return self._send(200, {"name": "Front Page", "short_name": "Front Page", "start_url": "/",
                                        "display": "standalone", "background_color": "#111317",
                                        "theme_color": "#111317",
                                        "icons": [{"src": "/icon.png", "sizes": "512x512", "type": "image/png"}]},
                                  "application/manifest+json")
            if u.path == "/world.json":
                with open(os.path.join(HERE, "world.json"), "rb") as f:
                    return self._send(200, f.read(), "application/json")
            if u.path == "/moods.css":
                with open(os.path.join(HERE, "moods.css"), "rb") as f:
                    return self._send(200, f.read(), "text/css")
            if u.path in ("/private.js", "/anime.js", "/desk.js", "/context.js", "/topics.js", "/archive.js", "/talk.js", "/swipe.js", "/curve.js", "/versus.js", "/finder.js", "/play.js", "/read.js", "/town.js", "/bus.js", "/film.js", "/flix.json", "/sports.js", "/mission.js", "/puzzles.json", "/kitchen.js", "/almanac.json", "/sideb.js", "/beats.json", "/lingo.js", "/rooms.js", "/lessons.json"):
                with open(os.path.join(HERE, u.path[1:]), "rb") as f:
                    return self._send(200, f.read(), "text/javascript")
            if u.path == "/icon.png":
                with open(os.path.join(HERE, "icon.png"), "rb") as f:
                    body = f.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if u.path == "/api/info":
                port = int(load_json(CONFIG_PATH, {}).get("port", 8765))
                links = [f"http://{ip}:{port}/?unlock={phone_key()}" for ip in lan_ips()] if self._local() else []
                ai = load_json(CONFIG_PATH, {}).get("ai_take", {})
                k = ai_key() if self._local() else None
                return self._send(200, {"version": VERSION, "phone_links": links, "local": self._local(),
                                        "ai_enabled": bool(ai.get("enabled")), "ai_has_key": bool(ai_key()),
                                        "ai_key_hint": ("..." + k[-4:]) if k else "",
                                        "ai_model": ai.get("model", "claude-opus-5-5"),
                                        "phone_enabled": phone_enabled(), "refreshing": REFRESHING["on"]})
            if u.path in ("/", "/index.html"):
                with open(os.path.join(HERE, "frontpage.html"), "rb") as f:
                    return self._send(200, f.read(), "text/html")
            if u.path == "/api/stories":
                cfg = load_json(CONFIG_PATH, {})
                with LOCK:
                    lite = [dict(s, body=(s.get("body") or "")[:400]) for s in CACHE["stories"]]
                    data = {"version": VERSION, "stories": lite, "health": CACHE["health"], "subs": CACHE.get("subs", []), "heal": CACHE.get("heal_log", [])[-20:],
                            "refreshing": REFRESHING["on"],
                            "fetched_at": CACHE["fetched_at"],
                            "boards": [b["name"] for b in cfg.get("boards", [])],
                            "gallery": [b["name"] for b in cfg.get("boards", []) if b.get("gallery")],
                            "separate": [b["name"] for b in cfg.get("boards", []) if b.get("gallery") or b.get("layout")],
                            "newsroom": next((b["name"] for b in cfg.get("boards", []) if b.get("layout") == "news"), None)}
                return self._send(200, data)
            if u.path == "/api/state":
                return self._send(200, load_json(STATE_PATH, {}))
            if u.path == "/api/discussion":
                return self._send(200, discussion(qs.get("key", ""), qs.get("ai") == "1"))
            return self._send(404, {"error": "not found"})
        except Exception as e:
            traceback.print_exc()
            return self._send(500, {"error": str(e)})

    def do_POST(self):
        u = urllib.parse.urlsplit(self.path)
        n = int(self.headers.get("Content-Length") or 0)
        payload = json.loads(self.rfile.read(n) or b"{}")
        if not self._authed({}):
            return self._send(403, {"error": "locked"})
        try:
            if u.path == "/api/state":
                # small patches so the phone and the PC don't overwrite each other's changes
                with STATE_LOCK:
                    st = load_json(STATE_PATH, {})
                    for op in payload.get("ops", []):
                        sec = st.setdefault(op["section"], {} if op.get("key") is not None else [])
                        if op.get("key") is None:
                            st[op["section"]] = op["value"]
                        elif op.get("value") is None:
                            sec.pop(op["key"], None)
                        else:
                            sec[op["key"]] = op["value"]
                    save_json(STATE_PATH, st)
                return self._send(200, {"ok": True})
            if u.path in ("/api/settings", "/api/ai_test"):
                if not self._local():
                    return self._send(403, {"error": "Change settings on the PC."})
                if u.path == "/api/ai_test":
                    try:
                        text, model, _ = call_claude("Reply with exactly: Front Page is connected.", 200, "low")
                        return self._send(200, {"ok": True, "text": text, "model": model})
                    except Exception as e:
                        return self._send(200, {"ok": False, "text": str(e)})
                if "api_key" in payload:
                    with open(AI_KEY_PATH, "w", encoding="utf-8") as f:
                        f.write((payload["api_key"] or "").strip())
                if "ai_enabled" in payload:
                    cfg = load_json(CONFIG_PATH, {})
                    cfg.setdefault("ai_take", {})["enabled"] = bool(payload["ai_enabled"])
                    if cfg["ai_take"].get("model") in (None, "", "claude-sonnet-5-5"):  # old placeholder
                        cfg["ai_take"]["model"] = "claude-opus-5-5"
                    save_json(CONFIG_PATH, cfg)
                return self._send(200, {"ok": True})
            if u.path == "/api/refresh":
                if not REFRESHING["on"]:
                    threading.Thread(target=refresh, daemon=True).start()
                return self._send(200, {"ok": True})
            return self._send(404, {"error": "not found"})
        except Exception as e:
            traceback.print_exc()
            return self._send(500, {"error": str(e)})


def main():
    cfg = load_json(CONFIG_PATH, {})
    port = int(cfg.get("port", 8765))
    cached = load_json(CACHE_PATH, None)
    if cached:
        CACHE.update(cached)
        if cached.get("version") == VERSION:  # older versions matched communities less strictly
            RESOLVED.update(cached.get("resolved") or {})
    if "--fetch-only" in sys.argv:
        refresh()
        for h in CACHE["health"]:
            print(("OK  " if h["ok"] else "ERR ") + f"{h['count']:>3}  {h['source']}" +
                  (f"  -> {h['error']}" if h["error"] else ""))
        print(f"{len(CACHE['stories'])} stories")
        return
    stale = time.time() - CACHE.get("fetched_at", 0) > cfg.get("refresh_minutes", 45) * 60
    if stale or os.path.getmtime(CONFIG_PATH) > CACHE.get("fetched_at", 0):
        print("Fetching fresh stories in the background (about a minute)...")
        threading.Thread(target=refresh, daemon=True).start()
    threading.Thread(target=refresher_loop, daemon=True).start()
    bind = "0.0.0.0" if phone_enabled() else "127.0.0.1"
    try:
        server = ThreadingHTTPServer((bind, port), Handler)
    except OSError:
        print(f"Port {port} is already in use, probably by an older Front Page window.")
        print("Close every Front Page window (or restart the PC) and run Open Front Page.cmd again.")
        input("Press Enter to close...")
        return
    url = f"http://localhost:{port}"
    print(f"Front Page {VERSION} is running at {url}  (close this window to stop it)")
    if phone_enabled():
        for ip in lan_ips():
            print(f"  Phone link: http://{ip}:{port}/?unlock={phone_key()}")
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    server.serve_forever()


if __name__ == "__main__":
    main()
