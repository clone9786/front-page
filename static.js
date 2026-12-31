// Front Page, hosted mode. Stands in for the PC server (frontpage.py) inside the browser:
// stories come from data/stories.json, your reads/saves/mutes live in this browser's localStorage,
// and comments are fetched live from Hacker News, Lemmy and Bluesky (or from a pre-built copy).
(function () {
  "use strict";
  const STATE_KEY = "fpState";
  const EMPTY = () => ({votes:{}, saved:{}, hidden:{}, seen:{}, weights:{}, mutedWords:[], mutedSources:[], mutedAuthors:[]});
  let DATA = null;
  const DISC_CACHE = new Map();

  // ---------------------------------------------------------------- state
  function loadState() {
    try { return Object.assign(EMPTY(), JSON.parse(localStorage.getItem(STATE_KEY) || "{}")); }
    catch (e) { return EMPTY(); }
  }
  function saveState(st) {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(st)); }
    catch (e) { // storage full: drop the oldest read marks and try once more
      const seen = Object.entries(st.seen).sort((a, b) => b[1] - a[1]).slice(0, 3000);
      st.seen = Object.fromEntries(seen);
      localStorage.setItem(STATE_KEY, JSON.stringify(st));
    }
  }
  function applyOps(ops) {
    const st = loadState();
    for (const op of ops || []) {
      if (op.key == null) st[op.section] = op.value;
      else if (op.value == null) delete (st[op.section] || {})[op.key];
      else (st[op.section] = st[op.section] || {})[op.key] = op.value;
    }
    st.updated = Date.now();
    saveState(st);
  }
  function pruneSeen(st) {
    // read marks only matter while a story is still in the feed (a few days)
    const cutoff = Date.now() - 8 * 86400 * 1000;
    for (const [k, v] of Object.entries(st.seen)) if (v < cutoff) delete st.seen[k];
    return st;
  }
  function merge(a, b) {
    const out = EMPTY();
    for (const sec of ["seen", "saved", "hidden"]) {
      out[sec] = Object.assign({}, a[sec] || {});
      for (const [k, v] of Object.entries(b[sec] || {})) out[sec][k] = Math.max(out[sec][k] || 0, v);
    }
    const newer = (b.updated || 0) > (a.updated || 0) ? b : a, older = newer === a ? b : a;
    out.votes = Object.assign({}, older.votes, newer.votes);
    out.weights = Object.assign({}, older.weights, newer.weights);
    for (const sec of ["mutedWords", "mutedSources", "mutedAuthors"]) out[sec] = [...new Set([...(a[sec] || []), ...(b[sec] || [])])];
    // Binder, wishlist, saved comments: entry by entry, the latest change wins (a removal is kept as q:0 / on:0 / off:1).
    for (const sec of ["binder", "wish", "ckept", "calls", "novel", "flix", "basket", "moves", "artists", "games", "lang"]) {
      const m = Object.assign({}, a[sec] || {});
      for (const [k, v] of Object.entries(b[sec] || {})) if (!m[k] || (v.t || 0) > (m[k].t || 0)) m[k] = v;
      if (Object.keys(m).length) out[sec] = m;
    }
    out.updated = Date.now();
    return out;
  }

  // sync code: gzip + base64url of the state, so it fits in a text message or a link
  async function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let out = bytes;
    if (window.CompressionStream) out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    let s = ""; for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    return (window.CompressionStream ? "z" : "j") + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function decode(code) {
    code = code.trim().replace(/^.*#sync=/, "");
    const kind = code[0], b64 = code.slice(1).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
    let bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    if (kind === "z") bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    else if (kind !== "j") throw new Error("not a Front Page sync code");
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  let pvIn = false;  // did the last imported link carry a Private list or relay?
  async function importCode(code) {
    const incoming = await decode(code);
    if (!incoming || typeof incoming !== "object" || !incoming.seen) throw new Error("not a Front Page sync code");
    const pv = incoming.private; delete incoming.private; pvIn = !!pv;
    saveState(merge(loadState(), incoming));
    if (pv && Array.isArray(pv.sources)) {  // the Private section's list: union, like everything else
      let mine = {}; try { mine = JSON.parse(localStorage.fpPrivate || "{}"); } catch (e) {}
      const srcs = [...(mine.sources || [])]; for (const x of pv.sources) if (!srcs.includes(x)) srcs.push(x);
      const fav = [...(mine.fav || [])], have = new Set(fav.map(x => x.src || x.link));
      for (const x of pv.fav || []) if (!have.has(x.src || x.link)) fav.push(x);
      localStorage.fpPrivate = JSON.stringify({on: !!(mine.on || pv.on), sources: srcs, relay: mine.relay || pv.relay || "", fav, updated: Math.max(+mine.updated || 0, +pv.updated || 0)});  // never newer than the relay copy, so a link can't overwrite it
    }
  }

  // ------------------------------------------------------------- fetching
  async function getJSON(url, timeoutMs) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs || 15000);
    try {
      const r = await fetch(url, {signal: ctl.signal, headers: {"Accept": "application/json"}});
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function loadStories() {
    DATA = await getJSON("data/stories.json?t=" + Math.floor(Date.now() / 60000), 30000);
    if (!navigator.onLine && DATA && DATA.fetched_at) setTimeout(() => window.toast && toast("You're offline. This is the last edition you loaded."), 600);
    return DATA;
  }
  // Offline reading: a small service worker keeps the last edition (see sw.js).
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // --------------------------------------------------------- text helpers (ported from frontpage.py)
  const STOP = new Set(`the a an and or of to in on for with from by at as is are was were be been it its this that these
those after over into about than then out up new says said will can could would should may not no but how why what
who when where which more most just your you our their his her they them we us he she has have had do does did
amid after before during against under first last next year years week day today says report reports
january february march april may june july august september october november december what's here's`.split(/\s+/));
  function titleTokens(t) {
    const m = (t || "").toLowerCase().replace(/’/g, "'").match(/[a-z0-9']+/g) || [];
    return new Set(m.filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)));
  }
  function similar(a, b) {
    const ta = titleTokens(a), tb = titleTokens(b);
    if (!ta.size || !tb.size) return 0;
    let inter = 0; ta.forEach(w => { if (tb.has(w)) inter++; });
    return inter / (ta.size + tb.size - inter);
  }
  function normUrl(u) {
    if (!u) return "";
    try {
      const p = new URL(u.trim());
      let host = p.host.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
      const q = [...p.searchParams].filter(([k]) => !/^(utm_|fbclid|gclid|ref)/i.test(k));
      const qs = q.length ? "?" + new URLSearchParams(q).toString() : "";
      return host + p.pathname.replace(/\/+$/, "") + qs;
    } catch (e) { return u; }
  }
  function htmlToText(s) {
    if (!s) return "";
    const doc = new DOMParser().parseFromString(s.replace(/<p>/gi, "\n\n<p>").replace(/<br\s*\/?>/gi, "\n"), "text/html");
    doc.querySelectorAll("a[href]").forEach(a => { const h = a.getAttribute("href"); if (h && !a.textContent.includes(h.slice(0, 30))) a.textContent += ` (${h})`; });
    return (doc.body.textContent || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
  const isoTs = s => { const t = Date.parse(s || ""); return isNaN(t) ? Date.now() / 1000 : t / 1000; };

  // -------------------------------------------------------------- threads
  async function hnTree(id) {
    const d = await getJSON(`https://hn.algolia.com/api/v1/items/${id}`);
    const conv = (node, depth) => (node.children || []).filter(c => c.text).map(c => ({
      author: c.author || "[deleted]", text: htmlToText(c.text), ts: c.created_at_i, score: null,
      replies: depth < 6 ? conv(c, depth + 1) : []}));
    return conv(d, 0);
  }
  async function lemmyTree(inst, pid) {
    const d = await getJSON(`https://${inst}/api/v3/comment/list?post_id=${pid}&sort=Top&limit=150&max_depth=8&type_=All`);
    const nodes = new Map(), roots = [];
    for (const cv of d.comments || []) {
      const c = cv.comment || {};
      if (c.deleted || c.removed) continue;
      nodes.set(c.id, {author: (cv.creator || {}).name || "?", author_since: isoTs((cv.creator || {}).published),
        text: c.content || "", ts: isoTs(c.published), score: (cv.counts || {}).score, replies: [], _path: c.path || "0"});
    }
    for (const n of nodes.values()) {
      const parts = n._path.split("."), parent = parts.length > 2 ? Number(parts[parts.length - 2]) : null;
      if (parent && nodes.has(parent)) nodes.get(parent).replies.push(n); else roots.push(n);
    }
    for (const n of nodes.values()) { delete n._path; n.replies.sort((a, b) => (b.score || 0) - (a.score || 0)); }
    return roots.sort((a, b) => (b.score || 0) - (a.score || 0));
  }
  async function bskyTree(uri) {
    const d = await getJSON("https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri=" + encodeURIComponent(uri) + "&depth=6");
    const conv = node => (node.replies || []).filter(r => r.post).map(r => ({
      author: r.post.author?.handle || "?", text: r.post.record?.text || "", ts: isoTs(r.post.record?.createdAt),
      score: r.post.likeCount, replies: conv(r)})).sort((a, b) => (b.score || 0) - (a.score || 0));
    return conv(d.thread || {});
  }
  function threadFor(id) {
    const i = id.indexOf(":"), kind = id.slice(0, i), rest = id.slice(i + 1);
    if (kind === "hn") return hnTree(rest);
    if (kind === "bsky") return bskyTree(rest);
    if (kind === "lemmy") { const j = rest.indexOf(":"); return lemmyTree(rest.slice(0, j), rest.slice(j + 1)); }
    return Promise.resolve([]);
  }

  async function elsewhere(url, exclude) {
    const found = [], errors = [];
    if (!url) return [found, errors];
    const q = encodeURIComponent(url);
    await Promise.all([
      getJSON(`https://hn.algolia.com/api/v1/search?tags=story&restrictSearchableAttributes=url&query=${q}&hitsPerPage=5`).then(d => {
        for (const h of d.hits || []) {
          if (exclude.has("hn:" + h.objectID) || normUrl(h.url) !== normUrl(url)) continue;
          found.push({platform: "Hacker News", title: h.title, id: "hn:" + h.objectID,
            thread_url: "https://news.ycombinator.com/item?id=" + h.objectID, score: h.points, comments: h.num_comments});
        }
      }).catch(e => errors.push("Hacker News: " + e.message)),
      getJSON(`https://lemmy.world/api/v3/search?q=${q}&type_=Url&listing_type=All&limit=5`).then(d => {
        for (const pv of d.posts || []) {
          const id = "lemmy:lemmy.world:" + pv.post.id; if (exclude.has(id)) continue;
          found.push({platform: "Lemmy !" + (pv.community?.name || "?"), title: pv.post.name, id,
            thread_url: "https://lemmy.world/post/" + pv.post.id, score: pv.counts?.score, comments: pv.counts?.comments});
        }
      }).catch(e => errors.push("Lemmy: " + e.message)),
    ]);
    return [found, errors];
  }
  async function byHeadline(story, exclude) {
    const found = [], errors = [];
    const toks = [...titleTokens(story.title)].sort((a, b) => b.length - a.length).slice(0, 6);
    if (toks.length < 3) return [found, errors];
    const q = encodeURIComponent(toks.join(" ")), since = Math.floor(story.ts - 3 * 86400);
    await Promise.all([
      getJSON(`https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=10&query=${q}&optionalWords=${q}&numericFilters=created_at_i>${since},num_comments>2`).then(d => {
        for (const h of d.hits || []) {
          const id = "hn:" + h.objectID;
          if (exclude.has(id) || similar(h.title, story.title) < 0.34) continue;
          found.push({platform: "Hacker News", title: h.title, id, thread_url: "https://news.ycombinator.com/item?id=" + h.objectID,
            comments: h.num_comments, match: "headline"});
        }
      }).catch(e => errors.push("Hacker News headline search: " + e.message)),
      getJSON(`https://lemmy.world/api/v3/search?q=${q}&type_=Posts&listing_type=All&sort=TopWeek&limit=10`).then(d => {
        for (const pv of d.posts || []) {
          const id = "lemmy:lemmy.world:" + pv.post.id, n = pv.counts?.comments || 0;
          if (exclude.has(id) || n < 2 || similar(pv.post.name, story.title) < 0.34) continue;
          found.push({platform: "Lemmy !" + (pv.community?.name || "?"), title: pv.post.name, id,
            thread_url: "https://lemmy.world/post/" + pv.post.id, comments: n, match: "headline"});
        }
      }).catch(e => errors.push("Lemmy headline search: " + e.message)),
    ]);
    return [found, errors];
  }

  async function liveDiscussion(story) {
    let ids = [{id: story.id, source: story.source, thread_url: story.thread_url}]
      .concat((story.also || []).map(a => ({id: a.id, source: a.source, thread_url: a.thread_url})))
      .concat((story.related || []).filter(r => r.comments).map(r => ({id: r.id, source: r.source, thread_url: r.thread_url})));
    const seen = new Set(); ids = ids.filter(t => !seen.has(t.id) && seen.add(t.id));
    const [[other, e1], [head, e2]] = await Promise.all([elsewhere(story.url, seen), byHeadline(story, seen)]);
    const errors = e1.concat(e2), otherIds = new Set(other.map(o => o.id));
    const all = other.concat(head.filter(h => !otherIds.has(h.id)));
    const want = ids.filter(t => !t.id.startsWith("rss:")).slice(0, 8)
      .concat(all.filter(o => o.id).sort((a, b) => (b.comments || 0) - (a.comments || 0)).slice(0, 3)
        .map(o => ({id: o.id, source: o.platform, thread_url: o.thread_url})));
    const threads = [];
    await Promise.all(want.map(t => threadFor(t.id)
      .then(c => threads.push({source: t.source, thread_url: t.thread_url, comments: c, _i: want.indexOf(t)}))
      .catch(e => errors.push(`${t.source}: ${e.message === "Failed to fetch" ? "the site doesn't allow reading from other pages (open the thread instead)" : e.message}`))));
    threads.sort((a, b) => a._i - b._i).forEach(t => delete t._i);
    return {story, threads, elsewhere: all, takes: story.takes || [], errors};
  }

  async function discussion(key) {
    if (DISC_CACHE.has(key)) return DISC_CACHE.get(key);
    if (!DATA) await loadStories();
    const story = DATA.stories.find(s => s.key === key);
    if (!story) return {error: "That story has dropped out of the feed. Try Refresh."};
    let d = null;
    if (story.pre) {
      try { d = await getJSON(`data/d/${story.pre}.json`); } catch (e) { d = null; }
    }
    if (!d) d = await liveDiscussion(story);
    d.ai_ready = false;
    if (!d.ai) d.ai_note = DATA.ai_on
      ? "AI takes are written during the scheduled build for the busiest stories on each board. This one doesn't have one (yet)."
      : "The AI take is off on the hosted copy. Adding an ANTHROPIC_API_KEY secret to the GitHub repo turns it on for the top stories.";
    d.errors = d.errors || [];
    DISC_CACHE.set(key, d);
    return d;
  }

  // ------------------------------------------------------------ the shim
  window.FP_SHIM = async function (path, opts) {
    const u = new URL(path, location.href), method = (opts && opts.method) || "GET";
    if (u.pathname.endsWith("/api/info")) {
      return {version: DATA?.version, hosted: true, local: false, phone_links: [], ai_enabled: !!DATA?.ai_on,
        refreshing: false};
    }
    if (u.pathname.endsWith("/api/stories")) { DISC_CACHE.clear(); return loadStories(); }
    if (u.pathname.endsWith("/api/state")) {
      if (method === "POST") { applyOps(JSON.parse(opts.body).ops); return {ok: true}; }
      return loadState();
    }
    if (u.pathname.endsWith("/api/discussion")) return discussion(u.searchParams.get("key"));
    if (u.pathname.endsWith("/api/refresh")) return {ok: true};
    return {error: "not available on the hosted copy"};
  };

  // a sync link (…#sync=CODE) imports itself, then cleans the address bar
  if (location.hash.startsWith("#sync=")) {
    const code = location.hash;
    history.replaceState(null, "", location.pathname + location.search);
    // reload once so a newly turned-on Private section (and its synced list) shows straight away
    importCode(code).then(() => { window.FP_SYNCED = true; let pv = {}; try { pv = JSON.parse(localStorage.fpPrivate || "{}"); } catch (e) {} if (pvIn) location.reload(); }).catch(e => alert("That sync link didn't work: " + e.message));
  }

  // a commute setup link (…#commute=CODE, copied from Around Town): bus.js reads it and checks what's in it
  if (location.hash.startsWith("#commute=")) {
    sessionStorage.fpCommute = location.hash;
    history.replaceState(null, "", location.pathname);
    const go = setInterval(() => { const b = document.querySelector('#boards [data-view="town"]'); if (b) { clearInterval(go); b.click(); } }, 200);
  }

  // ------------------------------------------------- hosted-only buttons
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function modal(html) {
    document.body.insertAdjacentHTML("beforeend", `<div class="modal"><div class="box">${html}<p><button class="btn" onclick="this.closest('.modal').remove()">Close</button></p></div></div>`);
    return document.body.lastElementChild;
  }
  async function openSync() {
    const st = pruneSeen(loadState());
    try { const pv = JSON.parse(localStorage.fpPrivate || "null"); if (pv && pv.on) st.private = pv; } catch (e) {}
    const code = await encode(st);
    const link = location.origin + location.pathname + "#sync=" + code;
    const m = modal(`<h3 style="margin-top:0">Phone, PC and sync</h3>
      <p>This page works anywhere: bookmark <b>${esc(location.origin + location.pathname)}</b> on your phone. iPhone: Share, then Add to Home Screen. Android: menu, then Add to Home screen.</p>
      <p>What you've read, saved, hidden and muted is kept in <b>this browser only</b>. To copy it to another device, send yourself this link and open it there (it merges, nothing is lost):</p>
      <p><button class="btn" id="syCopyLink">Copy sync link</button> <button class="btn" id="syShare">Share...</button> <span class="kbd" id="syMsg">${Math.round(link.length / 1024)} KB</span></p>
      <details><summary>Or paste a sync code / link from another device</summary>
        <textarea id="syIn" aria-label="Sync code or link" rows="3" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:6px"></textarea>
        <p><button class="btn" id="syImport">Import</button> <button class="btn" id="syFile">Save backup file</button></p></details>
      <p class="kbd">Stories update about every 30 minutes on GitHub; your PC doesn't need to be on. The page and the board list are public; your reading history isn't sent anywhere.</p>`);
    const msg = t => { m.querySelector("#syMsg").textContent = t; };
    m.querySelector("#syCopyLink").onclick = async () => { try { await navigator.clipboard.writeText(link); msg("Copied. Text or email it to yourself."); } catch (e) { m.querySelector("#syIn").value = link; msg("Copy it from the box below."); } };
    const share = m.querySelector("#syShare");
    if (!navigator.share) share.remove(); else share.onclick = () => navigator.share({title: "Front Page sync", url: link}).catch(() => {});
    m.querySelector("#syImport").onclick = async () => {
      try { await importCode(m.querySelector("#syIn").value); m.remove(); location.reload(); }
      catch (e) { msg("That didn't work: " + e.message); }
    };
    m.querySelector("#syFile").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(st)], {type: "application/json"}));
      a.download = "front-page-state.json"; a.click();
    };
  }
  function openHostedSettings() {
    const h = DATA?.health || [], ok = h.filter(x => x.ok).length, bad = h.filter(x => !x.ok && !x.skipped);
    modal(`<h3 style="margin-top:0">Settings</h3>
      <p>Front Page rebuilds itself about every 30 minutes. To add, change or drop a source, ask Claude in the Front-Page project.</p>
      <p><b>Last build:</b> ${DATA ? new Date(DATA.fetched_at * 1000).toLocaleString() : "?"} · ${ok}/${h.length} sources OK · ${DATA?.prebuilt || 0} discussions pre-loaded</p>
      ${bad.length ? `<details><summary>${bad.length} sources failing</summary>${bad.map(x => esc(x.source + ": " + x.error)).join("<br>")}</details>` : ""}
      ${DATA?.ai_on ? `<p><b>AI take:</b> on, for the busiest stories on each board.</p>` : ""}
      <p><button class="btn" id="hsTune">Tune: boosted and hidden sources, mutes</button></p>
      <p><button class="btn" id="hsReset">Clear this browser's read marks</button></p>`);
    document.getElementById("hsTune").onclick = () => window.openPrefs && window.openPrefs();
    document.getElementById("hsReset").onclick = () => { const st = loadState(); st.seen = {}; saveState(st); location.reload(); };
  }
  document.addEventListener("DOMContentLoaded", () => {
    const phone = document.getElementById("phone"), settings = document.getElementById("settings"), refresh = document.getElementById("refresh");
    if (phone) { phone.textContent = "Sync"; phone.onclick = openSync; }
    if (settings) settings.onclick = openHostedSettings;
    if (refresh) refresh.title = "Load the latest build (stories update about every 30 minutes)";
    // the AI-take setup button inside a story points here too
    document.addEventListener("click", e => { if (e.target.id === "openSettings") { e.stopImmediatePropagation(); openHostedSettings(); } }, true);
  });
})();
