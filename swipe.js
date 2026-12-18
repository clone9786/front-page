// Swipe: your Private sources one post at a time, full screen. Right (or double-tap) = ♥, which also saves
// it in Private's ♥ Saved; left = less of this; up = skip. Every swipe nudges the source, creator and tags
// behind the post, and the deck puts what you like first. What it learned is listed under "Your taste",
// where any of it can be turned up, down, muted or forgotten. Kept in this browser only (fpSwipe).
// Private itself is untouched: this reads the same source list with its own loader. Loaded on demand,
// after private.js, whose helpers (PV_FETCH, pvDetect, pvResolve, pvStamp, pvKey, ...) it uses.
(() => {
const SK = "fpSwipe", STEP = {src: 1.2, by: 1.35, tag: 1.15}, LO = 0.25, HI = 4, BATCH = 50;
let T;
function load() {
  try { const d = JSON.parse(localStorage[SK] || "{}"); T = {w: d.w || {}, mute: d.mute || {}, seen: d.seen || [], n: d.n || 0}; }
  catch (e) { T = {w: {}, mute: {}, seen: [], n: 0}; }
}
function save() { T.seen = T.seen.slice(-5000); try { localStorage[SK] = JSON.stringify(T); } catch (e) {} }
load();

// --- what a post is made of: its source, its creator and its tags ---
const byOf = x => x.by && !String(x.from).toLowerCase().includes(String(x.by).toLowerCase()) ? String(x.by) : "";
const feats = x => ["src:" + x.from, ...(byOf(x) ? ["by:" + byOf(x).toLowerCase()] : []), ...(x.tags || []).slice(0, 15).map(t => "tag:" + t)];
const wt = f => T.w[f] || 1;
const label = f => { const [k, ...r] = f.split(":"), v = r.join(":"); return k === "tag" ? "#" + v : k === "by" ? "by " + v : v; };
const SW_KIND = f => f.split(":")[0];
function score(x) {
  const fs = feats(x);
  if (fs.some(f => T.mute[f])) return -1;
  let lg = 0, tl = 0, tn = 0;
  for (const f of fs) { const l = Math.log(wt(f)); if (SW_KIND(f) === "tag") { tl += l; tn++; } else lg += l; }
  if (tn) lg += 1.5 * tl / Math.sqrt(tn);  // many tags shouldn't swamp the source and creator
  const age = Math.max(0, Date.now() / 1000 - (x.ts || 0)) / 86400;
  return Math.min(6, Math.max(0.15, Math.exp(lg))) / Math.sqrt(1 + age / 3);
}

// --- the deck: its own pool, newest pages first from every source ---
let PAUSE = false, POOL = [], NEXT = {}, LOADING = 0, CUR = null, BACK = null, LAST = [], HIST = [], DONE = 0, OPEN = false, SOUND = false, ERR = 0;
const SEEN = new Set(T.seen);
const isMedia = x => (x.kind === "image" || x.kind === "gif" || x.kind === "video") && x.src;
function add(items) {
  const have = new Set(POOL.map(pvKey)); if (CUR) have.add(pvKey(CUR)); if (BACK) have.add(pvKey(BACK));
  for (const x of items) { const k = pvKey(x); if (!isMedia(x) || have.has(k) || SEEN.has(k) || pvHidden(x)) continue; have.add(k); POOL.push(x); }
  if (OPEN && !CUR) deal(); else if (OPEN) { if (!BACK) BACK = pick(); drawBack(); count(); }
}
async function fetchLine(line, cur) {
  const s = pvDetect(line); if (!s || !PV_FETCH[s.kind]) { NEXT[line] = null; return; }
  try {
    const r = await PV_FETCH[s.kind](s, cur);
    const items = pvStamp((await pvResolve(r.items)).map(x => ({...x, from: pvName(line)})));
    NEXT[line] = items.length ? r.next : null; add(items);
  } catch (e) { NEXT[line] = null; ERR++; }
}
async function more(first) {
  if (LOADING) return;
  const lines = first ? PV.sources : PV.sources.filter(l => NEXT[l] && !T.mute["src:" + pvName(l)])
    .sort((a, b) => wt("src:" + pvName(b)) - wt("src:" + pvName(a))).slice(0, 6);
  if (!lines.length) { if (OPEN && !CUR) drawFront(); return; }
  LOADING++; if (OPEN && !CUR) drawFront();
  await Promise.all(lines.map(l => fetchLine(l, first ? null : NEXT[l])));
  LOADING--; if (OPEN && !CUR) deal(); else if (OPEN) count();
}
// The best-scoring post, with a little chance mixed in so new things still turn up (about 1 in 7),
// and never the same source three times running when something else is waiting.
function pick() {
  const ok = POOL.filter(x => score(x) >= 0);
  if (!ok.length) return null;
  let cand;
  if (Math.random() < 0.15) cand = ok[Math.floor(Math.random() * ok.length)];
  else {
    const rank = ok.map(x => [x, score(x) * (0.85 + Math.random() * 0.3)]).sort((a, b) => b[1] - a[1]);
    const same = LAST.length >= 2 && LAST[0] === LAST[1] ? LAST[0] : null;
    cand = (rank.find(r => r[0].from !== same) || rank[0])[0];
  }
  POOL.splice(POOL.indexOf(cand), 1);
  return cand;
}
function deal() {
  CUR = BACK || pick(); BACK = CUR ? pick() : null;
  if (CUR) { LAST = [CUR.from, ...LAST].slice(0, 2); full(CUR); }
  if (BACK) full(BACK);
  preload(); drawFront(); drawBack(); count();
  if (POOL.length < 15) more(false);
}
// Preview-only pictures: fetch the full file from the post page (Private's helper), then redraw.
function full(x) { if (x.full === "post" && window.pvFull) window.pvFull(x, -2).then(() => { if (x === CUR) drawFront(); else if (x === BACK) drawBack(); }); }
function preload() {
  const top = POOL.slice().sort((a, b) => score(b) - score(a)).slice(0, 3);
  for (const x of top) if (x.kind !== "video") { const i = new Image(); i.referrerPolicy = x.ref ? "origin" : "no-referrer"; i.src = x.src; }
}

// --- drawing ---
const $s = q => document.querySelector(".sw " + q);
function mediaHTML(x, front) {
  const rp = x.ref ? "origin" : "no-referrer", bg = esc(x.thumb || (x.kind === "video" ? "" : x.src));
  const blur = bg ? `<img class="sw-bg" src="${bg}" alt="" referrerpolicy="${rp}" aria-hidden="true" onerror="this.remove()">` : "";
  const m = x.kind === "video"
    ? `<video class="sw-m" src="${esc(x.src)}" poster="${esc(x.thumb)}" ${front ? "autoplay" : ""} ${front && SOUND ? "" : "muted"} loop playsinline preload="${front ? "auto" : "metadata"}"></video>`
    : `<img class="sw-m" src="${esc(x.src)}" alt="${esc(x.title || "")}" referrerpolicy="${rp}" decoding="async" onerror="if(this.dataset.t!=='1'&&'${esc(x.thumb)}'){this.dataset.t='1';this.src='${esc(x.thumb)}'}">`;
  const by = byOf(x) ? `<span>by ${esc(byOf(x))}</span>` : "", tags = (x.tags || []).slice(0, 4).map(t => `<span>#${esc(t)}</span>`).join("");
  return `${blur}${m}<div class="sw-cap"><b>${esc(x.from)}</b>${by}${x.title ? `<p>${esc(x.title)}</p>` : ""}${tags ? `<div class="sw-tags">${tags}</div>` : ""}</div>
    <div class="sw-stamp love">&#9829;</div><div class="sw-stamp less">Less</div><div class="sw-stamp skip">Skip</div>${x.kind === "video" ? `<div class="sw-snd" aria-hidden="true">${SOUND ? "&#128266;" : "&#128263;"}</div>` : ""}`;
}
function drawFront() {
  const el = $s(".sw-front"); if (!el) return;
  el.style.transform = ""; el.className = "sw-card sw-front";
  if (CUR) { el.innerHTML = mediaHTML(CUR, true); const v = el.querySelector("video"); if (v && !matchMedia("(prefers-reduced-motion: reduce)").matches) v.play().catch(() => {}); }
  else el.innerHTML = endHTML();
  $s(".sw-orig").href = CUR ? CUR.link : "#";
  $s(".sw-bot").classList.toggle("off", !CUR);
}
function drawBack() { const el = $s(".sw-back"); if (el) el.innerHTML = BACK ? mediaHTML(BACK, false) : ""; }
function count() { const n = $s(".sw-n"); if (n) n.textContent = CUR && !PAUSE ? `${DONE % BATCH + 1} of ${BATCH}` : ""; }
function endHTML() {
  if (!PV.sources.length) return `<div class="sw-end"><h2>Nothing to swipe yet</h2><p>Swipe reads the sources in your Private list. Add some there first.</p><button class="btn" data-sw="close">Back</button></div>`;
  if (LOADING || PV_SYNC === "checking") return `<div class="sw-end"><div class="sw-spin" aria-hidden="true"></div><p>Getting the deck ready…</p></div>`;
  return `<div class="sw-end"><h2>You've seen it all</h2><p>Nothing new from your sources right now. Come back later, or go round again.</p>
    <button class="btn" data-sw="again">See them again</button> <button class="btn" data-sw="close">Done</button></div>`;
}
function breakHTML() {
  const top = Object.entries(T.w).filter(([f, w]) => w > 1 && !T.mute[f]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f]) => `<span>${esc(label(f))}</span>`).join("");
  return `<div class="sw-end"><h2>${BATCH} down</h2>${top ? `<p>Leaning toward</p><div class="sw-tags big">${top}</div>` : ""}
    <button class="btn" data-sw="go">Keep going</button> <button class="btn" data-sw="taste">Your taste</button> <button class="btn" data-sw="close">Done</button></div>`;
}

