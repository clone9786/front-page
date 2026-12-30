// Front Page: the Private section (sources b adds, fetchers, the mixed stream). Loaded by frontpage.html
// only when Private is opened, so the main app stays small. Uses the page's globals ($, esc, PV, toast...).
// Nothing here is built, cached or published: sources live in this browser (localStorage.fpPrivate).
(() => { const st = document.createElement("style"); st.textContent = `
.pv-view { position:fixed; inset:0; z-index:70; background:var(--bg); display:flex; flex-direction:column; padding:calc(10px + env(safe-area-inset-top)) 14px calc(14px + env(safe-area-inset-bottom)); }
.pv-view .bar2 { display:flex; gap:8px; align-items:center; }
.pv-view .bar2 .sp { flex:1; }
.pv-view .media { flex:1; min-height:0; display:flex; align-items:center; justify-content:center; margin:10px 0; }
.pv-view .media img, .pv-view .media video { max-width:100%; max-height:100%; object-fit:contain; border-radius:8px; }
.pv-view .cap { font:600 17px/1.3 var(--serif); }
.pv-view .meta a { color:var(--link); }
.pv-h { display:flex; justify-content:space-between; align-items:flex-start; gap:14px; margin:18px 0 14px; }
.pv-h .note { color:var(--faint); font-size:13px; margin:6px 0 0; }
.pv-fav { border:0; background:none; color:var(--faint); font-size:18px; min-width:40px; min-height:40px; cursor:pointer; }
.pv-fav.on { color:var(--accent); }
.pv-hide { border:0; background:none; color:var(--faint); font-size:15px; min-width:40px; min-height:40px; cursor:pointer; }
.pv-hide:hover, .pv-hide:focus-visible { color:var(--text); }
.pv-src { display:flex; align-items:center; gap:8px; margin:0 0 14px; font-size:13px; color:var(--dim); }
.pv-src select { font:inherit; font-size:14px; color:var(--text); background:var(--panel); border:1px solid var(--line); border-radius:999px; padding:8px 14px; max-width:100%; min-height:40px; }
.pv-connect { background:var(--panel); border:1px solid var(--line); border-radius:var(--r); padding:14px 18px; margin:0 0 18px; }
.pv-connect h4 { margin:0 0 6px; }
.pv-direct { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:0 0 14px; }
.pv-direct .note { color:var(--faint); font-size:13px; width:100%; }
.pv-h .btns { display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end; }
.pv-manage { background:var(--panel); border:1px solid var(--line); border-radius:var(--r); padding:14px 18px; margin:0 0 22px; }
.pv-manage h4 { margin:14px 0 6px; font-size:12px; text-transform:uppercase; letter-spacing:.12em; color:var(--dim); }
.pv-manage h4:first-child { margin-top:0; }
.pv-manage p { color:var(--dim); font-size:14px; margin:4px 0 10px; }
.pv-form { display:flex; gap:8px; flex-wrap:wrap; }
.pv-form input { flex:1 1 220px; min-width:0; background:var(--bg); color:var(--text); border:1px solid var(--line); border-radius:999px; padding:8px 14px; font-size:16px; }
.pv-list { list-style:none; padding:0; margin:0; }
.pv-list li { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid var(--line); font-size:14px; min-height:40px; }
.pv-list li:last-child { border-bottom:none; }
.pv-list .t { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.pv-list .t small { color:var(--faint); margin-left:6px; }
.pv-list .st { display:block; color:var(--faint); font-size:13px; white-space:normal; }
.pv-bad { color:var(--accent); }
.pv-manage textarea { width:100%; background:var(--bg); color:var(--text); border:1px solid var(--line); border-radius:var(--r); padding:10px 14px; font-size:16px; font-family:var(--sans); resize:vertical; }
.pv-manage details summary { cursor:pointer; color:var(--link); font-size:14px; min-height:40px; display:flex; align-items:center; }
.pv-seg { display:inline-flex; margin:0 0 18px; }
.pv-view.text .media { display:block; overflow:auto; align-items:stretch; }
.pv-read { max-width:680px; margin:0 auto; font:18px/1.6 var(--serif); }
.pv-read p { margin:0 0 1em; }
.pv-stream { max-width:680px; margin:0 auto; }
.pv-tools { display:flex; gap:8px; margin:0 0 14px; overflow-x:auto; scrollbar-width:none; } .pv-tools .btn { min-height:40px; flex:none; font-size:14px; padding:0 12px; }
.pv-decks { margin-left:10px; }
.pv-wall { max-width:none; display:flex; flex-wrap:wrap; gap:6px; --h:230px; } .pv-wall::after { content:""; flex:1000 0 0; }
.pv-wall .empty, .pv-wall #pvMore { flex:1 0 100%; order:1; }
.pv-wall .pv-tile { border:0; padding:0; }
.pv-tile { flex:var(--r, 1) 1 calc(var(--r, 1) * var(--h)); height:var(--h); max-width:calc(var(--r, 1) * var(--h) * 1.6); padding:0; border:0; }
.pv-tile button { position:relative; display:block; width:100%; height:100%; padding:0; border:0; border-radius:6px; overflow:hidden; background:var(--sunk); color:var(--text); cursor:zoom-in; }
.pv-tile img { width:100%; height:100%; object-fit:contain; display:block; }
.pv-tile i { position:absolute; right:6px; bottom:6px; width:24px; height:24px; border-radius:999px; background:#000a; color:#fff; font:11px/24px var(--sans); text-align:center; }
.pv-tile.words { --r:1.1; } .pv-tile.words button { padding:10px; text-align:left; cursor:pointer; } .pv-tile.words b { font:600 16px/1.25 var(--serif); display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; } .pv-tile.words small { color:var(--dim); font-size:12px; }
.pv-seg { max-width:100%; overflow-x:auto; scrollbar-width:none; } .pv-seg button { flex:none; white-space:nowrap; }
.pv-blur .pv-tile img { filter:blur(28px); }
@media (max-width:900px) { .pv-decks { margin:-8px 0 14px; } .pv-wall { --h:150px; gap:4px; } }
.pv-newer { position:sticky; height:0; z-index:11; display:flex; justify-content:center; align-items:flex-start; }
.pv-newer .btn { box-shadow:var(--shadow); }
.pv-post { padding:14px 0 22px; border-bottom:1px solid var(--line); }
.pv-post .meta { margin:0 0 8px; }
.pv-post .meta .sp { flex:1; }
.pv-post .meta a { color:var(--link); text-decoration:none; }
.pv-post .pv-t { margin:0 0 10px; font-size:16px; overflow-wrap:anywhere; }
.pv-post .hl { font:600 19px/1.25 var(--serif); margin:0 0 6px; }
.pv-post .hl button { all:unset; cursor:pointer; }
.pv-post .dek { color:var(--dim); margin:0 0 10px; }
.pv-m { display:block; width:100%; max-height:85vh; padding:0; border:none; background:none; border-radius:var(--r); overflow:hidden; cursor:zoom-in; }
.pv-m img, .pv-m video { display:block; width:100%; height:100%; max-height:85vh; object-fit:contain; }
.pv-m.gone { display:none; }
.pv-blur .pv-m img, .pv-blur .pv-m video { filter:blur(28px); }
@media (max-width: 900px) { .pv-m { border-radius:0; margin:0 -16px; width:calc(100% + 32px); } .pv-h { flex-direction:column; } .pv-h .btns { justify-content:flex-start; } }`; document.head.appendChild(st); })();
// "pics@example.social", "!pics@example.social" or "https://example.social/c/pics" -> {inst, name}
function pvParse(text) {
  const t = String(text || "").trim();
  let m = t.match(/^https?:\/\/([a-z0-9.-]+\.[a-z]{2,})\/c\/([a-z0-9_]+)(?:@([a-z0-9.-]+\.[a-z]{2,}))?\/?$/i);
  if (m) return {inst: (m[3] || m[1]).toLowerCase(), name: m[2].toLowerCase()};
  m = t.match(/^!?([a-z0-9_]+)@([a-z0-9.-]+\.[a-z]{2,})$/i);
  return m ? {inst: m[2].toLowerCase(), name: m[1].toLowerCase()} : null;
}
// What kind of source a pasted line is. Anything else that is a web address is read as a feed or a page.
function pvDetect(line) {
  const t = String(line || "").trim();
  if (!t || t.startsWith("#")) return null;
  const lem = pvParse(t); if (lem) return {kind: "lemmy", label: "Lemmy", ...lem, key: `lemmy:${lem.name}@${lem.inst}`};
  let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : "https://" + t); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, ""), p = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  // A story site's own tag search, recognized and marked by Search stories (finder.js). Not part of the stream.
  if (u.hash === "#tags") return {kind: "tags", label: "Story tag search", url: u.href.split("#")[0], key: "tags:" + u.href.split("#")[0]};
  if (host === "bsky.app" && p[0] === "profile" && p[1]) {
    if (p[2] === "feed" && p[3]) return {kind: "bsky-feed", label: "Bluesky feed", actor: p[1], rkey: p[3], key: `bsky-feed:${p[1]}/${p[3]}`};
    return {kind: "bsky", label: "Bluesky", actor: p[1], key: `bsky:${p[1]}`};
  }
  if (host === "redgifs.com" && (p[0] === "users" || p[0] === "niches") && p[1]) return {kind: "redgifs", label: "RedGifs", mode: p[0], name: p[1], key: `redgifs:${p[0]}/${p[1]}`};
  if (host === "redgifs.com" && p[0] === "browse" && u.searchParams.get("tags")) return {kind: "redgifs", label: "RedGifs", mode: "tags", name: u.searchParams.get("tags"), key: `redgifs:tags/${u.searchParams.get("tags")}`};
  if (/^boards\.4chan(nel)?\.org$/.test(host) && /^[a-z0-9]{1,6}$/i.test(p[0] || "")) return {kind: "chan", label: "4chan board", board: p[0].toLowerCase(), key: `chan:${p[0].toLowerCase()}`};
  // Picture boards ("boorus"): the common list-page addresses map onto each kind's public API.
  const tags = (u.searchParams.get("tags") || "").trim().replace(/^all$/i, "");
  if (/index\.php$/i.test(u.pathname) && u.searchParams.get("page") === "post" && u.searchParams.get("s") === "list")
    return {kind: "gbooru", label: "Picture board", base: u.origin + u.pathname, host, tags, key: `gbooru:${u.origin + u.pathname}|${tags}`};
  // A gallery index (its searches carry f_search or f_cats): each result is one gallery with a cover.
  if (u.searchParams.has("f_search") || u.searchParams.has("f_cats")) return {kind: "gallery", label: "Galleries", url: u.href, host, tags: (u.searchParams.get("f_search") || "").trim(), key: "gallery:" + u.href};
  if (p.length === 1 && p[0] === "posts") return {kind: "dbooru", label: "Picture board", origin: u.origin, host, tags, key: `dbooru:${u.origin}|${tags}`};
  if (p.length === 1 && /^@[a-z0-9_.]+$/i.test(p[0])) return {kind: "masto", label: "Mastodon", inst: host, user: p[0].slice(1), key: `masto:${p[0]}@${host}`};
  if (p[0] === "tags" && p[1] && p.length === 2) return {kind: "masto-tag", label: "Mastodon tag", inst: host, tag: p[1], key: `masto-tag:${p[1]}@${host}`};
  return {kind: "web", label: "Feed or page", url: u.href, key: "web:" + u.href};
}
function pvMedia(url) {
  const u = String(url || ""), ext = (u.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
  if (ext === "gifv") return {kind: "video", src: u.replace(/\.gifv(\b|$)/i, ".mp4")};
  if (["mp4", "webm", "mov", "m3u8"].includes(ext)) return {kind: "video", src: u};
  if (ext === "gif") return {kind: "gif", src: u};
  if (["jpg", "jpeg", "png", "webp", "avif"].includes(ext)) return {kind: "image", src: u};
  return {kind: "link", src: u};
}
const pvGroup = k => k === "text" ? "stories" : k === "video" || k === "gif" ? "clips" : k === "image" ? "pictures" : "links";
function pvRelayURL(relay, url) { return relay ? relay + (relay.includes("?") ? "&" : "?") + "url=" + encodeURIComponent(url) : ""; }
class PvBlocked extends Error {}
// Read a URL: straight from the site, or through b's relay when the site doesn't allow direct reading.
// At most two requests at a time to any one site, so a long list of links on one site doesn't trip its
// rate limit; a "slow down" (429) answer waits and tries again, up to three times.
const PV_HOST = {}, PV_API = {};
const PV_VIA_RELAY = new Set();
async function pvSlot(host, job) {
  const q = PV_HOST[host] = PV_HOST[host] || {n: 0, wait: []};
  if (q.n >= 2) await new Promise(r => q.wait.push(r));
  q.n++;
  try { return await job(); } finally { q.n--; q.wait.shift()?.(); }
}
async function pvFetch(url, as, headers) {
  const host = new URL(url).hostname;
  const go = (u, h) => pvSlot(host, async () => {
    for (let i = 0; ; i++) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
      try {
        const r = await fetch(u, {signal: c.signal, referrerPolicy: "no-referrer", headers: h || {}});
        // A busy site: wait and retry a few times, but never hold a place in line for long (a long
        // "come back later" used to stall every other request to that site).
        if (r.status === 429 && i < 3) { const w = +r.headers.get("retry-after") || 2 * (i + 1); if (w > 10) throw new Error("the site is busy, try again later"); await new Promise(f => setTimeout(f, w * 1000)); continue; }
        if (!r.ok) throw new Error("the site answered " + r.status); return as === "json" ? await r.json() : await r.text();
      } finally { clearTimeout(t); }
    }
  });
  // 4chan's API only lets 4chan itself read it from a browser; other sites that refused once this visit
  // go straight to the relay too, so a list of many links from one site costs half the requests.
  const relayOnly = /^https:\/\/a\.4cdn\.org\//.test(url) || PV_VIA_RELAY.has(host);
  try { if (relayOnly) throw new TypeError("relay only"); return await go(url, headers); }
  catch (e) {
    if (e.name === "AbortError") throw new Error("timed out");
    if (!(e instanceof TypeError)) throw e;  // a CORS block shows up as a TypeError
    PV_VIA_RELAY.add(host);
    if (!PV.relay) throw new PvBlocked("this site doesn't let other sites read it directly. Set up your private relay below to read it.");
    try { return await go(pvRelayURL(PV.relay, url), headers); }
    catch (e2) { throw new Error("your relay couldn't read it (" + (e2.name === "AbortError" ? "timed out" : e2.message) + ")"); }
  }
}
const pvText = html => { const d = new DOMParser().parseFromString(String(html || ""), "text/html"); return (d.body.textContent || "").replace(/\s+/g, " ").trim(); };
const pvTime = s => (Date.parse(s) || 0) / 1000;
// --- one fetcher per kind; each returns [{title, kind, thumb, src, link, ts, snippet}] ---
const PV_FETCH = {
  async lemmy(s, cur) {
    const page = cur || 1, d = await pvFetch(`https://${s.inst}/api/v3/post/list?community_name=${encodeURIComponent(s.name)}&sort=New&limit=30&page=${page}&show_nsfw=true`, "json");
    return pvPage((d.posts || []).length ? page + 1 : null, (d.posts || []).filter(pv => !pv.post.removed && !pv.post.deleted).map(pv => {
      const p = pv.post, m = pvMedia(p.url), body = (p.body || "").trim();
      const kind = m.kind !== "link" ? m.kind : !p.url && body.length > 400 ? "text" : "link";
      return {title: p.name || "", kind, thumb: p.thumbnail_url || (m.kind === "image" || m.kind === "gif" ? m.src : ""), src: m.src,
              link: `https://${s.inst}/post/${p.id}`, ts: pvTime(p.published), snippet: body.slice(0, 220), body: kind === "text" ? body : "", by: pv.creator?.name};
    }));
  },
  async bsky(s, cur) {
    const d = await pvFetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(s.actor)}&limit=50&filter=posts_with_media${cur ? "&cursor=" + encodeURIComponent(cur) : ""}`, "json");
    return pvPage(d.cursor || null, pvBskyPosts(d.feed));
  },
  async "bsky-feed"(s, cur) {
    let did = s.actor;
    if (!did.startsWith("did:")) did = (await pvFetch(`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(did)}`, "json")).did;
    const d = await pvFetch(`https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=${encodeURIComponent(`at://${did}/app.bsky.feed.generator/${s.rkey}`)}&limit=50${cur ? "&cursor=" + encodeURIComponent(cur) : ""}`, "json");
    return pvPage(d.cursor || null, pvBskyPosts(d.feed));
  },
  async redgifs(s, cur) {
    const tok = await pvRedgifsToken(), page = cur || 1;
    const q = s.mode === "users" ? `users/${encodeURIComponent(s.name)}/search?order=new&count=40`
      : s.mode === "niches" ? `niches/${encodeURIComponent(s.name)}/gifs?order=new&count=40`
      : `gifs/search?search_text=${encodeURIComponent(s.name)}&order=new&count=40`;
    const d = await pvFetch("https://api.redgifs.com/v2/" + q + "&page=" + page, "json", {Authorization: "Bearer " + tok});
    return pvPage(page < (d.pages || 0) ? page + 1 : null, (d.gifs || []).map(pvRedgif));
  },
  // Gelbooru-style board: its public API (XML), full-size files. Some hosts switch the API off; then
  // the ordinary list page is read instead (thumbnails, each linking to its post).
  async gbooru(s, cur) {
    const pid = cur || 0, t = encodeURIComponent(s.tags);
    // Ask each site once per visit whether its API is on; with it off, read the list page instead.
    PV_API[s.base] = PV_API[s.base] || pvFetch(`${s.base}?page=dapi&s=post&q=index&limit=1`, "text").then(v => /^\s*(<\?xml|<posts)/i.test(v), () => false);
    const x = !(await PV_API[s.base]) ? "" : await pvFetch(`${s.base}?page=dapi&s=post&q=index&limit=40&pid=${pid}&tags=${t}`, "text");
    if (/^\s*(<\?xml|<posts)/i.test(x)) {
      const posts = [...new DOMParser().parseFromString(x, "text/xml").querySelectorAll("post")];
      return pvPage(posts.length ? pid + 1 : null, posts.map(e => { const a = k => e.getAttribute(k) || "", m = pvMedia(a("file_url"));
        return m.kind === "link" ? null : {title: "", kind: m.kind, thumb: a("preview_url"), src: m.src, w: +a("width") || 0, h: +a("height") || 0,
          link: `${s.base}?page=post&s=view&id=${a("id")}`, ts: pvTime(a("created_at")), snippet: "", tags: pvTags(a("tags")), bar: pvBarred(a("tags"))}; }).filter(Boolean));
    }
    const off = pid * 20, d = new DOMParser().parseFromString(await pvFetch(`${s.base}?page=post&s=list&tags=${t}&pid=${off}`, "text"), "text/html");
    const seen = new Set(), items = [];
    for (const a of d.querySelectorAll('a[href*="s=view"]')) {
      const img = a.querySelector("img"), id = (a.getAttribute("href").match(/[?&]id=(\d+)/) || [])[1];
      if (!img || !id || seen.has(id)) continue; seen.add(id);
      const src = new URL(img.getAttribute("src"), s.base).href;
      items.push({title: "", kind: "image", thumb: src, src, full: "post", link: `${s.base}?page=post&s=view&id=${id}`, ts: 0, snippet: "", id: +id, bar: pvBarred((img.getAttribute("title") || "") + " " + (img.getAttribute("alt") || ""))});
    }
    // Dates are a nicety: give up after 12 s rather than hold the posts back.
    await Promise.race([pvBooruDates(s.base, items), new Promise(r => setTimeout(r, 12000))]);
    return pvPage(items.length ? pid + 1 : null, items);
  },
  // Danbooru-style board (/posts?tags=…): its public posts.json, in either of the two common shapes.
  async dbooru(s, cur) {
    const page = cur || 1, d = await pvFetch(`${s.origin}/posts.json?limit=40&page=${page}&tags=${encodeURIComponent(s.tags)}`, "json");
    const list = Array.isArray(d) ? d : d.posts || [];
    return pvPage(list.length ? page + 1 : null, list.map(q => {
      const f = q.files?.original || q.file || {}, m = pvMedia(f.url || q.file_url || q.large_file_url || "");
      return m.kind === "link" ? null : {title: "", kind: m.kind, thumb: q.files?.preview?.jpg || q.preview?.url || q.preview_file_url || "", src: m.src,
        w: f.width || q.image_width || 0, h: f.height || q.image_height || 0, link: `${s.origin}/posts/${q.id}`, ts: pvTime(q.created_at), snippet: "", ref: 1,
        tags: pvTags(q.tag_string_general ?? q.tag_string ?? q.tags?.general), by: pvTags(q.tag_string_artist ?? q.tags?.artist)[0],
        bar: pvBarred(q.tag_string || Object.values(q.tags || {}).flat().join(" "))};
    }).filter(Boolean));
  },
  async masto(s, cur) {
    s.id = s.id || (await pvFetch(`https://${s.inst}/api/v1/accounts/lookup?acct=${encodeURIComponent(s.user)}`, "json")).id;
    const list = await pvFetch(`https://${s.inst}/api/v1/accounts/${s.id}/statuses?only_media=true&exclude_replies=true&limit=40${cur ? "&max_id=" + cur : ""}`, "json");
    return pvPage(list.length ? list[list.length - 1].id : null, pvMastoPosts(list));
  },
  async "masto-tag"(s, cur) {
    const list = await pvFetch(`https://${s.inst}/api/v1/timelines/tag/${encodeURIComponent(s.tag)}?only_media=true&limit=40${cur ? "&max_id=" + cur : ""}`, "json");
    return pvPage(list.length ? list[list.length - 1].id : null, pvMastoPosts(list));
  },
  // A 4chan board: every picture and clip from its most active threads, newest threads first, a few
  // threads per page. 4chan's API allows only its own site to read it from a browser, so this goes
  // through b's relay. Its rules: at most one request a second, and credit with a link (each item links
  // to its thread).
  async chan(s, cur) {
    const b = s.board, i = cur || 0, per = 4;
    s = PV_CHAN[b] || (PV_CHAN[b] = {});
    if (!i || !s.threads) {
      const cat = await pvChanGet(`https://a.4cdn.org/${b}/catalog.json`);
      s.threads = cat.flatMap(pg => pg.threads || []).filter(t => !t.sticky && !t.closed && (t.images || t.tim))
        .sort((x, y) => (y.last_modified || 0) - (x.last_modified || 0)).map(t => ({no: t.no, sub: pvText(t.sub || t.com || "")}));
    }
    const batch = s.threads.slice(i, i + per), out = [];
    for (const t of batch) {
      let d; try { d = await pvChanGet(`https://a.4cdn.org/${b}/thread/${t.no}.json`); } catch (e) { if (e instanceof PvBlocked) throw e; continue; }
      for (const p of d.posts || []) {
        if (!p.tim || p.filedeleted) continue;
        const ext = (p.ext || "").toLowerCase(), kind = ext === ".gif" ? "gif" : ext === ".webm" || ext === ".mp4" ? "video" : "image";
        out.push({title: t.sub.slice(0, 140), kind, thumb: `https://i.4cdn.org/${b}/${p.tim}s.jpg`, src: `https://i.4cdn.org/${b}/${p.tim}${ext}`,
                  link: `https://boards.4chan.org/${b}/thread/${t.no}#p${p.no}`, ts: p.time || 0, snippet: "", w: p.w, h: p.h});
      }
    }
    return pvPage(i + per < s.threads.length ? i + per : null, out);
  },
  // A gallery index. It bans addresses that ask too fast, and the relay's address is shared, so: one page
  // at a time, 3 s apart, each first page kept for an hour, and when it says "banned" we stop asking until
  // the time it gives. The search itself leaves out anything tagged as involving minors (the list page
  // shows only some of a gallery's tags, so checking here alone wouldn't be enough).
  async gallery(s, cur) {
    if (s.tags.split(/\s+/).some(t => !t.startsWith("-") && PV_BAR.test(t.replace(/^\w+:|["$]/g, "").toLowerCase()))) throw new Error("this search isn't allowed here");
    const box = pvGalBox(), old = box.pages[s.key], now = Date.now();
    if (!cur && old && now - old.t < 3600e3) return pvPage(old.next, old.items.map(x => ({...x})));
    const u = new URL(s.url); u.searchParams.set("f_search", (s.tags + PV_GAL_NOT).trim()); if (cur) u.searchParams.set("next", cur);
    const run = PV_GAL_Q.then(async () => {
      const wait = pvGalBox().ban[s.host] - Date.now(); if (wait > 0) throw new Error(`the site asked for a break, trying again in ${Math.ceil(wait / 60000)} min`);
      const html = await pvFetch(u.href, "text"), ban = pvBanned(html);
      if (ban) { const b = pvGalBox(); b.ban[s.host] = Date.now() + ban * 1000; pvGalSave(b); throw new Error(`the site asked for a break, trying again in ${Math.ceil(ban / 60)} min`); }
      const r = pvGalleries(html, u.href);
      if (!cur && r.items.length) { const b = pvGalBox(); b.pages[s.key] = {t: Date.now(), ...r}; pvGalSave(b); }
      return pvPage(r.next, r.items);
    });
    PV_GAL_Q = run.catch(() => {}).then(() => (pvGalBox().ban[s.host] > Date.now() ? 0 : new Promise(f => setTimeout(f, 3000))));
    try { return await run; } catch (e) { if (!cur && old) return pvPage(null, old.items.map(x => ({...x}))); throw e; }
  },
  async web(s) {
    const text = await pvFetch(s.url, "text");
    return pvPage(null, /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)\b/i.test(text) ? pvFeedItems(text, s.url) : pvPageItems(text, s.url));
  },
};
const PV_CHAN = {};
let PV_GAL_Q = Promise.resolve();
const PV_GAL_NOT = " -lolicon -shotacon -toddlercon";
const pvGalBox = () => { try { const b = JSON.parse(localStorage.fpPvGal || "{}"); return {pages: b.pages || {}, ban: b.ban || {}}; } catch (e) { return {pages: {}, ban: {}}; } };
function pvGalSave(b) {
  b.pages = Object.fromEntries(Object.entries(b.pages).sort((x, y) => y[1].t - x[1].t).slice(0, 40));
  try { localStorage.fpPvGal = JSON.stringify(b); } catch (e) {}
}
// Seconds left on a "temporarily banned" page (an hour when it doesn't say), or 0 for a normal page.
function pvBanned(html) {
  if (html.length > 5000 || !/temporarily banned|excessive request/i.test(html)) return 0;
  const n = w => +(html.match(new RegExp("(\\d+) " + w)) || [])[1] || 0, s = n("day") * 86400 + n("hour") * 3600 + n("minute") * 60 + n("second");
  return Math.max(60, s || 3600);
}
// One item per gallery: its cover (not the little icons beside it), title, tags and posting time.
function pvGalleries(html, base) {
  const d = new DOMParser().parseFromString(html, "text/html"), out = [], seen = new Set();
  for (const a of d.querySelectorAll('a[href*="/g/"]')) {
    const link = new URL(a.getAttribute("href"), base).href, id = (link.match(/\/g\/(\d+)\/[0-9a-f]+/) || [])[1]; if (!id || seen.has(id)) continue;
    const row = a.closest("tr, .gl1t") || a.parentElement, im = [...row.querySelectorAll("img")].find(i => i.closest(".glthumb, .gl3t, .gl1e, a[href*='/g/']")); if (!im) continue;
    seen.add(id); const src = [im.getAttribute("data-src"), im.getAttribute("src")].find(x => /^https?:/.test(x || "")); if (!src) continue;
    const st = im.getAttribute("style") || "", px = k => +(st.match(new RegExp("(?:^|;)\\s*" + k + ":\\s*(\\d+)px")) || [])[1] || 0, when = row.querySelector('[id^="posted"]')?.textContent.trim() || "";
    out.push({title: (row.querySelector(".glink")?.textContent || im.getAttribute("alt") || "").trim(), kind: "image", thumb: src, src, link, ts: pvTime(when.replace(" ", "T") + ":00Z"), snippet: "", w: px("width"), h: px("height"), cover: 1,
      tags: [...row.querySelectorAll(".gt, .gtl, .gtw")].map(t => (t.getAttribute("title") || t.textContent).replace(/^\w+:/, "").trim().toLowerCase()).filter(Boolean)});
  }
  const last = out.length && (d.querySelector("#unext, #dnext")?.getAttribute("href") || "").match(/[?&]next=([\w-]+)/);
  return {items: out, next: last ? last[1] : null};
}
// List pages of a picture board carry no dates, but post numbers only go up. So read the "Posted:" date
// of a few posts (kept in this browser; a post's date never changes) and place the rest between them.
// Without this, those posts sank under every dated source in the newest-first stream.
let PV_DATES = null, PV_DQ = {};
function pvPosted(base, id) {
  const k = base + "#" + id;
  return PV_DQ[k] || (PV_DQ[k] = pvFetch(`${base}?page=post&s=view&id=${id}`, "text").then(h => {
    const m = h.match(/Posted:\s*(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/);
    return m ? Math.round(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000) : 0;
  }, () => 0));
}
// One site at a time, so each list page can reuse the dates the one before it just looked up.
const PV_DLOCK = {};
function pvBooruDates(base, items) {
  const run = (PV_DLOCK[base] || Promise.resolve()).then(() => pvBooruDates1(base, items), () => pvBooruDates1(base, items));
  PV_DLOCK[base] = run.catch(() => {});
  return run;
}
async function pvBooruDates1(base, items) {
  const ids = items.map(x => x.id).filter(Boolean);
  if (!ids.length) return;
  if (!PV_DATES) { try { PV_DATES = JSON.parse(localStorage.fpPvDates || "{}"); } catch (e) { PV_DATES = {}; } }
  const known = PV_DATES[base] || (PV_DATES[base] = {});
  const anchors = () => Object.entries(known).map(([i, t]) => [+i, t]).filter(a => a[1]).sort((a, b) => a[0] - b[0]);
  const hi = Math.max(...ids), lo = Math.min(...ids), A = anchors();
  // Need a dated post at or above the newest here, and at or below the oldest (or close to it).
  const need = [];
  if (!A.length || A[A.length - 1][0] < hi) need.push(hi);
  if (!A.length || A[0][0] > lo || hi - lo > 50 && !A.some(a => a[0] <= lo && a[0] >= lo - (hi - lo))) need.push(lo);
  for (const id of new Set(need)) { const t = await pvPosted(base, id); if (t) known[id] = t; }
  const B = anchors();
  if (!B.length) return;
  for (const x of items) {
    if (!x.id) continue;
    let a = null, b = null;
    for (const p of B) { if (p[0] <= x.id) a = p; if (p[0] >= x.id && !b) b = p; }
    x.ts = a && b ? (b[0] === a[0] ? a[1] : Math.round(a[1] + (b[1] - a[1]) * (x.id - a[0]) / (b[0] - a[0]))) : (a || b)[1];
  }
  const keep = B.slice(-300); PV_DATES[base] = Object.fromEntries(keep);
  try { localStorage.fpPvDates = JSON.stringify(PV_DATES); } catch (e) {}
}
// One 4chan request at a time, at least 1.1 s apart, across every board (4chan's API rule).
let PV_CHAN_Q = Promise.resolve();
function pvChanGet(url) {
  const run = PV_CHAN_Q.then(() => pvFetch(url, "json"));
  PV_CHAN_Q = run.catch(() => {}).then(() => new Promise(r => setTimeout(r, 1100)));
  return run;
}
function pvPage(next, items) { return {next, items}; }
let PV_RG_TOKEN = null;
async function pvRedgifsToken() { return PV_RG_TOKEN || (PV_RG_TOKEN = (await pvFetch("https://api.redgifs.com/v2/auth/temporary", "json")).token); }
const pvRedgif = g => ({title: (g.description || (g.tags || []).slice(0, 4).join(", ") || g.userName || ""), kind: "video",
  thumb: g.urls?.poster || g.urls?.thumbnail || "", src: g.urls?.sd || g.urls?.hd || "", link: "https://www.redgifs.com/watch/" + g.id, ts: g.createDate || 0, snippet: "", w: g.width, h: g.height, tags: pvTags(g.tags), by: g.userName, snd: g.hasAudio});
// Tags and creator ride along unseen in Private; the Swipe tab learns from them.
// Anything tagged or titled as involving minors is dropped everywhere in Private and its decks.
const PV_BAR = /^(loli|lolis|lolicon|shota|shotas|shotacon|toddlercon|toddler|child|children|underage|minor|minors|preteen|young|cub|cubs|jailbait)$/;
const pvBarred = raw => String(raw || "").toLowerCase().split(/\s+/).some(t => PV_BAR.test(t));
const pvOK = x => !(x.tags || []).some(t => PV_BAR.test(t)) && !/\b(loli|lolicon|shota|shotacon|toddlercon|underage|preteen|jailbait)\b/i.test(x.title || "") && !x.bar;
const pvTags = t => (Array.isArray(t) ? t : String(t || "").trim().split(/\s+/)).filter(Boolean).map(x => String(x).toLowerCase().replace(/_/g, " ")).slice(0, 40);
// Posts that only link to a clip page (common on Lemmy) get the clip itself, so it plays in place.
async function pvResolve(items) {
  const rg = items.filter(x => x.kind === "link" && /^https?:\/\/(www\.|v3\.)?redgifs\.com\/(watch|ifr)\/[a-z]+/i.test(x.src)).slice(0, 30);
  if (rg.length) try {
    const tok = await pvRedgifsToken(), ids = rg.map(x => x.src.match(/\/(?:watch|ifr)\/([a-z]+)/i)[1].toLowerCase());
    const d = await pvFetch(`https://api.redgifs.com/v2/gifs?ids=${ids.join(",")}`, "json", {Authorization: "Bearer " + tok});
    const by = Object.fromEntries((d.gifs || []).map(g => [g.id, g]));
    rg.forEach((x, i) => { const g = by[ids[i]]; if (g?.urls?.sd) Object.assign(x, {kind: "video", src: g.urls.sd, thumb: x.thumb || g.urls.poster, w: g.width, h: g.height}); });
  } catch (e) { /* the post still shows, with its link */ }
  for (const x of items) {  // imgur page links: the direct picture lives at i.imgur.com
    const m = x.kind === "link" && String(x.src).match(/^https?:\/\/(?:m\.)?imgur\.com\/([a-z0-9]{5,8})$/i);
    if (m) Object.assign(x, {kind: "image", src: `https://i.imgur.com/${m[1]}.jpg`});
  }
  return items;
}
function pvBskyPosts(feed) {
  const out = [];
  for (const f of feed || []) {
    const p = f.post; if (!p || f.reason) continue;  // skip reposts: show what the source itself posted
    const by = p.author.handle, e = p.embed?.media || p.embed, rkey = p.uri.split("/").pop(), link = `https://bsky.app/profile/${p.author.handle}/post/${rkey}`, text = p.record?.text || "";
    if (e?.$type?.startsWith("app.bsky.embed.images")) for (const im of e.images || []) out.push({title: text, kind: "image", thumb: im.thumb, src: im.fullsize, link, ts: pvTime(p.indexedAt), snippet: "", by, w: im.aspectRatio?.width, h: im.aspectRatio?.height});
    else if (e?.$type?.startsWith("app.bsky.embed.video")) out.push({title: text, kind: "video", thumb: e.thumbnail || "", src: e.playlist, link, ts: pvTime(p.indexedAt), snippet: "", by});
  }
  return out;
}
function pvMastoPosts(list) {
  const out = [];
  for (const st of list || []) {
    const s = st.reblog || st, text = pvText(s.content);
    for (const a of s.media_attachments || []) {
      const kind = a.type === "image" ? "image" : a.type === "gifv" ? "gif" : a.type === "video" ? "video" : null;
      if (kind) out.push({title: text, kind, thumb: a.preview_url || a.url, src: a.url, link: s.url || s.uri, ts: pvTime(s.created_at), snippet: "", by: s.account?.acct});
    }
  }
  return out;
}
function pvFeedItems(xml, base) {
  const d = new DOMParser().parseFromString(xml, "application/xml"), out = [];
  const pick = (el, ...names) => { for (const n of names) { const x = el.getElementsByTagName(n)[0]; if (x) return x; } return null; };
  for (const it of [...d.getElementsByTagName("item"), ...d.getElementsByTagName("entry")].slice(0, 60)) {
    const title = pvText(pick(it, "title")?.textContent || "");
    const linkEl = pick(it, "link"), link = new URL(linkEl?.getAttribute("href") || linkEl?.textContent?.trim() || base, base).href;
    const html = pick(it, "content:encoded", "content", "description", "summary")?.textContent || "";
    const enc = [...it.getElementsByTagName("enclosure"), ...it.getElementsByTagName("media:content")].find(x => /image|video/.test(x.getAttribute("type") || x.getAttribute("medium") || "") || pvMedia(x.getAttribute("url")).kind !== "link");
    const thumbEl = pick(it, "media:thumbnail"), img = (html.match(/<img[^>]+src=["']([^"']+)/i) || [])[1];
    let kind = "text", src = "", thumb = thumbEl?.getAttribute("url") || "";
    if (enc) { const m = pvMedia(enc.getAttribute("url")); src = enc.getAttribute("url"); kind = m.kind !== "link" ? m.kind : /video/.test(enc.getAttribute("type") || "") ? "video" : "image"; }
    else if (img) { src = new URL(img, base).href; kind = pvMedia(src).kind === "gif" ? "gif" : "image"; }
    if (kind !== "text" && !thumb) thumb = kind === "video" ? "" : src;
    out.push({title, kind, thumb, src, link, ts: pvTime(pick(it, "pubDate", "published", "updated", "dc:date")?.textContent), snippet: pvText(html).slice(0, 220)});
  }
  return out;
}
// A web page: links to pictures become picture cards; other links on the same site become story cards.
function pvPageItems(html, base, max = 80) {
  const d = new DOMParser().parseFromString(html, "text/html"), host = new URL(base).host, seen = new Set(), out = [];
  for (const a of d.querySelectorAll("a[href]")) {
    let href; try { href = new URL(a.getAttribute("href"), base); } catch (e) { continue; }
    if (!/^https?:$/.test(href.protocol)) continue;
    href.hash = ""; const k = href.href; if (seen.has(k) || k === new URL(base).href) continue;
    const im = a.querySelector("img"), m = pvMedia(k), title = (a.textContent || im?.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
    if (m.kind !== "link" || im) {
      const isrc = im ? new URL(im.getAttribute("data-src") || im.getAttribute("src") || "", base).href : m.src;
      seen.add(k); out.push({title, kind: m.kind !== "link" ? m.kind : "image", thumb: isrc, src: m.kind !== "link" ? m.src : isrc, link: k, ts: 0, snippet: ""});
    } else if (href.host === host && title.length >= 3 && !/^(home|next|prev(ious)?|back|top|more|index|contents?|login|log in|sign up|search|about|faq|contact|help)\b/i.test(title) && href.pathname.length > 1) {
      const holder = a.closest("li, dt, dd, tr, p, article") || a.parentElement, around = (holder?.textContent || "").replace(/\s+/g, " ").trim();
      seen.add(k); out.push({title, kind: "text", thumb: "", src: "", link: k, ts: 0, snippet: around.replace(title, "").replace(/^[\s:–—-]+/, "").slice(0, 220)});
    }
    if (out.length >= max) break;
  }
  return out;
}
let PV_NEXT = {}, PV_LOADING = false;
// --- your list on every device: kept in your relay when it has list storage (newest change wins) ---
let PV_SYNC = "", PV_PUSH_T = 0, PV_SRC = "", PV_SYNC_ERR = "";  // "", "on", "off" (relay has no list storage yet) or "error"
const pvListURL = () => PV.relay ? PV.relay + (PV.relay.includes("?") ? "&" : "?") + "list=1" : "";
async function pvPull() {
  if (!PV.relay) return;
  try {
    const r = await fetch(pvListURL(), {cache: "no-store"});
    if (r.status === 501) { PV_SYNC = "off"; return; }
    if (!r.ok) throw new Error(r.status === 403 ? "the relay key in that address is wrong" : "the relay answered " + r.status);
    const d = await r.json(); PV_SYNC = "on"; PV_SYNC_ERR = "";
    // A device with an empty list always takes the relay's copy, so a fresh phone can never wipe it.
    if (Array.isArray(d.sources) && d.sources.length && ((+d.updated || 0) > PV.updated || !PV.sources.length)) {
      const changed = d.sources.join("\n") !== PV.sources.join("\n");
      PV.sources = d.sources; PV.fav = Array.isArray(d.fav) ? d.fav : PV.fav; PV.hid = Array.isArray(d.hid) ? d.hid : PV.hid; PV_HID = null; PV.must = Array.isArray(d.must) ? d.must : PV.must; PV.updated = +d.updated; pvSave(true);
      if (changed) { PV_ITEMS = null; if ($("#view").value === "private") pvRender(); }
    } else if (PV.updated > (+d.updated || 0) && PV.sources.length) pvPush(true);
    else if (!PV.sources.length && $("#view").value === "private") pvRender();
  } catch (e) { PV_SYNC = "error"; PV_SYNC_ERR = e.message || String(e); if ($("#view").value === "private") pvRender(); }
}
function pvPush(now) {
  if (!PV.relay || PV_SYNC === "off" || !PV.sources.length) return;  // never send an empty list over the saved one
  clearTimeout(PV_PUSH_T);
  PV_PUSH_T = setTimeout(() => fetch(pvListURL(), {method: "PUT", body: JSON.stringify({sources: PV.sources, fav: PV.fav, hid: PV.hid, must: PV.must, updated: PV.updated})})
    .then(r => { PV_SYNC = r.ok ? "on" : r.status === 501 ? "off" : "error"; }).catch(() => { PV_SYNC = "error"; }), now ? 0 : 1500);
}
window.pvPush = pvPush;
// The same picture often sits under several tags or sites: show it once.
const pvKey = x => { const f = String(x.src || x.link || "").split(/[?#]/)[0].split("/").pop().replace(/^(thumbnail|sample)_/, "").replace(/\.[a-z0-9]+$/i, ""); return f.length >= 16 ? f : x.link + "|" + x.src; };
const pvFavKey = x => x.src || x.link;
// Posts b hid: kept by picture (pvKey), so the same picture stays hidden under any tag or site.
// The newest 5,000 are kept, in this browser and in the relay with the list.
let PV_HID = null;
const pvHidden = x => (PV_HID || (PV_HID = new Set(PV.hid))).has(pvKey(x));
function pvHide(x, on) {
  const k = pvKey(x); PV.hid = PV.hid.filter(h => h !== k); if (on) PV.hid.unshift(k);
  PV.hid = PV.hid.slice(0, 5000); PV_HID = null; pvSave();
}
const pvIsFav = x => PV.fav.some(f => pvFavKey(f) === pvFavKey(x));
function pvToggleFav(x) {
  const k = pvFavKey(x), had = pvIsFav(x);
  PV.fav = had ? PV.fav.filter(f => pvFavKey(f) !== k) : [{title: x.title, kind: x.kind, thumb: x.thumb, src: x.src, link: x.link, from: x.from, ts: x.ts, est: x.est, w: x.w, h: x.h, full: x.full, ref: x.ref, tags: x.tags?.slice(0, 25), by: x.by, snd: x.snd, saved: Date.now()}, ...PV.fav].slice(0, 1000);
  pvSave(); return !had;
}
// Preview-only pictures (a board whose API is off): opening one reads its post page for the full file.
window.pvFull = async (p, i) => {
  if (p.full !== "post") return;
  try {
    const d = new DOMParser().parseFromString(await pvFetch(p.link, "text"), "text/html");
    const el = d.querySelector("#image, video source, #gelcom_img, img[src*='/images/']"), raw = el?.getAttribute("src") || d.querySelector('meta[property="og:image"]')?.content;
    if (!raw) return;
    const m = pvMedia(new URL(raw, p.link).href); if (m.kind === "link") return;
    Object.assign(p, {src: m.src, kind: m.kind, full: ""});
    if (PV_OPEN === i && PV_LIST[i] === p) pvViewer(i);
  } catch (e) {}
};
// --- the stream is newest first, by when each thing was posted ---
// Sources are read a page at a time, so a post is shown only once no source with more pages could still
// have something newer (PV_EDGE): every page loaded after that is older than everything above it, and
// "load more" only ever adds to the end. Things with no posting date (plain pages, some picture boards)
// are dated by when this browser first saw them, so they're new once and then sink with everything else.
let PV_POOL = [], PV_OLDEST = {}, PV_SEEN = null, PV_SEEN_T = 0, PV_LAST = null;
const pvNewest = (a, b) => b.ts - a.ts;
function pvStamp(items) {
  if (!PV_SEEN) { try { PV_SEEN = JSON.parse(localStorage.fpPvSeen || "{}"); } catch (e) { PV_SEEN = {}; } }
  const now = Date.now() / 1000; let changed = false;
  items.forEach((x, i) => { if (x.ts) return; const k = pvKey(x); if (!PV_SEEN[k]) { PV_SEEN[k] = Math.round(now) - i; changed = true; } x.ts = PV_SEEN[k]; x.est = 1; });
  if (changed) { clearTimeout(PV_SEEN_T); PV_SEEN_T = setTimeout(() => {
    const keep = Object.entries(PV_SEEN).filter(([, t]) => t > now - 30 * 86400).sort((a, b) => b[1] - a[1]).slice(0, 6000);
    PV_SEEN = Object.fromEntries(keep); try { localStorage.fpPvSeen = JSON.stringify(PV_SEEN); } catch (e) {}
  }, 1000); }
  return items;
}
// The oldest post loaded from any source that still has more pages: nothing older is shown yet.
const pvEdge = () => Math.max(-Infinity, ...Object.keys(PV_NEXT).filter(l => PV_NEXT[l] && l in PV_OLDEST).map(l => PV_OLDEST[l]));
// Newer posts that arrive after you've started scrolling wait behind a "newer" button instead of pushing the page.
function pvWaiting() {
  if (!PV_ITEMS?.length) return [];
  const have = new Set(PV_ITEMS.map(pvKey)), bottom = PV_ITEMS[PV_ITEMS.length - 1].ts, edge = pvEdge();
  return PV_POOL.filter(x => x.ts > bottom && x.ts >= edge && !have.has(pvKey(x)));
}
function pvRelease(first) {
  const edge = pvEdge(), have = new Set((PV_ITEMS || []).map(pvKey));
  const ready = PV_POOL.filter(x => x.ts >= edge && !have.has(pvKey(x))).sort(pvNewest);
  if (first || !PV_ITEMS || !PV_ITEMS.length) { PV_ITEMS = ready; return "all"; }
  const bottom = PV_ITEMS[PV_ITEMS.length - 1].ts, newer = ready.filter(x => x.ts > bottom);
  if (newer.length && window.scrollY < 300 && PV_OPEN < 0) { PV_ITEMS = PV_ITEMS.concat(ready).sort(pvNewest); return "all"; }
  PV_ITEMS = PV_ITEMS.concat(ready.filter(x => x.ts <= bottom)); return "end";
}
async function pvLoad(more) {
  if (more && (PV_LOADING || !Object.values(PV_NEXT).some(Boolean))) return;
  const gen = more ? PV_GEN : ++PV_GEN, status = more ? PV_STATUS : {};
  if (!more) { PV_NEXT = {}; PV_POOL = []; PV_OLDEST = {}; if (PV_LAST === null) { PV_LAST = +localStorage.fpPvLast || 0; localStorage.fpPvLast = Math.round(Date.now() / 1000); } }
  PV_LOADING = true;
  // Next pages only from the sources holding the line (their oldest post is the newest of the oldests).
  const lines = more ? PV.sources.filter(l => PV_NEXT[l]).sort((a, b) => (PV_OLDEST[b] ?? Infinity) - (PV_OLDEST[a] ?? Infinity)).slice(0, 6) : PV.sources.filter(l => pvDetect(l)?.kind !== "tags");
  // Show what has arrived as sources finish (slow or rate-limited sites don't hold up the rest).
  let pend = [], timer = 0, shown = !!more;
  const flush = () => {
    clearTimeout(timer); timer = 0;
    if (gen !== PV_GEN) return;
    const seen = new Set(PV_POOL.map(pvKey));
    for (const x of pend.flat()) { const k = pvKey(x); if (!seen.has(k)) { seen.add(k); PV_POOL.push(x); } }
    pend = []; PV_STATUS = status;
    const how = pvRelease(!shown);
    if ($("#view").value === "private") pvRender(how === "end");
    shown = true;
  };
  if (!more) PV_ITEMS = null;
  await Promise.all(lines.map(async line => {
    const s = pvDetect(line);
    if (!s) { status[line] = {err: "not a link this can read"}; return; }
    try {
      const r = await PV_FETCH[s.kind](s, more ? PV_NEXT[line] : null);
      const items = pvStamp((await pvResolve(r.items)).filter(x => (x.title || x.thumb || x.src) && pvOK(x)).map(x => ({...x, from: pvName(line)})));
      if (gen !== PV_GEN) return;
      PV_NEXT[line] = items.length ? r.next : null;
      if (items.length) PV_OLDEST[line] = Math.min(PV_OLDEST[line] ?? Infinity, ...items.map(x => x.ts));
      const old = more && status[line] && !status[line].err ? status[line] : {n: 0, kinds: []};
      // A first page with nothing readable (a block page, a "too many requests" page) counts as can't-load,
      // so it gets a tap-to-open link instead of silently showing nothing.
      if (!more && !items.length) { status[line] = {err: "nothing readable came back"}; return; }
      status[line] = {n: old.n + items.length, kinds: [...new Set([...old.kinds, ...items.map(x => pvGroup(x.kind))])]};
      pend.push(items); if (!more && !timer) timer = setTimeout(flush, shown ? 2500 : 1200);
    } catch (e) { PV_NEXT[line] = null; if (!more) status[line] = {err: e.message, blocked: e instanceof PvBlocked}; }
  }));
  PV_LOADING = false;
  if (gen !== PV_GEN) return;
  flush();  // also when nothing new came: a source running out of pages lets held posts through
}
// Sources that refuse to be read here still get a one-tap link that opens them in the browser.
function pvDirectHTML() {
  const bad = PV.sources.filter(l => PV_STATUS[l]?.err);
  if (!bad.length) return "";
  const href = l => /^https?:\/\//i.test(l) ? l : "https://" + l.replace(/^\/+/, "");
  return `<div class="pv-direct"><span class="note">Can't be shown here. Tap to open:</span>${bad.map(l => `<a class="btn" href="${esc(href(l))}" target="_blank" rel="noopener noreferrer">${esc(pvName(l))} ↗</a>`).join("")}</div>`;
}
function pvName(line) {
  const s = pvDetect(line); if (!s) return line;
  return s.kind === "lemmy" ? `${s.name}@${s.inst}` : s.kind === "bsky" ? "@" + s.actor : s.kind === "bsky-feed" ? `${s.actor} · ${s.rkey}` : s.kind === "redgifs" ? `${s.mode} · ${s.name}` :
    s.kind === "masto" ? `@${s.user}@${s.inst}` : s.kind === "masto-tag" ? `#${s.tag} on ${s.inst}` : s.kind === "tags" ? `Tag search on ${new URL(s.url).host.replace(/^www\./, "")}` : s.kind === "chan" ? `4chan /${s.board}/` :
    s.kind === "gbooru" || s.kind === "dbooru" || s.kind === "gallery" ? s.host + (s.tags ? " · " + s.tags.replace(/_/g, " ") : "") : (() => { const u = new URL(s.url); return u.host.replace(/^www\./, "") + (u.pathname.length > 1 ? u.pathname : ""); })();
}
function pvAddLines(text) {
  const lines = String(text || "").split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith("#"));
  const have = new Set(PV.sources.map(x => pvDetect(x)?.key)), added = [], bad = [];
  for (const l of lines) { const s = pvDetect(l); if (!s) bad.push(l); else if (!have.has(s.key)) { have.add(s.key); added.push(l); PV.sources.push(l); } }
  pvSave(); PV_ITEMS = null; PV_MANAGE = true; pvRender();
  toast(`${added.length ? `Added ${added.length} source${added.length > 1 ? "s" : ""}` : "Nothing new to add"}${bad.length ? `, ${bad.length} line${bad.length > 1 ? "s" : ""} not understood` : ""}`,
    added.length ? () => { PV.sources = PV.sources.filter(x => !added.includes(x)); pvSave(); PV_ITEMS = null; pvRender(); } : null);
  return bad;
}
function pvExport() {
  const blob = new Blob(["# Front Page private sources, one per line. Lines starting with # are ignored.\n" + PV.sources.join("\n") + "\n"], {type: "text/plain"});
  const a = Object.assign(document.createElement("a"), {href: URL.createObjectURL(blob), download: "front-page-sources.txt"});
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function pvBrowse(inst) {
  PV_BROWSE = {inst, list: null}; PV_MANAGE = true; pvRender();
  try {
    const d = await pvFetch(`https://${inst}/api/v3/community/list?type_=Local&sort=TopMonth&limit=50&show_nsfw=true`, "json");
    PV_BROWSE = {inst, list: (d.communities || []).map(c => ({name: c.community.name, title: c.community.title || c.community.name}))};
  } catch (e) { PV_BROWSE = {inst, list: [], err: `Couldn't list ${inst}: ${e.message}`}; }
  pvRender();
}
const PV_RELAY_CODE = `// Front Page private relay: a Cloudflare Worker that reads pages for your browser.
// Change KEY to a long random word, deploy, then paste the address shown in Front Page as
//   https://<your-worker>.workers.dev/?key=<KEY>
const KEY = "change-me-to-a-long-random-word";
// Optional: keep your source list here too, so every device shares it. Add a KV namespace binding
// named LIST to this Worker (Settings, Bindings), then deploy this code.
export default {
  async fetch(req, env) {
    const cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET, PUT, OPTIONS"};
    if (req.method === "OPTIONS") return new Response(null, {headers: cors});
    const u = new URL(req.url), target = u.searchParams.get("url") || "";
    if (u.searchParams.get("key") !== KEY) return new Response("wrong key", {status: 403, headers: cors});
    if (u.searchParams.has("list")) {
      if (!env || !env.LIST) return new Response("no list storage", {status: 501, headers: cors});
      if (req.method === "PUT") { const t = await req.text(); if (t.length > 4000000) return new Response("too big", {status: 413, headers: cors}); await env.LIST.put("list", t); return new Response("saved", {headers: cors}); }
      return new Response((await env.LIST.get("list")) || "{}", {headers: {...cors, "Content-Type": "application/json", "Cache-Control": "no-store"}});
    }
    if (!/^https?:\\/\\//.test(target)) return new Response("bad address", {status: 400, headers: cors});
    const h = {"User-Agent": "FrontPage/0.9 (private reader)", "Accept": req.headers.get("Accept") || "*/*"};
    const auth = req.headers.get("Authorization"); if (auth) h.Authorization = auth;
    const r = await fetch(target, {headers: h, redirect: "follow"});
    const out = new Headers(r.headers); out.delete("set-cookie");
    for (const [k, v] of Object.entries(cors)) out.set(k, v);
    return new Response(r.body, {status: r.status, headers: out});
  }
};`;
function pvManageHTML() {
  const lem = new Set(PV.sources.map(x => pvDetect(x)?.key));
  const row = (line, i) => { const s = pvDetect(line), st = PV_STATUS[line];
    const state = !st ? (PV_ITEMS === null ? "checking…" : "") : st.err ? `<span class="pv-bad">Can't load: ${esc(st.err)}</span>` : st.n ? `${st.n} item${st.n === 1 ? "" : "s"} · ${st.kinds.join(", ")}` : `<span class="pv-bad">Loaded, but found nothing to show. If it's a page, try its feed or "what's new" page instead.</span>`;
    return `<li><span class="t">${esc(pvName(line))}<small>${esc(s ? s.label : "?")}</small><span class="st">${state}</span></span><button class="btn" data-pv-del="${i}" aria-label="Remove ${esc(pvName(line))}">Remove</button></li>`; };
  const connect = PV.sources.length ? "" : `<div class="pv-connect">
    <h4>Already set up on another device?</h4>
    <p>Paste your relay address (it starts with https:// and ends with your key) and your sources and ♥ Saved load from it.</p>
    <div class="pv-form"><input id="pvConnect" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…workers.dev/?key=…" aria-label="Relay address" value="${esc(PV.relay)}"><button class="btn" data-pv="connect">Connect</button></div>
    ${PV.relay ? `<p class="${PV_SYNC === "error" || PV_SYNC === "off" ? "pv-bad" : "note"}">${PV_SYNC === "checking" ? "Checking your relay…" : PV_SYNC === "error" ? "Couldn't load your list: " + esc(PV_SYNC_ERR) + "." : PV_SYNC === "off" ? "Your relay doesn't keep a list yet." : PV_SYNC === "on" ? "Connected, but your relay has no saved list yet." : ""}</p>` : ""}</div>`;
  return `${connect}<div class="pv-manage">
    <h4>Your sources</h4>
    ${PV.sources.length ? `<ul class="pv-list">${PV.sources.map(row).join("")}</ul>` : `<p>None yet. Nothing shows here until you add a source.</p>`}
    <h4>Add sources</h4>
    <p>Paste links, one per line: a site's feed or "what's new" page, a Bluesky or Mastodon profile, a RedGifs user or tag page, a 4chan board (its address, such as boards.4chan.org/<i>board</i>/; needs your relay), or a Lemmy community (<b>name@server</b>). Each link is sorted into pictures, clips or stories on its own.</p>
    <textarea id="pvPaste" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="One link per line" aria-label="Links to add, one per line"></textarea>
    <div class="pv-form" style="margin-top:8px"><button class="btn" data-pv="paste">Add these</button>
      <label class="btn" style="display:inline-flex;align-items:center">Import a list<input type="file" id="pvFile" accept=".txt,text/plain" hidden></label>
      ${PV.sources.length ? `<button class="btn" data-pv="export">Save my list as a file</button>` : ""}</div>
    <h4>Same list on your phone and PC</h4>
    <p>${PV_SYNC === "on" ? "<b>Syncing through your relay.</b> Every device with your relay address shares this list and your saved items, automatically." :
      PV_SYNC === "off" ? "Your relay can also keep this list so every device shares it: add list storage to it (steps under Private relay below), then reopen Private." :
      "Sync (under More, or the Sync button on a computer) carries this list and your relay. Open the sync link once on the other device."}</p>
    <h4>Private relay</h4>
    <p>Many sites don't let another site read them directly. Your own free relay reads them for your browser only. Without one, those links show "Can't load" above.</p>
    <div class="pv-form"><input id="pvRelay" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://your-relay.workers.dev/?key=…" aria-label="Relay address" value="${esc(PV.relay)}"><button class="btn" data-pv="relay">Save</button></div>
    <details style="margin-top:8px"><summary>How to set one up (about 5 minutes, free)</summary>
      <ol style="padding-left:20px;font-size:14px;color:var(--dim)"><li>Make a free Cloudflare account and open Workers &amp; Pages, then Create, then Worker.</li><li>Replace its code with the code below, change the KEY line to your own long random word, and Deploy.</li><li>Paste its address here with <b>?key=</b> and your word on the end.</li></ol>
      <button class="btn" data-pv="copycode">Copy the relay code</button>
      <p style="font-size:14px;color:var(--dim)">To share your list across devices: in Cloudflare, open Storage &amp; Databases, then KV, and create a namespace (any name). Open your relay Worker, then Settings, then Bindings, and add a KV namespace binding named <b>LIST</b> that points to it. Deploy the code above (it already handles the list).</p></details>
    <h4>Browse a Lemmy server</h4>
    <form class="pv-form" id="pvBrowseForm"><input id="pvBrowseIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="server address" aria-label="Server address" value="${esc(PV_BROWSE?.inst || "")}"><button class="btn">Show communities</button></form>
    ${PV_BROWSE ? (PV_BROWSE.list === null ? `<p>Loading…</p>` : PV_BROWSE.err ? `<p class="pv-bad">${esc(PV_BROWSE.err)}</p>` :
      `<ul class="pv-list" style="margin-top:8px">${PV_BROWSE.list.map(c => { const on = lem.has(`lemmy:${c.name.toLowerCase()}@${PV_BROWSE.inst}`);
        return `<li><span class="t">${esc(c.title)}<small>${esc(c.name)}</small></span>${on ? `<span class="meta" style="margin:0">Added</span>` : `<button class="btn" data-pv-add="${esc(c.name)}">Add</button>`}</li>`; }).join("") || "<li>No communities found.</li>"}</ul>`) : ""}

  </div>`;
}
function pvMediaHTML(p, i) {
  // Covers are small: show them near their own size instead of stretched and blurry.
  const ratio = p.w && p.h ? ` style="aspect-ratio:${p.w}/${p.h}${p.cover ? ";max-width:340px" : ""}"` : "";
  const err = "this.closest('.pv-m').classList.add('gone')";
  if (p.kind === "video") return `<div class="pv-m"${ratio}><video src="${esc(p.src)}" poster="${esc(p.thumb)}" muted loop playsinline controls preload="metadata" onerror="${err}"></video></div>`;
  if (p.kind === "image" || p.kind === "gif") return `<button class="pv-m" data-pv-open="${i}" aria-label="Open full screen"${ratio}><img src="${esc(p.src || p.thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="${p.ref ? "origin" : "no-referrer"}" onload="if(this.naturalWidth<49&&this.naturalHeight<49)this.closest('.pv-post').hidden=true" onerror="if(this.dataset.t!=='1'&&'${esc(p.thumb)}'){this.dataset.t='1';this.src='${esc(p.thumb)}'}else{${err}}"></button>`;
  if (p.kind === "link" && p.thumb) return `<a class="pv-m" href="${esc(p.src || p.link)}" target="_blank" rel="noopener noreferrer"><img src="${esc(p.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="${err}"></a>`;
  return "";
}
// Wall view: whole pictures in even rows, nothing cropped. Tap one for full screen.
let PV_WALL = localStorage.fpPvWall === "1";
function pvTileHTML(p, i) {
  const r = Math.min(2.4, Math.max(0.45, p.w && p.h ? p.w / p.h : 0.8)), pic = p.thumb || (p.kind === "video" ? "" : p.src);
  if (p.kind === "text" || p.kind === "link" || !pic) return `<article class="pv-post pv-tile words"><button data-pv-open="${i}"><b>${esc(p.title || p.from)}</b><small>${esc(p.from)}</small></button></article>`;
  return `<article class="pv-post pv-tile" style="--r:${r.toFixed(3)}"><button data-pv-open="${i}" aria-label="Open: ${esc(p.title || p.from)}"><img src="${esc(pic)}" alt="" loading="lazy" decoding="async" referrerpolicy="${p.ref ? "origin" : "no-referrer"}"${p.w && p.h ? "" : ` onload="this.closest('.pv-tile').style.setProperty('--r',Math.min(2.4,Math.max(.45,this.naturalWidth/this.naturalHeight)))"`} onerror="this.closest('.pv-tile').hidden=true">${p.kind === "video" ? `<i aria-hidden="true">&#9654;</i>` : ""}</button></article>`;
}
function pvPostHTML(p, i) {
  if (PV_FILTER !== "saved" && pvHidden(p)) return `<article class="pv-post" hidden></article>`;
  if (PV_WALL && PV_FILTER !== "stories") return pvTileHTML(p, i);
  const text = p.kind === "text";
  return `<article class="pv-post ${text ? "is-text" : ""}">
    <div class="meta"><span class="src">${esc(p.from)}</span>${p.ts && !p.est ? `<span class="dot">${ago(p.ts)}</span>` : ""}<span class="sp"></span><button class="pv-fav${pvIsFav(p) ? " on" : ""}" data-pv-fav="${i}" aria-pressed="${pvIsFav(p)}" aria-label="Save">&#9829;</button><a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Original &#8599;</a>${PV_FILTER === "saved" ? "" : `<button class="pv-hide" data-pv-hide="${i}" aria-label="Hide this post" title="Hide">&#10005;</button>`}</div>
    ${p.title ? (text ? `<h3 class="hl"><button data-pv-open="${i}">${esc(p.title)}</button></h3>` : `<p class="pv-t">${esc(p.title)}</p>`) : ""}
    ${pvMediaHTML(p, i)}
    ${text ? `${p.snippet ? `<p class="dek">${esc(p.snippet)}</p>` : ""}<button class="btn" data-pv-open="${i}">Read</button>` : ""}
    ${p.kind === "link" && !p.thumb ? `<a class="btn" href="${esc(p.src || p.link)}" target="_blank" rel="noopener noreferrer">Open link &#8599;</a>` : ""}
  </article>`;
}
let PV_OBS = null;
function pvWatch() {
  // Clips play while they're on screen and pause when they scroll away; near the end, load more.
  PV_OBS?.disconnect();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  PV_OBS = new IntersectionObserver(es => es.forEach(e => {
    const el = e.target;
    if (el.id === "pvMore") { if (e.isIntersecting) pvLoad(true); return; }
    if (e.isIntersecting && e.intersectionRatio > 0.6 && !still) el.play().catch(() => {}); else el.pause();
  }), {threshold: [0, 0.6], rootMargin: "0px 0px 600px 0px"});
  document.querySelectorAll(".pv-stream video").forEach(v => PV_OBS.observe(v));
  const m = $("#pvMore"); if (m) PV_OBS.observe(m);
}
function pvRender(appended) {
  CURRENT = [];
  const none = !PV.sources.length, showManage = PV_MANAGE || none;
  if (!PV_SYNC && PV.relay) { PV_SYNC = "checking"; pvPull(); }  // once per visit
  if (!none && PV_ITEMS === null) pvLoad();
  const all = PV_ITEMS || [], groups = ["pictures", "clips", "stories", "links"].filter(g => all.some(x => pvGroup(x.kind) === g));
  if (PV.fav.length) groups.push("saved");
  if (PV_FILTER !== "all" && !groups.includes(PV_FILTER)) PV_FILTER = "all";
  // Every source that has sent posts, not only those already in the stream (older posts from quieter
  // sources wait their turn there, but picking the source shows all of them at once).
  const froms = [...new Set([...all, ...PV_POOL].map(x => x.from))].sort((a, b) => a.localeCompare(b));
  if (PV_SRC && !froms.includes(PV_SRC)) PV_SRC = "";
  const base = PV_SRC ? PV_POOL.filter(x => x.from === PV_SRC).sort(pvNewest) : all;
  PV_LIST = PV_FILTER === "saved" ? PV.fav.slice() : base.filter(x => (PV_FILTER === "all" || pvGroup(x.kind) === PV_FILTER) && (!PV_SRC || x.from === PV_SRC));
  const more = PV_LOADING || Object.values(PV_NEXT).some(Boolean);
  const posts = from => PV_LIST.slice(from).map((p, j) => pvPostHTML(p, from + j)).join("");
  const wait = PV_FILTER === "saved" ? 0 : pvWaiting().length;
  const newer = wait ? `<div class="pv-newer" style="top:${(document.querySelector("header.top")?.offsetHeight || 0) + 10}px"><button class="btn" data-pv="newer">${wait} newer ${wait === 1 ? "post" : "posts"} &#8593;</button></div>` : "";
  const stream = () => posts(0) + (more ? `<div id="pvMore" class="empty">Loading more…</div>` : PV_LIST.length ? `<div class="empty">That's everything from your sources for now.</div>` : "");
  // Loading more only adds to the end, so what you're watching doesn't jump.
  if (appended && $(".pv-stream")) { const box = $(".pv-stream"), have = box.querySelectorAll(".pv-post").length;
    // keep the header current without redrawing the stream: Sources count, open-directly links, source picker
    const nbad = Object.values(PV_STATUS).filter(s => s.err).length, mb = $('[data-pv="manage"]');
    if (mb && !showManage) mb.textContent = `Sources${nbad ? ` (${nbad} can't load)` : ""}`;
    const dir = $(".pv-direct"), dh = showManage ? "" : pvDirectHTML();
    if (dir) dir.outerHTML = dh || "<span hidden></span>"; else if (dh) $(".pv-h")?.insertAdjacentHTML("afterend", dh);
    const ps = $("#pvSrc"); if (ps && ps.options.length - 1 < froms.length) ps.innerHTML = `<option value="">All ${froms.length} sources</option>` + froms.map(f => `<option${f === PV_SRC ? " selected" : ""}>${esc(f)}</option>`).join("");
    $("#pvMore")?.remove(); box.querySelector(":scope > .empty")?.remove();
    const nb = $(".pv-newer"); if (nb) nb.outerHTML = newer || "<span hidden></span>"; else if (newer) box.insertAdjacentHTML("beforebegin", newer);
    box.insertAdjacentHTML("beforeend", posts(have) + (more ? `<div id="pvMore" class="empty">Loading more…</div>` : `<div class="empty">That's everything from your sources for now.</div>`));
    return pvWatch(); }
  const bad = Object.values(PV_STATUS).filter(s => s.err).length;
  const body = none ? "" : PV_ITEMS === null ? `<div class="empty">Loading your sources…</div>` : !PV_LIST.length ? `<div class="empty">Nothing new from your sources${bad ? " that can be shown here" : ""}.</div>` :
    `${newer}<div class="pv-stream${PV_WALL && PV_FILTER !== "stories" ? " pv-wall" : ""}">${stream()}</div>`;
  $("#list").innerHTML = `<div class="pv-h"><div><span class="kicker">Private</span><p class="note">Everything from the sources you added, newest first. Never on Today.</p></div>
    <div class="btns">${none ? "" : `<button class="btn" data-pv="blur">${PV_BLUR ? "Unblur" : "Blur"}</button><button class="btn" data-pv="reload">Refresh</button>`}
    <button class="btn" data-pv="manage" aria-expanded="${showManage}">${showManage && !none ? "Done" : `Sources${bad ? ` (${bad} can't load)` : ""}`}</button></div></div>
    ${showManage ? pvManageHTML() : pvDirectHTML()}
    ${none ? "" : `<div class="pv-tools">${PV_FILTER === "stories" ? "" : `<button class="btn" data-deck="wall" aria-pressed="${PV_WALL}">${PV_WALL ? "Stream view" : "Wall view"}</button>`}<button class="btn" data-deck="suggest">More like my &#9829;s</button>${all.some(x => x.kind === "text") ? `<button class="btn" data-deck="stories">Search stories</button>` : ""}</div>`}
    ${groups.length > 1 || all.length ? `<div class="seg pv-seg" role="tablist">${["all", ...groups].map(g => `<button role="tab" aria-selected="${PV_FILTER === g}" class="${PV_FILTER === g ? "on" : ""}" data-pv-f="${g}">${g === "all" ? "Everything" : g === "saved" ? "&#9829; Saved" : g[0].toUpperCase() + g.slice(1)}</button>`).join("")}</div><div class="seg pv-seg pv-decks"><button data-swipe>Swipe</button><button data-deck="versus">This or that</button><button data-deck="curve">Curveball</button></div>` : ""}
    ${froms.length > 1 && PV_FILTER !== "saved" ? `<label class="pv-src"><span>Source</span><select id="pvSrc"><option value="">All ${froms.length} sources</option>${froms.map(f => `<option${f === PV_SRC ? " selected" : ""}>${esc(f)}</option>`).join("")}</select></label>` : ""}
    <div class="${PV_BLUR ? "pv-blur" : ""}">${body}</div>`;
  $("#health").innerHTML = "";
  renderBoards(); pvWatch();
  const bf = $("#pvBrowseForm"); if (bf) bf.onsubmit = e => { e.preventDefault(); const v = $("#pvBrowseIn").value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase(); if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) pvBrowse(v); else toast("Type a server address, like example.social"); };
  const ps = $("#pvSrc"); if (ps) ps.onchange = () => { PV_SRC = ps.value; window.scrollTo(0, 0); pvRender(); };
  const fi = $("#pvFile"); if (fi) fi.onchange = async () => { const f = fi.files[0]; if (f) pvAddLines(await f.text()); };
}
async function pvStoryText(url) {
  const doc = new DOMParser().parseFromString(await pvFetch(url, "text"), "text/html");
  doc.querySelectorAll("script, style, nav, header, footer, form, noscript").forEach(x => x.remove());
  let best = doc.querySelector("article") || doc.body, bestLen = 0;
  for (const el of doc.querySelectorAll("article, main, section, div, td, body")) {
    const len = [...el.querySelectorAll(":scope > p")].reduce((n, p) => n + p.textContent.length, 0);
    if (len > bestLen) { best = el; bestLen = len; }
  }
  const paras = [...best.querySelectorAll("p")].map(p => p.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  const next = [...doc.querySelectorAll("a[href]")].find(a => /^\s*(next|continue|part \d+|chapter \d+)\b/i.test(a.textContent));
  return {paras: paras.length ? paras : (best.textContent || "").split(/\n\s*\n/).map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean),
          next: next ? new URL(next.getAttribute("href"), url).href : ""};
}
async function pvCopy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch (e) { const b = $("#pvPaste"); if (b) { b.value = text; b.select(); } toast("Copy it from the box"); }
}
// The other decks and finders load only when asked for.
const PV_DECK = {
  versus: () => loadJS("swipe.js", "This or that").then(() => loadJS("versus.js", "This or that")).then(() => VS.open()),
  curve: () => loadJS("swipe.js", "Curveball").then(() => loadJS("curve.js", "Curveball")).then(() => SW.open("curve")),
  suggest: () => loadJS("finder.js", "suggestions").then(() => FD.open("suggest")),
  stories: () => loadJS("finder.js", "story search").then(() => FD.open("stories")),
  wall: async () => { PV_WALL = !PV_WALL; localStorage.fpPvWall = PV_WALL ? "1" : ""; window.scrollTo(0, 0); pvRender(); },
};
document.addEventListener("click", async e => {
  const t = e.target;
  const dk = t.closest("[data-deck]"); if (dk) return PV_DECK[dk.dataset.deck]().catch(err => toast(err.message));
  const a = t.closest("[data-pv]");
  if (a) { const k = a.dataset.pv;
    if (k === "manage") { PV_MANAGE = !PV_MANAGE; pvRender(); }
    else if (k === "blur") { PV_BLUR = !PV_BLUR; pvRender(); }
    else if (k === "newer") { PV_ITEMS = PV_ITEMS.concat(pvWaiting()).sort(pvNewest); window.scrollTo(0, 0); pvRender(); }
    else if (k === "reload") { PV_ITEMS = null; window.scrollTo(0, 0); pvRender(); }
    else if (k === "paste") { const bad = pvAddLines($("#pvPaste").value); if (bad.length && $("#pvPaste")) $("#pvPaste").value = bad.join("\n"); }
    else if (k === "export") pvExport();
    else if (k === "relay" || k === "connect") { const v = $(k === "relay" ? "#pvRelay" : "#pvConnect").value.trim(); if (v && !/^https:\/\/[^\s]+$/.test(v)) return toast("The relay address should start with https://"); PV.relay = v; pvSave(true); PV_SYNC = ""; PV_ITEMS = null; pvRender(); toast(v ? (k === "connect" ? "Connecting…" : "Relay saved") : "Relay removed"); }
    else if (k === "copycode") pvCopy(PV_RELAY_CODE, "Relay code copied");
    return; }
  const f = t.closest("[data-pv-f]"); if (f) { PV_FILTER = f.dataset.pvF; pvRender(); return; }
  const ad = t.closest("[data-pv-add]"); if (ad) { pvAddLines(`${ad.dataset.pvAdd}@${PV_BROWSE.inst}`); return; }
  const dl = t.closest("[data-pv-del]"); if (dl) { const x = PV.sources.splice(+dl.dataset.pvDel, 1)[0]; pvSave(); PV_ITEMS = null; pvRender();
    return toast(`Removed ${pvName(x)}`, () => { PV.sources.push(x); pvSave(); PV_ITEMS = null; pvRender(); }); }
  const fv = t.closest("[data-pv-fav]"); if (fv) { const x = PV_LIST[+fv.dataset.pvFav]; if (!x) return;
    const on = pvToggleFav(x); fv.classList.toggle("on", on); fv.setAttribute("aria-pressed", on);
    if (PV_FILTER === "saved" && !on) pvRender();
    return toast(on ? "Saved to \u2665 Saved" : "Removed from Saved", () => { pvToggleFav(x); pvRender(); }); }
  const hd = t.closest("[data-pv-hide]"); if (hd) { const x = PV_LIST[+hd.dataset.pvHide], post = hd.closest(".pv-post"); if (!x) return;
    // Take it out where it stands, without redrawing, so the stream doesn't jump.
    pvHide(x, true); post.hidden = true;
    return toast("Hidden. It won't show again", () => { pvHide(x, false); post.hidden = false; }); }
  const op = t.closest("[data-pv-open]"); if (op) return pvViewer(+op.dataset.pvOpen);
});
window.pvRender = pvRender;

// ---- the full-screen viewer
function pvViewer(i, d) {
  while (d && PV_LIST[i] && PV_FILTER !== "saved" && pvHidden(PV_LIST[i])) i += d;  // swipe past hidden posts
  document.querySelector(".pv-view")?.remove(); PV_OPEN = i;
  const p = PV_LIST[i]; if (!p) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const media = p.kind === "text" ? `<div class="pv-read" id="pvRead">${p.body ? p.body.split(/\n\s*\n/).map(x => `<p>${esc(x)}</p>`).join("") : "<p class='empty'>Loading the story…</p>"}</div>`
    : p.kind === "video" ? `<video src="${esc(p.src)}" ${still ? "" : "autoplay"} loop muted playsinline controls poster="${esc(p.thumb)}"></video>`
    : p.kind === "link" ? (p.thumb ? `<img src="${esc(p.thumb)}" alt="" referrerpolicy="no-referrer">` : `<p class="empty">This post links elsewhere.</p>`)
    : `<img src="${esc(p.src || p.thumb)}" alt="" referrerpolicy="${p.ref ? "origin" : "no-referrer"}" onerror="if('${esc(p.thumb)}'&&this.src!=='${esc(p.thumb)}')this.src='${esc(p.thumb)}'">`;
  document.body.insertAdjacentHTML("beforeend", `<div class="pv-view ${p.kind === "text" ? "text" : ""}" role="dialog" aria-modal="true" aria-label="${esc(p.title)}">
    <div class="bar2"><button class="btn" data-pvv="close">&#8592; Back</button><span class="sp"></span>
      <button class="btn" data-pvv="prev" aria-label="Previous" ${i ? "" : "disabled"}>&#8249;</button><button class="btn" data-pvv="next" aria-label="Next" ${i < PV_LIST.length - 1 ? "" : "disabled"}>&#8250;</button></div>
    ${p.kind === "text" ? `<div class="cap">${esc(p.title)}</div>` : ""}
    <div class="media">${media}</div>
    ${p.kind === "text" ? "" : `<div class="cap">${esc(p.title)}</div>`}
    <div class="meta"><span class="src">${esc(p.from)}</span>${p.ts ? `<span class="dot">${ago(p.ts)} ago</span>` : ""}<span class="dot"><a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Original &#8599;</a></span>${p.kind === "link" && p.src ? `<span class="dot"><a href="${esc(p.src)}" target="_blank" rel="noopener noreferrer">Open link &#8599;</a></span>` : ""}</div></div>`);
  if (p.kind === "text" && !p.body) pvStoryText(p.link).then(r => {
    if (PV_OPEN !== i || !$("#pvRead")) return;
    $("#pvRead").innerHTML = r.paras.map(x => `<p>${esc(x)}</p>`).join("") + (r.next ? `<p><a href="${esc(r.next)}" target="_blank" rel="noopener noreferrer">Next part &#8599;</a></p>` : "");
  }).catch(e => { if ($("#pvRead")) $("#pvRead").innerHTML = `<p class="pv-bad">Couldn't load the story here: ${esc(e.message)}</p><p><a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Open it on its site &#8599;</a></p>`; });
  window.pvFull?.(p, i);  // a preview-only picture fetches its full size when opened
}
function pvClose() { document.querySelector(".pv-view")?.remove(); PV_OPEN = -1; }
document.addEventListener("click", e => {
  const t = e.target;
  const v = t.closest("[data-pvv]"); if (v) { const k = v.dataset.pvv; if (k === "close") pvClose(); else { const d = k === "next" ? 1 : -1; pvViewer(PV_OPEN + d, d); } return; }
});
document.addEventListener("keydown", e => {
  if (PV_OPEN < 0) return;
  if (e.key === "Escape") { e.stopImmediatePropagation(); pvClose(); }
  else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const d = e.key === "ArrowRight" ? 1 : -1; pvViewer(Math.max(0, Math.min(PV_LIST.length - 1, PV_OPEN + d)), d); }
}, true);
// Swipe left or right in the full-screen viewer for the next or previous item.
let PV_TX = null;
document.addEventListener("touchstart", e => { PV_TX = PV_OPEN >= 0 && e.touches.length === 1 && e.target.closest(".pv-view") ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, {passive: true});
document.addEventListener("touchend", e => {
  if (!PV_TX || PV_OPEN < 0 || e.target.closest(".pv-read")) return;
  const dx = e.changedTouches[0].clientX - PV_TX[0], dy = e.changedTouches[0].clientY - PV_TX[1]; PV_TX = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) { const d = dx < 0 ? 1 : -1, j = PV_OPEN + d; if (j >= 0 && j < PV_LIST.length) pvViewer(j, d); }
}, {passive: true});
