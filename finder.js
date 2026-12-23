// Two finders for Private, loaded on demand. "Find more like my ♥s" suggests creators and tags to add as
// sources, from what you've saved. "Search stories" finds stories by words, not only by a site's own tags:
// it checks titles, descriptions and codes first, then reads the stories themselves. Everything happens in
// this browser (and through your relay, like the rest of Private); nothing is published.
(() => {
let RET = null, WHAT = "";
const $f = q => document.querySelector(".fd " + q);
function open(what) {
  close(); WHAT = what; RET = document.activeElement;
  document.body.insertAdjacentHTML("beforeend", `<div class="fd" role="dialog" aria-modal="true" aria-label="${what === "suggest" ? "Find more" : "Search stories"}"><div class="fd-in"><div class="fd-h"><h2>${what === "suggest" ? "More like your &#9829;s" : "Search stories"}</h2><button class="btn" data-fd="close">Close</button></div><div class="fd-b"></div></div></div>`);
  document.documentElement.classList.add("fd-on");
  if (what === "suggest") suggest(); else stories();
  $f("[data-fd=close]").focus();
}
function close() {
  if (!WHAT) return; STOP++; document.querySelector(".fd")?.remove(); document.documentElement.classList.remove("fd-on"); WHAT = "";
  if ($("#view").value === "private") pvRender();  // the reader borrowed Private's list, or a source was added
  RET?.focus?.();
}

// --- suggestions ---
const NO = () => { try { return JSON.parse(localStorage.fpSuggestNo || "[]"); } catch (e) { return []; } };
// Older ♥s were saved before tags were kept: ask their sites for the tags, a page of ids at a time.
async function enrich() {
  const need = PV.fav.filter(x => !x.tags), at = {};
  for (const x of need) { const p = PV_POOL.find(y => pvFavKey(y) === pvFavKey(x) && y.tags); if (p) { x.tags = p.tags.slice(0, 25); x.by = p.by; } }
  const rg = need.filter(x => !x.tags && /redgifs\.com\/watch\//.test(x.link)).slice(0, 200), id = x => x.link.split("/").pop();
  for (let i = 0; i < rg.length; i += 50) try {
    const tok = await pvRedgifsToken(), part = rg.slice(i, i + 50), d = await pvFetch("https://api.redgifs.com/v2/gifs?ids=" + part.map(id).join(","), "json", {Authorization: "Bearer " + tok});
    const by = Object.fromEntries((d.gifs || []).map(g => [g.id, pvRedgif(g)])); part.forEach(x => { x.tags = by[id(x)]?.tags.slice(0, 25) || []; x.by = by[id(x)]?.by; });
  } catch (e) { break; }
  const boards = new Set(PV.sources.map(pvDetect).filter(s => s?.kind === "dbooru").map(s => s.origin));
  for (const x of need) if (!x.tags && /^\d+$/.test(id(x))) { const o = new URL(x.link).origin; if (boards.has(o)) (at[o] = at[o] || []).push(x); }
  for (const o in at) for (let i = 0; i < Math.min(200, at[o].length); i += 40) try {
    const part = at[o].slice(i, i + 40), r = await PV_FETCH.dbooru({origin: o, tags: "id:" + part.map(id).join(",")}, null), by = Object.fromEntries(r.items.map(y => [y.link, y]));
    part.forEach(x => { x.tags = by[x.link]?.tags.slice(0, 25) || []; x.by = by[x.link]?.by; });
  } catch (e) { break; }
  if (need.some(x => x.tags)) pvSave();
}
const us = t => encodeURIComponent(t.replace(/ /g, "_"));
// The address that would make a creator or a tag a source, on the site the ♥ came from.
function lineFor(x, what, name) {
  let u; try { u = new URL(x.link); } catch (e) { return ""; }
  const h = u.hostname.replace(/^www\./, "");
  if (h === "redgifs.com") return what === "by" ? `https://www.redgifs.com/users/${encodeURIComponent(name)}` : `https://www.redgifs.com/browse?tags=${encodeURIComponent(name)}`;
  if (h === "bsky.app") return what === "by" ? `https://bsky.app/profile/${name}` : "";
  if (u.searchParams.get("s") === "view") return `${u.origin + u.pathname}?page=post&s=list&tags=${us(name)}`;
  if (/^\/posts\/\d+$/.test(u.pathname)) return `${u.origin}/posts?tags=${us(name)}`;
  if (what === "by" && /^\/@/.test(u.pathname) && !name.includes("@")) return `${u.origin}/@${name}`;
  return "";
}
// What stands out in your ♥s: seen in several of them, and clearly more there than in the stream at large.
function ideas() {
  const have = new Set(PV.sources.map(l => pvDetect(l)?.key)), no = new Set(NO()), c = {}, tagged = PV.fav.filter(x => x.tags?.length), pool = PV_POOL.filter(x => x.tags?.length);
  const base = {}; for (const x of pool) for (const t of new Set(x.tags)) base[t] = (base[t] || 0) + 1;
  const put = (x, what, name) => {
    const line = lineFor(x, what, name), key = line && pvDetect(line)?.key; if (!key || have.has(key) || no.has(key) || PV_BAR.test(name)) return;
    const e = c[key] = c[key] || {what, name, line, key, n: 0, thumbs: []}; e.n++; if (x.thumb && e.thumbs.length < 4) e.thumbs.push(x);
  };
  for (const x of PV.fav) { if (x.by) put(x, "by", x.by); for (const t of new Set(x.tags || [])) put(x, "tag", t); }
  const lift = e => (e.n / Math.max(1, tagged.length)) / (((base[e.name] || 0) + 1) / (pool.length + 2));
  const all = Object.values(c);
  return {by: all.filter(e => e.what === "by" && e.n >= 2).sort((a, b) => b.n - a.n).slice(0, 12),
          tag: all.filter(e => e.what === "tag" && e.n >= 3 && (base[e.name] || 0) < pool.length * 0.4 + 1).map(e => ({...e, s: Math.log(1 + e.n) * Math.min(4, lift(e))})).sort((a, b) => b.s - a.s).slice(0, 14)};
}
let IDEAS = [];
function drawIdeas() {
  const b = $f(".fd-b"); if (!b || WHAT !== "suggest") return;
  const r = ideas(); IDEAS = [...r.by, ...r.tag];
  const row = e => `<li><div class="fd-t">${e.thumbs.map(x => `<img src="${esc(x.thumb)}" alt="" loading="lazy" referrerpolicy="${x.ref ? "origin" : "no-referrer"}" onerror="this.remove()">`).join("")}</div>
    <div class="fd-w"><b>${e.what === "by" ? esc(e.name) : "#" + esc(e.name)}</b><small>You've &#9829;'d ${e.n} · ${esc(new URL(e.line).hostname.replace(/^www\./, ""))}</small></div>
    <a class="btn" href="${esc(e.line)}" target="_blank" rel="noopener noreferrer">Look &#8599;</a><button class="btn go" data-fd="add" data-k="${esc(e.key)}">Add</button><button class="fd-x" data-fd="no" data-k="${esc(e.key)}" aria-label="Not interested in ${esc(e.name)}">&#10005;</button></li>`;
  b.innerHTML = IDEAS.length ? `<p class="note">Worked out from your ${PV.fav.length} saved posts. Add one and it joins your sources like any other.</p>${r.by.length ? `<h3>Creators</h3><ul>${r.by.map(row).join("")}</ul>` : ""}${r.tag.length ? `<h3>Tags</h3><ul>${r.tag.map(row).join("")}</ul>` : ""}`
    : `<p class="note">Nothing stands out yet. &#9829; more posts, in Private or any deck, and creators and tags worth following show up here.</p>`;
}
async function suggest() { $f(".fd-b").innerHTML = `<p class="note">Looking through your saved posts…</p>`; await enrich(); drawIdeas(); }

// --- story search ---
let STOP = 0, FOUND = [], LEFT = [], TERMS = [], READING = false, INFO = "";
const SC = "fp-read-stories";  // word counts per story, kept in this browser so a story is read only once
// "zombie" finds "zombies" and "zombiefication", and the other way round: words are cut to their stem and
// matched from the start of a word. A comma means "and", a slash means "or".
function stem(w) {
  const s = w.replace(/(ifications?|fications?|izations?|ingly|ings?|ied|ies|ers?|ed|es|s|y)$/, "");
  return s.length >= 4 ? s : w;
}
const words = t => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").match(/[a-z0-9]+/g) || [];
const terms = q => String(q).split(",").map(p => p.split("/").map(o => words(o).map(stem)).filter(o => o.length)).filter(p => p.length);
// How many times a term is there: every word of one of its choices, counted by the rarest of them.
const hits = (bag, term) => Math.max(...term.map(opt => Math.min(...opt.map(st => { let n = 0; for (const w in bag) if (w === st || st.length >= 3 && w.startsWith(st)) n += bag[w]; return n; }))));
const bagOf = t => { const b = Object.create(null); for (const w of words(t)) b[w] = (b[w] || 0) + 1; return b; };
// A story answers the search when every term is in its title, codes or description, or keeps coming up in its text.
function judge(s, ts) {
  const card = bagOf(s.title + " " + s.snippet), text = s.bag || {};
  const r = ts.map(t => ({card: hits(card, t), text: hits(text, t)}));
  if (!r.every(x => x.card || x.text >= 3)) return null;
  return {deep: r.some(x => !x.card), n: r.reduce((n, x) => n + x.text, 0), score: r.reduce((n, x) => n + (x.card ? 3 : 0) + Math.log(1 + x.text), 0)};
}
const PAGES = () => { try { return JSON.parse(localStorage.fpStoryPages || "[]"); } catch (e) { return []; } };
const storyLines = () => PV.sources.filter(l => pvDetect(l)?.kind === "web" && (!PV_STATUS[l]?.kinds || PV_STATUS[l].kinds.includes("stories")));
async function listing(url) {
  const t = await pvFetch(url, "text");
  return (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<(rss|feed|rdf:RDF)\b/i.test(t) ? pvFeedItems(t, url) : pvPageItems(t, url, 3000)).filter(x => x.kind === "text" && pvOK(x));
}
// A story's words. Many sites open on a cover page with the chapters linked from it: read those too.
async function readStory(s) {
  const box = await caches.open(SC).catch(() => null), had = await box?.match(s.link).catch(() => null);
  if (had) { const d = await had.json(); s.bag = d.bag; s.first = d.first; return; }
  const doc = async u => new DOMParser().parseFromString(await pvFetch(u, "text"), "text/html");
  const d = await doc(s.link), text = x => { x.querySelectorAll("script, style, nav, footer, form").forEach(e => e.remove()); return x.body?.textContent || ""; };
  const dir = s.link.split(/[?#]/)[0].replace(/[^/]*$/, "");
  const parts = new URL(dir).pathname.length < 2 ? [] : [...new Set([...d.querySelectorAll("a[href]")].map(a => { try { return new URL(a.getAttribute("href"), s.link).href.split("#")[0]; } catch (e) { return ""; } }))]
    .filter(u => u.startsWith(dir) && u !== s.link && u !== dir && /\.html?$|\/[^.]*$/i.test(u.slice(dir.length - 1)) && !/index\.html?$/i.test(u)).slice(0, 3);
  let all = text(d); s.first = "";
  if (words(all).length < 900 && parts.length) { s.first = parts[0]; for (const u of parts) try { all += "\n" + text(await doc(u)); } catch (e) {} }
  s.bag = bagOf(all);
  box?.put(s.link, new Response(JSON.stringify({bag: s.bag, first: s.first}))).catch(() => {});
}
function stories() {
  const last = localStorage.fpStoryQ || "", lines = [...storyLines(), ...PAGES()];
  $f(".fd-b").innerHTML = `<form class="fd-q"><input id="fdQ" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Words, with commas between" aria-label="Words to find" value="${esc(last)}"><button class="btn go">Search</button></form>
    <p class="note">A comma means both, a slash means either. Word endings don't matter. It checks titles and descriptions first, then reads the stories themselves.</p>
    <details class="fd-p"${lines.length ? "" : " open"}><summary>Looking in ${lines.length} page${lines.length === 1 ? "" : "s"}</summary><ul>${storyLines().map(l => `<li><span>${esc(pvName(l))}</span><small>from your sources</small></li>`).join("")}${PAGES().map((l, i) => `<li><span>${esc(pvName(l))}</span><button class="fd-x" data-fd="page-x" data-i="${i}" aria-label="Remove ${esc(pvName(l))}">&#10005;</button></li>`).join("")}</ul>
      <form class="fd-q page"><input id="fdP" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste a tag or index page to search too" aria-label="Page to search too"><button class="btn">Add</button></form></details>
    <div class="fd-r"></div>`;
  $f(".fd-q").onsubmit = e => { e.preventDefault(); find($("#fdQ").value); };
  $f(".fd-q.page").onsubmit = e => { e.preventDefault(); const s = pvDetect($("#fdP").value); if (s?.kind !== "web") return toast("Paste a page's full address"); localStorage.fpStoryPages = JSON.stringify([...new Set([...PAGES(), s.url])]); localStorage.fpStoryQ = $("#fdQ").value; stories(); $f(".fd-p").open = true; };
  if (FOUND.length) results();
}
const sortFound = () => FOUND.sort((a, b) => b.m.score - a.m.score);
function results() {
  const el = $f(".fd-r"); if (!el) return;
  el.innerHTML = `<p class="note" aria-live="polite">${esc(INFO)}</p><ul class="fd-s">${FOUND.map((s, i) => `<li><button data-fd="read" data-i="${i}"><b>${esc(s.title)}</b>${s.snippet ? `<span>${esc(s.snippet)}</span>` : ""}<small>${s.m.deep ? "Found in the story itself" : "In its title or description"}${s.m.n ? ` · ${s.m.n} mention${s.m.n === 1 ? "" : "s"}` : ""} · ${esc(s.from)}</small></button></li>`).join("")}</ul>
    ${READING ? `<button class="btn" data-fd="stop">Stop reading</button>` : LEFT.length ? `<button class="btn go" data-fd="deeper">Read ${Math.min(40, LEFT.length)} more stories</button>` : ""}`;
}
async function find(q) {
  TERMS = terms(q); if (!TERMS.length) return toast("Type a word or two");
  localStorage.fpStoryQ = q; const gen = ++STOP; FOUND = []; LEFT = []; READING = true; INFO = "Reading the lists…"; results();
  const got = new Map(); let bad = 0;
  await Promise.all([...new Set([...storyLines().map(l => pvDetect(l).url), ...PAGES()])].map(async u => {
    try { for (const s of await listing(u)) { const h = got.get(s.link); if (h) { if (!h.snippet.includes(s.snippet)) h.snippet += " " + s.snippet; } else got.set(s.link, {...s, from: pvName(u)}); } } catch (e) { bad++; }
  }));
  if (gen !== STOP) return;
  for (const s of got.values()) { const m = judge(s, TERMS); if (m) FOUND.push({...s, m}); else LEFT.push(s); }
  // Read first the stories that already answer part of the search.
  const part = s => TERMS.filter(t => hits(bagOf(s.title + " " + s.snippet), t)).length; LEFT = LEFT.map(s => [s, part(s)]).sort((a, b) => b[1] - a[1]).map(p => p[0]);
  sortFound(); READING = false; INFO = `${got.size} stories listed${bad ? `, ${bad} page${bad === 1 ? "" : "s"} couldn't be read` : ""}. ${FOUND.length} match by title or description.`; results();
  if (LEFT.length) deeper();
}
// Read stories in the background, 40 at a time (at most two at once from any one site), adding matches as they turn up.
async function deeper() {
  const gen = STOP, batch = LEFT.splice(0, 40); let done = 0, fail = 0; READING = true;
  const tick = () => { INFO = `${FOUND.length} found. Read ${done} of ${batch.length}${fail ? `, ${fail} wouldn't open` : ""}${LEFT.length ? `, ${LEFT.length} not read yet` : ""}.`; results(); };
  tick();
  const work = async () => { while (batch.length > next && gen === STOP) { const s = batch[next++];
    try { await readStory(s); } catch (e) { fail++; }
    if (gen !== STOP) return; done++; const m = s.bag && judge(s, TERMS); if (m) { FOUND.push({...s, m}); sortFound(); } tick(); } };
  let next = 0; await Promise.all([work(), work()]);
  if (gen === STOP) { READING = false; tick(); }
}
document.addEventListener("click", e => {
  const b = WHAT && e.target.closest("[data-fd]"); if (!b) return;
  const k = b.dataset.fd, it = IDEAS.find(x => x.key === b.dataset.k);
  if (k === "close") close();
  else if (k === "add" && it) { PV.sources.push(it.line); pvSave(); PV_ITEMS = null; drawIdeas(); toast(`Added ${it.what === "by" ? it.name : "#" + it.name}`, () => { PV.sources = PV.sources.filter(l => l !== it.line); pvSave(); PV_ITEMS = null; drawIdeas(); }); }
  else if (k === "no" && it) { localStorage.fpSuggestNo = JSON.stringify([...NO(), it.key].slice(-500)); drawIdeas(); toast("Won't suggest it again", () => { localStorage.fpSuggestNo = JSON.stringify(NO().filter(x => x !== it.key)); drawIdeas(); }); }
  else if (k === "page-x") { const p = PAGES(); p.splice(+b.dataset.i, 1); localStorage.fpStoryPages = JSON.stringify(p); stories(); $f(".fd-p").open = true; }
  else if (k === "stop") { STOP++; READING = false; INFO = `${FOUND.length} found. Stopped.`; results(); }
  else if (k === "deeper") deeper();
  else if (k === "read") {
    const i = +b.dataset.i, s = FOUND[i], show = () => { if (WHAT) { PV_LIST = FOUND.map(s => ({...s, link: s.first || s.link, body: ""})); pvViewer(FOUND.indexOf(s)); } };
    if (s.bag) show(); else { b.setAttribute("aria-busy", "true"); readStory(s).then(show, show); }  // find its first chapter before opening
  }
});
document.addEventListener("keydown", e => { if (WHAT && e.key === "Escape" && PV_OPEN < 0) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
const css = document.createElement("style");
css.textContent = `
html.fd-on { overflow:hidden; }
.fd { position:fixed; inset:0; z-index:60; overflow:auto; background:var(--bg); color:var(--text); padding:calc(14px + env(safe-area-inset-top)) 16px calc(26px + env(safe-area-inset-bottom)); }
.fd-in { max-width:680px; margin:0 auto; } .fd-h { display:flex; justify-content:space-between; align-items:center; gap:10px; } .fd-h h2 { font:italic 27px/1.2 var(--serif); margin:0; }
.fd .btn { min-height:40px; } .fd .btn.go { background:var(--accent); border-color:var(--accent); color:var(--bg); }
.fd .note { color:var(--dim); font-size:14px; } .fd h3 { font:600 12px var(--sans); text-transform:uppercase; letter-spacing:.12em; color:var(--accent); margin:22px 0 6px; }
.fd ul { list-style:none; margin:0; padding:0; } .fd li { display:flex; align-items:center; gap:8px; padding:10px 0; border-bottom:1px solid var(--line); }
.fd-t { display:flex; gap:4px; flex:none; width:104px; overflow:hidden; } .fd-t img { width:50px; height:50px; object-fit:cover; border-radius:6px; }
.fd-w { flex:1; min-width:0; } .fd-w b { display:block; overflow-wrap:anywhere; } .fd small { display:block; color:var(--dim); font-size:13px; }
.fd li a.btn { display:inline-flex; align-items:center; text-decoration:none; }
.fd-x { width:40px; height:40px; border:0; background:none; color:var(--dim); font-size:15px; cursor:pointer; flex:none; }
.fd-q { display:flex; gap:8px; margin:14px 0 6px; } .fd-q input { flex:1; min-width:0; height:44px; border-radius:999px; border:1px solid var(--line); background:var(--panel); color:var(--text); padding:0 16px; font:16px var(--sans); }
.fd-p summary { cursor:pointer; color:var(--link); font-size:14px; min-height:40px; display:flex; align-items:center; } .fd-p li span { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:14px; }
.fd-s li button { all:unset; cursor:pointer; display:block; width:100%; } .fd-s [aria-busy] { opacity:.5; } .fd-s b { font:600 19px/1.25 var(--serif); display:block; } .fd-s span { display:block; color:var(--dim); font-size:14px; margin:4px 0; }
.fd button:focus-visible, .fd input:focus-visible, .fd-s li button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
@media (max-width:600px) { .fd li a.btn { display:none; } .fd-t { width:50px; } }
`;
document.head.appendChild(css);
window.FD = {open, close, terms, judge, bagOf, ideas, lineFor};
})();