// --- a swipe ---
function act(how) {
  if (!CUR || PAUSE) return;
  const x = CUR, fs = feats(x), before = Object.fromEntries(fs.map(f => [f, T.w[f]]));
  let faved = false;
  if (how !== "skip") for (const f of fs) {
    const st = STEP[SW_KIND(f)] || 1.15, w = Math.min(HI, Math.max(LO, wt(f) * (how === "love" ? st : 1 / st)));
    if (Math.abs(w - 1) < 0.01) delete T.w[f]; else T.w[f] = +w.toFixed(3);
  }
  if (how === "love" && !pvIsFav(x)) { pvToggleFav(x); faved = true; }
  const k = pvKey(x); SEEN.add(k); T.seen.push(k); T.n++; DONE++;
  HIST = [{x, before, faved, k}, ...HIST].slice(0, 20);
  save();
  try { navigator.vibrate?.(how === "love" ? 12 : 6); } catch (e) {}
  const el = $s(".sw-front"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = () => { CUR = null; deal(); if (DONE && DONE % BATCH === 0 && CUR) { PAUSE = true; $s(".sw-front").innerHTML = breakHTML(); $s(".sw-bot").classList.add("off"); } };
  if (still || !el) return go();
  const tx = how === "love" ? "translate(140vw,0) rotate(24deg)" : how === "less" ? "translate(-140vw,0) rotate(-24deg)" : "translate(0,-130vh)";
  el.classList.add("fly", how); el.style.transform = tx;
  setTimeout(go, 220);
}
function undo() {
  const h = HIST.shift(); if (!h) return toast("Nothing to undo");
  for (const [f, w] of Object.entries(h.before)) if (w === undefined) delete T.w[f]; else T.w[f] = w;
  if (h.faved && pvIsFav(h.x)) pvToggleFav(h.x);
  SEEN.delete(h.k); T.seen = T.seen.filter(k => k !== h.k); T.n = Math.max(0, T.n - 1); DONE = Math.max(0, DONE - 1); save();
  if (BACK) POOL.unshift(BACK);
  BACK = CUR; PAUSE = false;
  CUR = h.x; full(CUR); drawFront(); drawBack(); count();
}

// --- gestures: drag a card; tap a clip for sound; double-tap to ♥ ---
let D = null, TAP = 0, TAPT = 0;
function down(e) {
  const el = e.target.closest(".sw-front"); if (!el || !CUR || PAUSE || e.target.closest("button, a")) return;
  if (e.pointerType === "mouse") e.preventDefault();  // no native picture drag
  D = {x: e.clientX, y: e.clientY, t: Date.now(), el, id: e.pointerId}; el.setPointerCapture?.(e.pointerId); el.classList.add("drag");
}
function move(e) {
  if (!D || e.pointerId !== D.id) return;
  const dx = e.clientX - D.x, dy = e.clientY - D.y;
  D.dx = dx; D.dy = dy;
  D.el.style.transform = `translate(${dx}px,${Math.min(dy, 0) * 0.9 + Math.max(dy, 0) * 0.2}px) rotate(${dx / 18}deg)`;
  const up = -dy > Math.abs(dx);
  D.el.style.setProperty("--love", up ? 0 : Math.max(0, Math.min(1, dx / 110)));
  D.el.style.setProperty("--less", up ? 0 : Math.max(0, Math.min(1, -dx / 110)));
  D.el.style.setProperty("--skip", up ? Math.max(0, Math.min(1, -dy / 120)) : 0);
}
function up(e) {
  if (!D || e.pointerId !== D.id) return;
  const {dx = 0, dy = 0, el, t} = D; D = null; el.classList.remove("drag");
  ["--love", "--less", "--skip"].forEach(p => el.style.removeProperty(p));
  if (dx > 100) return act("love");
  if (dx < -100) return act("less");
  if (dy < -110 && -dy > Math.abs(dx)) return act("skip");
  el.style.transform = "";
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - t < 300) {
    const now = Date.now();
    if (now - TAP < 320) { clearTimeout(TAPT); TAP = 0; heart(el); return act("love"); }
    TAP = now; TAPT = setTimeout(() => { if (CUR?.kind === "video") sound(); }, 330);
  }
}
function heart(el) { const h = document.createElement("div"); h.className = "sw-pop"; h.innerHTML = "&#9829;"; el.appendChild(h); }
function sound() {
  SOUND = !SOUND; const v = $s(".sw-front video"); if (v) { v.muted = !SOUND; if (SOUND) v.play().catch(() => {}); }
  const s = $s(".sw-front .sw-snd"); if (s) s.innerHTML = SOUND ? "&#128266;" : "&#128263;";
}

// --- your taste: everything it learned, each one adjustable ---
function tasteHTML() {
  const rows = Object.entries(T.w).map(([f, w]) => [f, w]).concat(Object.keys(T.mute).filter(f => !(f in T.w)).map(f => [f, 1]));
  const grp = (name, list) => list.length ? `<h3>${name}</h3><ul>${list.map(([f, w]) => `<li${T.mute[f] ? ' class="muted"' : ""}><span class="nm">${esc(label(f))}<span class="bar" aria-hidden="true"><i style="width:${Math.round(Math.log(w / LO) / Math.log(HI / LO) * 100)}%"></i></span></span>
    <button data-swt="up" data-f="${esc(f)}" aria-label="More of ${esc(label(f))}">+</button><button data-swt="down" data-f="${esc(f)}" aria-label="Less of ${esc(label(f))}">&minus;</button>
    <button data-swt="mute" data-f="${esc(f)}" aria-pressed="${!!T.mute[f]}" title="${T.mute[f] ? "Unmute" : "Mute: never show"}">${T.mute[f] ? "Unmute" : "Mute"}</button><button data-swt="forget" data-f="${esc(f)}" aria-label="Forget ${esc(label(f))}">&#10005;</button></li>`).join("")}</ul>` : "";
  const by = k => rows.filter(([f]) => SW_KIND(f) === k);
  const sort = l => l.sort((a, b) => b[1] - a[1]).slice(0, 40);
  const empty = !rows.length ? `<p class="note">Nothing yet. Swipe a few and what you like (and don't) shows up here.</p>` : "";
  return `<div class="sw-taste" role="dialog" aria-label="Your taste"><div class="sw-th"><h2>Your taste</h2><button class="btn" data-sw="taste-x">Close</button></div>
    <p class="note">${T.n} swiped. Right and ♥ turn things up, left turns them down; muted things never show. Only in this browser.</p>${empty}
    ${grp("Sources", sort(by("src")))}${grp("Creators", sort(by("by")))}${grp("Tags", sort(by("tag")))}
    <div class="sw-reset"><button class="btn" data-sw="again">Show posts I've swiped again</button> <button class="btn" data-sw="forget-all">Forget all of it</button></div></div>`;
}
function taste(on) {
  $s(".sw-taste")?.remove();
  if (on) { $s(".sw-stage").insertAdjacentHTML("beforeend", tasteHTML()); $s(".sw-taste button")?.focus(); }
}
function tasteAct(b) {
  const f = b.dataset.f, k = b.dataset.swt;
  if (k === "up" || k === "down") { const st = STEP[SW_KIND(f)] || 1.15; T.w[f] = +Math.min(HI, Math.max(LO, wt(f) * (k === "up" ? st : 1 / st))).toFixed(3); }
  if (k === "mute") { if (T.mute[f]) delete T.mute[f]; else T.mute[f] = 1; }
  if (k === "forget") { delete T.w[f]; delete T.mute[f]; }
  save(); taste(true); const sel = $s(`.sw-taste [data-f="${CSS.escape(f)}"][data-swt="${k}"]`); sel?.focus();
  if (k === "mute" && CUR && feats(CUR).includes(f) && T.mute[f]) { POOL.unshift(CUR); CUR = null; deal(); }
}

// --- open and close ---
let RET = null;
function open() {
  if (OPEN) return;
  OPEN = true; RET = document.activeElement; DONE = 0; PAUSE = false;
  document.body.insertAdjacentHTML("beforeend", `<div class="sw" role="dialog" aria-modal="true" aria-label="Swipe">
    <div class="sw-top"><button class="sw-x" data-sw="close" aria-label="Close Swipe">&#10005;</button><span class="sw-n" aria-live="polite"></span><button class="btn" data-sw="taste">Your taste</button></div>
    <div class="sw-stage"><div class="sw-card sw-back" aria-hidden="true"></div><div class="sw-card sw-front"></div></div>
    <div class="sw-bot"><button data-sw="undo" aria-label="Undo last swipe" title="Undo">&#8634;</button><button class="less" data-sw="less" aria-label="Less of this" title="Less of this (←)">&#10005;</button>
      <button data-sw="skip" aria-label="Skip" title="Skip (↑)">&#8593;</button><button class="love" data-sw="love" aria-label="Love it, and save it" title="♥ (→)">&#9829;</button>
      <a class="sw-orig" href="#" target="_blank" rel="noopener noreferrer" aria-label="Open the original" title="Original">&#8599;</a></div></div>`);
  document.documentElement.classList.add("sw-on");
  const st = $s(".sw-stage");
  st.addEventListener("pointerdown", down); st.addEventListener("pointermove", move); st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  st.addEventListener("dragstart", e => e.preventDefault());
  if (!PV_SYNC && PV.relay) { PV_SYNC = "checking"; pvPull().then(() => { if (!POOL.length && !CUR) more(true); }); }
  // Start from whatever Private already loaded this visit, then read every source's newest page.
  if (CUR) { drawFront(); drawBack(); count(); }
  else {
    if (typeof PV_POOL !== "undefined" && PV_POOL.length) { add(PV_POOL); for (const l in PV_NEXT) if (PV_NEXT[l]) NEXT[l] = NEXT[l] ?? PV_NEXT[l]; }
    if (!CUR) drawFront();
    if (!Object.keys(NEXT).length || POOL.length < 15) more(!Object.keys(NEXT).length);
  }
  $s(".sw-x").focus();
}
function close() {
  if (!OPEN) return;
  OPEN = false; $s(".sw-front video")?.pause();
  document.querySelector(".sw")?.remove(); document.documentElement.classList.remove("sw-on");
  RET?.focus?.();
}
document.addEventListener("click", e => {
  if (!OPEN) return;
  const b = e.target.closest("[data-sw], [data-swt]"); if (!b) return;
  if (b.dataset.swt) return tasteAct(b);
  const k = b.dataset.sw;
  if (k === "close") close();
  else if (k === "love" || k === "less" || k === "skip") act(k);
  else if (k === "undo") undo();
  else if (k === "taste") taste(true);
  else if (k === "taste-x") taste(false);
  else if (k === "go") { PAUSE = false; drawFront(); }
  else if (k === "again") { PAUSE = false; SEEN.clear(); T.seen = []; save(); taste(false); POOL = []; NEXT = {}; CUR = BACK = null; more(true); toast("Your swiped posts can come round again"); }
  else if (k === "forget-all") {
    const old = {w: T.w, mute: T.mute}; T.w = {}; T.mute = {}; save(); taste(true);
    toast("Forgot your taste", () => { T.w = old.w; T.mute = old.mute; save(); taste(true); });
  }
});
document.addEventListener("keydown", e => {
  if (!OPEN || e.target.closest?.("input, textarea")) return;
  const k = e.key, inTaste = !!$s(".sw-taste");
  const map = {ArrowRight: "love", ArrowLeft: "less", ArrowUp: "skip"};
  if (k === "Escape") inTaste ? taste(false) : close();
  else if (!inTaste && map[k]) act(map[k]);
  else if (!inTaste && (k === "z" || k === "Backspace")) undo();
  else if (!inTaste && k === " " && CUR?.kind === "video") sound();
  else if (k === "Tab") return;  // focus moves inside the dialog as usual
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

const css = document.createElement("style");
css.textContent = `
html.sw-on { overflow:hidden; } html.sw-on #toast { z-index:95; bottom:calc(96px + env(safe-area-inset-bottom)); }
.sw-taste { touch-action:pan-y; }
.sw { position:fixed; inset:0; z-index:90; display:flex; flex-direction:column; color-scheme:dark;
  --bg:#0c070e; --panel:#160d19; --sunk:#211427; --line:#2f1d35; --text:#f5e9f0; --dim:#c9b1c0; --faint:#9a8392; --accent:#f472b6; --down:#c4b5fd; --link:#f9a8d4;
  background:radial-gradient(60% 45% at 85% -5%, #f472b62e, transparent 70%), radial-gradient(55% 45% at -5% 105%, #7e22ce2b, transparent 70%), var(--bg); color:var(--text);
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
.sw .btn { background:var(--sunk); color:var(--text); border-color:var(--line); }
.sw-top { display:flex; align-items:center; gap:10px; padding:10px 14px; }
.sw-top .sw-n { flex:1; text-align:center; font:13px var(--sans); color:var(--faint); letter-spacing:.12em; }
.sw-x { width:40px; height:40px; border-radius:999px; border:1px solid var(--line); background:var(--panel); color:var(--text); font-size:16px; cursor:pointer; }
.sw-stage { position:relative; flex:1; min-height:0; margin:0 10px; touch-action:none; }
.sw-card { position:absolute; inset:0; border-radius:16px; overflow:hidden; background:#000; user-select:none; -webkit-user-select:none; }
.sw-back { transform:scale(.95); opacity:.55; }
.sw-front { transition:transform .22s ease-out; box-shadow:0 10px 40px #000a, 0 0 0 1px var(--line); cursor:grab; }
.sw-front.drag { transition:none; cursor:grabbing; }
.sw-front.fly { transition:transform .22s ease-in, opacity .22s; opacity:.6; }
.sw-bg { pointer-events:none; -webkit-user-drag:none; position:absolute; inset:-30px; width:calc(100% + 60px); height:calc(100% + 60px); object-fit:cover; filter:blur(28px) brightness(.45); }
.sw-m { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; pointer-events:none; -webkit-user-drag:none; }
.sw-cap { position:absolute; left:0; right:0; bottom:0; padding:40px 16px 14px; background:linear-gradient(transparent, #000c); font:13px var(--sans); color:#f5e9f0; pointer-events:none; }
.sw-cap b { font-weight:600; margin-right:8px; } .sw-cap span { color:#c9b1c0; }
.sw-cap p { margin:4px 0 0; font:italic 17px/1.3 var(--serif); display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
.sw-tags { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; } .sw-tags span { font-size:12px; padding:2px 8px; border-radius:999px; background:#ffffff1f; color:#f5e9f0; }
.sw-tags.big { justify-content:center; margin:6px 0 18px; } .sw-tags.big span { font-size:14px; padding:4px 12px; background:var(--sunk); }
.sw-stamp { position:absolute; top:28px; padding:6px 14px; border:3px solid; border-radius:12px; font:700 26px var(--sans); letter-spacing:.06em; text-transform:uppercase; opacity:0; pointer-events:none; }
.sw-stamp.love { left:22px; color:var(--accent); transform:rotate(-12deg); opacity:var(--love,0); }
.sw-stamp.less { right:22px; color:var(--down); transform:rotate(12deg); opacity:var(--less,0); }
.sw-stamp.skip { left:50%; top:auto; bottom:40%; transform:translateX(-50%); color:var(--text); opacity:var(--skip,0); }
.sw-front.fly.love .sw-stamp.love, .sw-front.fly.less .sw-stamp.less, .sw-front.fly.skip .sw-stamp.skip { opacity:1; }
.sw-snd { position:absolute; top:12px; right:12px; width:34px; height:34px; border-radius:999px; background:#0009; display:grid; place-items:center; font-size:15px; pointer-events:none; }
.sw-pop { position:absolute; left:50%; top:45%; font-size:110px; color:var(--accent); transform:translate(-50%,-50%) scale(.4); opacity:0; animation:swpop .5s ease-out; text-shadow:0 0 30px #f472b6aa; pointer-events:none; }
@keyframes swpop { 30% { opacity:1; transform:translate(-50%,-50%) scale(1.1); } 100% { opacity:0; transform:translate(-50%,-50%) scale(1); } }
.sw-bot { display:flex; justify-content:center; align-items:center; gap:18px; padding:14px 10px 16px; }
.sw-bot.off { visibility:hidden; }
.sw-bot button, .sw-bot a { width:48px; height:48px; border-radius:999px; border:1px solid var(--line); background:var(--panel); color:var(--dim); font-size:19px; display:grid; place-items:center; cursor:pointer; text-decoration:none; }
.sw-bot .less, .sw-bot .love { width:62px; height:62px; font-size:26px; }
.sw-bot .less { color:var(--down); border-color:#c4b5fd55; } .sw-bot .love { color:var(--accent); border-color:#f472b688; box-shadow:0 0 22px #f472b633; }
.sw button:focus-visible, .sw a:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
.sw-end { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:26px; background:var(--panel); }
.sw-end h2 { font:italic 27px/1.2 var(--serif); margin:0 0 10px; } .sw-end p { color:var(--dim); margin:0 0 18px; max-width:32ch; }
.sw-end .btn { margin:4px; min-height:40px; }
.sw-spin { width:34px; height:34px; border-radius:999px; border:3px solid var(--line); border-top-color:var(--accent); animation:swspin 1s linear infinite; margin-bottom:14px; }
@keyframes swspin { to { transform:rotate(360deg); } }
.sw-taste { position:absolute; inset:0; z-index:3; overflow:auto; background:var(--panel); border-radius:16px; padding:18px; }
.sw-th { display:flex; align-items:center; justify-content:space-between; } .sw-th h2 { font:italic 27px var(--serif); margin:0; }
.sw-taste h3 { font:600 12px var(--sans); text-transform:uppercase; letter-spacing:.12em; color:var(--accent); margin:22px 0 6px; }
.sw-taste .note { color:var(--dim); font-size:14px; }
.sw-taste ul { list-style:none; margin:0; padding:0; }
.sw-taste li { display:flex; align-items:center; gap:4px; padding:6px 0; border-bottom:1px solid var(--line); font-size:14px; }
.sw-taste li.muted .nm { text-decoration:line-through; color:var(--faint); }
.sw-taste .nm { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sw-taste .bar { position:relative; display:block; max-width:140px; height:5px; margin-top:6px; border-radius:999px; background:var(--line); overflow:hidden; }
.sw-taste .bar i { position:absolute; left:0; top:0; bottom:0; background:var(--accent); }
.sw-taste li button { min-width:40px; height:40px; flex:none; border-radius:999px; border:1px solid var(--line); background:var(--sunk); color:var(--text); font-size:14px; cursor:pointer; padding:0 10px; }
.sw-reset { margin-top:22px; display:flex; flex-wrap:wrap; gap:8px; }
@media (min-width:900px) { .sw-stage { width:min(560px, 92vw); margin:0 auto; } .sw-taste { width:min(560px, 92vw); } }
@media (prefers-reduced-motion: reduce) { .sw-front, .sw-front.fly { transition:none; } .sw-pop, .sw-spin { animation:none; } }
`;
document.head.appendChild(css);
window.SW = {open, close, score, feats, _T: () => T};
})();
