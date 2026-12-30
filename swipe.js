// Swipe: your Private sources one post at a time, full screen. Right (or double-tap) = ♥, which also saves
// it in Private's ♥ Saved; left = less of this; up = skip. Every swipe nudges the source, creator and tags
// behind the post, and the deck puts what you like first. What it learned is listed under "Your taste",
// where any of it can be turned up, down, muted or forgotten. Kept in this browser only (fpSwipe).
// Private itself is untouched: this reads the same source list with its own loader. Loaded on demand,
// after private.js, whose helpers (PV_FETCH, pvDetect, pvResolve, pvStamp, pvKey, ...) it uses.
// The same deck also runs Curveball (mode "curve", curve.js): its own taste, its own posts, and picks that
// lean away from what Swipe learned. This or that (versus.js) borrows readLine, kindOf and feats.
(() => {
const KEYS = {swipe: "fpSwipe", curve: "fpCurve", versus: "fpVersus"}, STEP = {src: 1.2, by: 1.35, tag: 1.15}, LO = 0.25, HI = 4, BATCH = 50;
let T, MODE = "swipe";
const KEPT = {};  // the other mode's deck, set aside while this one is open
function load() {
  try { const d = JSON.parse(localStorage[KEYS[MODE]] || "{}"); T = {w: d.w || {}, mute: d.mute || {}, seen: d.seen || [], n: d.n || 0, mixes: d.mixes || [], mix: d.mix || "", show: d.show || "", reach: d.reach ?? 0.5, every: d.every || 5}; }
  catch (e) { T = {w: {}, mute: {}, seen: [], n: 0, mixes: [], mix: "", show: "", reach: 0.5, every: 5}; }
  if (!T.mixes.some(m => m.name === T.mix)) T.mix = "";
}
function save() { T.seen = T.seen.slice(-5000); try { localStorage[KEYS[MODE]] = JSON.stringify(T); } catch (e) {} }
load();

// --- what a post is made of: its source, its creator and its tags ---
const byOf = x => x.by && !String(x.from).toLowerCase().includes(String(x.by).toLowerCase()) ? String(x.by) : "";
const feats = x => ["src:" + x.from, ...(byOf(x) ? ["by:" + byOf(x).toLowerCase()] : []), ...(x.tags || []).slice(0, 15).map(t => "tag:" + t)];
const wt = f => T.w[f] || 1;
const label = f => { const [k, ...r] = f.split(":"), v = r.join(":"); return k === "tag" ? "#" + v : k === "by" ? "by " + v : v; };
const SW_KIND = f => f.split(":")[0];
// A mix: a named set of sources, creators and tags. While one is on, the deck deals only posts with one of them.
const mixSet = () => { const m = T.mixes.find(m => m.name === T.mix); return m ? new Set(m.f) : null; };
// Pictures, GIFs or clips. A GIF is a .gif file or a short silent loop, where the site says it has no sound.
const kindOf = x => x.kind === "image" ? "pic" : x.kind === "gif" || x.snd === false || (x.tags || []).some(t => /^(no (sound|audio)|silent)$/.test(t)) ? "gif" : "clip";
const inMix = (x, ms = mixSet()) => (!T.show || kindOf(x) === T.show) && (!ms || feats(x).some(f => ms.has(f))) && (!FOCUS || feats(x).includes(FOCUS));
// "More like this": tap a source, creator or tag on a card and the deck deals only posts that share it.
let FOCUS = "";
function setFocus(f) {
  FOCUS = FOCUS === f ? "" : f;
  if (BACK) (SAVED ? SQ : POOL).unshift(BACK);
  BACK = pick(); if (BACK) full(BACK); drawBack(); drawFocus(); drawFront();
  if (FOCUS && POOL.filter(x => inMix(x)).length < 10) more(false);
}
function drawFocus() {
  const el = $s(".sw-focus"); if (!el) return;
  el.hidden = !FOCUS; el.innerHTML = FOCUS ? `More like <b>${esc(label(FOCUS))}</b> <button data-swf="${esc(FOCUS)}" aria-label="Back to everything">&#10005;</button>` : "";
}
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
let SAVED = false, SQ = [], RECENT = [], PAUSE = false, POOL = [], NEXT = {}, CUR = null, BACK = null, LAST = [], HIST = [], DONE = 0, OPEN = false, SOUND = false, ERR = 0;
let SEEN = new Set(T.seen), OTHER = new Set();
const LOADS = {swipe: 0, curve: 0};
let DRY = 0;  // page loads in a row that turned up nothing to show; stops at 4 until you ask for more
// What the other decks have already shown, so each one stays fresh.
function elsewhere(mode) {
  const out = new Set();
  for (const m in KEYS) if (m !== mode) try { for (const k of JSON.parse(localStorage[KEYS[m]] || "{}").seen || []) out.add(k); } catch (e) {}
  return out;
}
function setMode(m) {
  if (m !== MODE) {
    KEPT[MODE] = {T, SEEN, SAVED, SQ, RECENT, POOL, NEXT, CUR, BACK, LAST, HIST, FOCUS}; MODE = m;
    const k = KEPT[m];
    if (k) ({T, SEEN, SAVED, SQ, RECENT, POOL, NEXT, CUR, BACK, LAST, HIST, FOCUS} = k);
    else { load(); SEEN = new Set(T.seen); SAVED = false; SQ = []; RECENT = []; POOL = []; NEXT = {}; CUR = BACK = null; LAST = []; HIST = []; FOCUS = ""; }
  }
  OTHER = elsewhere(m);
}
const isMedia = x => (x.kind === "image" || x.kind === "gif" || x.kind === "video") && x.src;
function add(items) {
  const have = new Set(POOL.map(pvKey)); if (CUR) have.add(pvKey(CUR)); if (BACK) have.add(pvKey(BACK));
  for (const x of items) { const k = pvKey(x); if (!isMedia(x) || have.has(k) || SEEN.has(k) || pvHidden(x) || !pvOK(x)) continue; have.add(k); POOL.push(x); }
  if (OPEN && !CUR) deal(); else if (OPEN) { if (!BACK) BACK = pick(); drawBack(); count(); }
}
// One page of one source, ready to deal: {items, next}.
async function readLine(line, cur, spec) {
  const s = spec || pvDetect(line); if (!s || !PV_FETCH[s.kind]) return {items: [], next: null};
  const r = await PV_FETCH[s.kind](s, cur), from = pvName(line);
  const items = pvStamp((await pvResolve(r.items)).map(x => ({...x, from}))).filter(pvOK);
  return {items, next: items.length ? r.next : null};
}
async function fetchLine(line, cur) {
  try { const r = await readLine(line, cur); (MODE === "swipe" ? NEXT : KEPT.swipe.NEXT)[line] = r.next; into("swipe", r.items); }
  catch (e) { (MODE === "swipe" ? NEXT : KEPT.swipe.NEXT)[line] = null; ERR++; }
}
// Pages that land after you've switched decks still go to the deck that asked for them.
function into(m, items) { if (m === MODE) add(items); else KEPT[m].POOL.push(...items); }
async function more(first) {
  const m = MODE; if (LOADS[m]) return;
  let jobs;
  if (m === "curve") jobs = [CV.more(items => into("curve", items), POOL).catch(() => {})];
  else {
    const ms = mixSet(), pri = l => (ms?.has("src:" + pvName(l)) ? 10 : 0) + wt("src:" + pvName(l));
    const lines = first ? PV.sources : PV.sources.filter(l => NEXT[l] && !T.mute["src:" + pvName(l)])
      .sort((a, b) => pri(b) - pri(a)).slice(0, 6);
    if (!lines.length) { if (OPEN && !CUR) drawFront(); return; }
    jobs = lines.map(l => fetchLine(l, first ? null : NEXT[l]));
  }
  LOADS[m]++; if (OPEN && !CUR) drawFront();
  await Promise.all(jobs);
  LOADS[m]--; if (m !== MODE || !OPEN) return;
  if (!CUR) deal(); else { if (!BACK) { BACK = pick(); drawBack(); } count(); }
}
// The best-scoring post, with a little chance mixed in so new things still turn up (about 1 in 7),
// and never the same source three times running when something else is waiting.
function pick() {
  if (SAVED) { const i = SQ.findIndex(x => inMix(x, null)); return i < 0 ? null : SQ.splice(i, 1)[0]; }
  const ms = mixSet(), ok = POOL.filter(x => score(x) >= 0 && inMix(x, ms) && !SEEN.has(pvKey(x)) && !OTHER.has(pvKey(x)));
  if (!ok.length) return null;
  let cand;
  if (MODE === "curve") cand = CV.due(ok, x => score(x), T.every) || CV.pick(ok, x => score(x), T.reach, LAST[0]);
  else if (Math.random() < 0.15) cand = ok[Math.floor(Math.random() * ok.length)];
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
  if (BACK) DRY = 0;
  if (MODE === "curve") CV.stock(items => into("curve", items), POOL);
  if (!SAVED && (POOL.length < 15 || !BACK) && DRY < 4) { DRY++; more(false); }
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
  const chip = (f, txt, c = "") => `<button class="${c}${FOCUS === f ? " on" : ""}" data-swf="${esc(f)}" aria-pressed="${FOCUS === f}" title="More like this">${txt}</button>`;
  const by = byOf(x) ? chip("by:" + byOf(x).toLowerCase(), "by " + esc(byOf(x)), "by") : "", tags = (x.tags || []).slice(0, 4).map(t => chip("tag:" + t, "#" + esc(t))).join("");
  const ask = MODE === "curve" ? CV.mustOf(x) : "", why = MODE === "curve" && !ask ? CV.why(x) : [];
  return `${blur}${m}<div class="sw-cap">${ask ? `<div class="sw-why">You asked for: ${esc(ask)}</div>` : ""}${why.length ? `<div class="sw-why">Not your usual: ${why.map(t => "#" + esc(t)).join(" ")}</div>` : ""}${chip("src:" + x.from, `<b>${esc(x.from)}</b>`, "src")}${by}${x.title ? `<p>${esc(x.title)}</p>` : ""}${tags ? `<div class="sw-tags">${tags}</div>` : ""}</div>
    <div class="sw-stamp love">&#9829;</div><div class="sw-stamp less">Less</div><div class="sw-stamp skip">Skip</div>${x.kind === "video" ? `<div class="sw-snd" aria-hidden="true">${SOUND ? "&#128266;" : "&#128263;"}</div>` : ""}`;
}
function drawFront() {
  const el = $s(".sw-front"); if (!el) return;
  el.style.transform = ""; el.className = "sw-card sw-front" + (LEAN ? " in" : "");
  if (CUR) {
    el.innerHTML = mediaHTML(CUR, true); const v = el.querySelector("video");
    if (v) { v.loop = !LEAN; v.addEventListener("ended", () => LEAN && CUR && act("pass")); if (!matchMedia("(prefers-reduced-motion: reduce)").matches || LEAN) v.play().catch(() => {}); }
  } else el.innerHTML = endHTML();
  ambient(CUR); leanArm();
  $s(".sw-orig").href = CUR ? CUR.link : "#";
  $s(".sw-bot").classList.toggle("off", !CUR);
}
function drawBack() { const el = $s(".sw-back"); if (el) el.innerHTML = BACK ? mediaHTML(BACK, false) : ""; }
function count() { const n = $s(".sw-n"); if (n) n.textContent = CUR && !PAUSE ? `${DONE % BATCH + 1} of ${BATCH}` : ""; }
function endHTML() {
  if (!PV.sources.length) return `<div class="sw-end"><h2>Nothing to swipe yet</h2><p>Swipe reads the sources in your Private list. Add some there first.</p><button class="btn" data-sw="close">Back</button></div>`;
  if (MODE === "curve" && !CV.sites().length) return `<div class="sw-end"><h2>Nothing to search yet</h2><p>Curveball looks for new things on the tag-searchable sites already in your list. Add one of those to your sources first.</p><button class="btn" data-sw="close">Back</button></div>`;
  if (T.show && !LOADS[MODE]) return `<div class="sw-end"><h2>No more ${{pic: "pictures", gif: "GIFs", clip: "clips"}[T.show]} right now</h2><p>Show everything, or look for more.</p><button class="btn" data-sw="show-all">Show everything</button> <button class="btn" data-sw="look">Look for more</button></div>`;
  if (SAVED && !FOCUS) return `<div class="sw-end"><h2>That's all your saved posts</h2><p>${PV.fav.some(isMedia) ? "Go round them again, or back to everything." : "Save posts with ♥ and they'll play here."}</p>
    ${PV.fav.some(isMedia) ? `<button class="btn" data-sw="saved-again">Again</button> ` : ""}<button class="btn" data-sw="everything">Everything</button></div>`;
  if (FOCUS && !LOADS[MODE]) return `<div class="sw-end"><h2>No more like ${esc(label(FOCUS))} right now</h2><p>More may turn up as other pages load.</p><button class="btn" data-swf="${esc(FOCUS)}">Back to everything</button></div>`;
  if (MODE === "curve" && !LOADS[MODE]) return `<div class="sw-end"><h2>Nothing new came back</h2><p>The sites may be busy. Try again in a minute.</p><button class="btn" data-sw="look">Look again</button> <button class="btn" data-sw="close">Done</button></div>`;
  if (LOADS[MODE] || PV_SYNC === "checking") return `<div class="sw-end"><div class="sw-spin" aria-hidden="true"></div><p>Getting the deck ready…</p></div>`;
  return `<div class="sw-end"><h2>You've seen it all</h2><p>Nothing new from your sources right now. Come back later, or go round again.</p>
    <button class="btn" data-sw="again">See them again</button> <button class="btn" data-sw="close">Done</button></div>`;
}
function breakHTML() {
  const top = Object.entries(T.w).filter(([f, w]) => w > 1 && !T.mute[f]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f]) => `<span>${esc(label(f))}</span>`).join("");
  return `<div class="sw-end"><h2>${BATCH} down</h2>${top ? `<p>Leaning toward</p><div class="sw-tags big">${top}</div>` : ""}
    <button class="btn" data-sw="go">Keep going</button> <button class="btn" data-sw="taste">Your taste</button> <button class="btn" data-sw="close">Done</button></div>`;
}

// The room takes on the post's colors: a huge, soft copy of it behind everything, cross-faded.
let AMB = 0;
function ambient(x) {
  const a = document.querySelectorAll(".sw-amb"); if (a.length < 2) return;
  const src = x ? x.thumb || (x.kind === "video" ? "" : x.src) : "";
  const on = a[AMB], off = a[AMB = 1 - AMB];
  if (!src) { on.classList.remove("on"); return; }
  off.referrerPolicy = x.ref ? "origin" : "no-referrer";
  off.onload = () => { off.classList.add("on"); on.classList.remove("on"); };
  off.onerror = () => on.classList.remove("on");
  off.src = src;
}
// Lean back: hands-free. Pictures hold for a few seconds, clips play through once (up to 45 s), then the
// next one fades in. Passing counts as seen, never as liked or disliked. One tap anywhere stops it.
let LEAN = false, LT = 0;
const HOLD = 6000;
function leanArm() {
  clearTimeout(LT);
  const p = $s(".sw-prog"); if (p) p.className = "sw-prog";
  if (!LEAN || !CUR || PAUSE || $s(".sw-taste")) return;
  const ms = CUR.kind === "video" ? 45000 : HOLD;
  if (p && CUR.kind !== "video") { p.style.animationDuration = ms + "ms"; void p.offsetWidth; p.className = "sw-prog run"; }
  LT = setTimeout(() => LEAN && CUR && act("pass"), ms);
}
function lean(on) {
  LEAN = on; const s = document.querySelector(".sw"); s?.classList.toggle("sw-lean", on);
  const b = $s("[data-sw=lean]"); if (b) { b.setAttribute("aria-pressed", on); b.innerHTML = on ? "&#10074;&#10074;" : "&#9654;"; b.title = on ? "Stop lean-back" : "Lean back: hands-free"; }
  const v = $s(".sw-front video"); if (v) v.loop = !on;
  if (on && PAUSE) { PAUSE = false; drawFront(); } else leanArm();
  toast(on ? "Lean back: hands-free. Tap to stop." : "Lean-back stopped");
}

// --- a swipe ---
function act(how) {
  if (!CUR || PAUSE) return;
  clearTimeout(LT);
  const x = CUR, fs = feats(x), before = Object.fromEntries(fs.map(f => [f, T.w[f]]));
  let faved = false;
  if (how !== "skip" && how !== "pass") for (const f of fs) {
    const st = STEP[SW_KIND(f)] || 1.15, w = Math.min(HI, Math.max(LO, wt(f) * (how === "love" ? st : 1 / st)));
    if (Math.abs(w - 1) < 0.01) delete T.w[f]; else T.w[f] = +w.toFixed(3);
  }
  // Curveball (cards you asked for don't count) feels its way out: a ♥ takes the next picks further from your usual, a "less" brings them closer.
  const reach = T.reach; if (MODE === "curve" && !CV.mustOf(x)) T.reach = +Math.min(0.95, Math.max(0.15, T.reach + (how === "love" ? 0.04 : how === "less" ? -0.03 : 0))).toFixed(2);
  if (how === "love" && !pvIsFav(x)) { pvToggleFav(x); faved = true; }
  const k = pvKey(x); if (!SAVED) { SEEN.add(k); T.seen.push(k); } T.n++; DONE++;
  RECENT = [{x, how}, ...RECENT.filter(r => pvKey(r.x) !== k)].slice(0, 30);
  HIST = [{x, before, faved, k, reach}, ...HIST].slice(0, 20);
  save(); if (faved) mixOpts();
  const el = $s(".sw-front"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const go = () => { CUR = null; deal(); if (DONE && DONE % BATCH === 0 && CUR) { PAUSE = true; $s(".sw-front").innerHTML = breakHTML(); $s(".sw-bot").classList.add("off"); } };
  if (still || !el) return go();
  if (how === "pass") { el.classList.add("fade"); return setTimeout(go, 450); }
  const tx = how === "love" ? "translate(140vw,0) rotate(24deg)" : how === "less" ? "translate(-140vw,0) rotate(-24deg)" : "translate(0,-130vh)";
  el.classList.add("fly", how); el.style.transform = tx;
  setTimeout(go, 220);
}
// Bring a post you passed back to the top of the deck (it can be swiped again).
function bringBack(i) {
  const r = RECENT[i]; if (!r) return;
  RECENT.splice(i, 1); const k = pvKey(r.x); SEEN.delete(k); T.seen = T.seen.filter(s => s !== k); save();
  if (BACK) (SAVED ? SQ : POOL).unshift(BACK);
  BACK = CUR; CUR = r.x; PAUSE = false; full(CUR); taste(false); drawFront(); drawBack(); count();
}
function undo() {
  const h = HIST.shift(); if (!h) return toast("Nothing to undo");
  for (const [f, w] of Object.entries(h.before)) if (w === undefined) delete T.w[f]; else T.w[f] = w;
  T.reach = h.reach;
  if (h.faved && pvIsFav(h.x)) { pvToggleFav(h.x); mixOpts(); }
  SEEN.delete(h.k); T.seen = T.seen.filter(k => k !== h.k); T.n = Math.max(0, T.n - 1); DONE = Math.max(0, DONE - 1); save();
  if (BACK) (SAVED ? SQ : POOL).unshift(BACK);
  RECENT = RECENT.filter(r => r.x !== h.x);
  BACK = CUR; PAUSE = false;
  CUR = h.x; full(CUR); drawFront(); drawBack(); count();
}

// --- gestures: drag a card; tap a clip for sound; double-tap to ♥ ---
let D = null, TAP = 0, TAPT = 0;
function down(e) {
  const el = e.target.closest(".sw-front"); if (!el || !CUR || PAUSE || e.target.closest("button, a")) return;
  if (e.pointerType === "mouse") e.preventDefault();  // no native picture drag
  D = {x: e.clientX, y: e.clientY, t: Date.now(), el, id: e.pointerId}; el.setPointerCapture?.(e.pointerId); el.classList.add("drag");
  // Hold still for a moment to look closer: the post fills the screen, without caption or buttons.
  D.hold = setTimeout(() => { if (D && Math.abs(D.dx || 0) < 8 && Math.abs(D.dy || 0) < 8) { D.peek = true; document.querySelector(".sw")?.classList.add("sw-peek"); clearTimeout(LT); } }, 380);
}
function move(e) {
  if (!D || e.pointerId !== D.id) return;
  const dx = e.clientX - D.x, dy = e.clientY - D.y;
  if (D.peek) return;
  D.dx = dx; D.dy = dy; if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(D.hold);
  D.el.style.transform = `translate(${dx}px,${Math.min(dy, 0) * 0.9 + Math.max(dy, 0) * 0.2}px) rotate(${dx / 18}deg)`;
  const up = -dy > Math.abs(dx);
  D.el.style.setProperty("--love", up ? 0 : Math.max(0, Math.min(1, dx / 110)));
  D.el.style.setProperty("--less", up ? 0 : Math.max(0, Math.min(1, -dx / 110)));
  D.el.style.setProperty("--skip", up ? Math.max(0, Math.min(1, -dy / 120)) : 0);
}
function up(e) {
  if (!D || e.pointerId !== D.id) return;
  const {dx = 0, dy = 0, el, t, peek} = D; clearTimeout(D.hold); D = null; el.classList.remove("drag");
  if (peek) { document.querySelector(".sw")?.classList.remove("sw-peek"); el.style.transform = ""; leanArm(); return; }
  ["--love", "--less", "--skip"].forEach(p => el.style.removeProperty(p));
  if (dx > 100) return act("love");
  if (dx < -100) return act("less");
  if (dy < -110 && -dy > Math.abs(dx)) return act("skip");
  el.style.transform = "";
  if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - t < 300) {
    const now = Date.now();
    if (now - TAP < 320) { clearTimeout(TAPT); TAP = 0; heart(el); return act("love"); }
    TAP = now; TAPT = setTimeout(() => { if (LEAN) lean(false); else if (CUR?.kind === "video") sound(); }, 330);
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
    <p class="note">${T.n} swiped. Right and ♥ turn things up, left turns them down; muted things never show. Only in this browser.</p>
    ${MODE === "curve" ? `<h3>How far out</h3><p class="note">${T.reach < 0.35 ? "Close to home" : T.reach < 0.6 ? "A step or two away from your usual" : T.reach < 0.8 ? "Well outside your usual" : "As far out as it goes"}. A ♥ takes it further, a left swipe brings it closer. Swipe's taste is only read here, never changed.</p><div class="sw-far" aria-hidden="true"><i style="width:${Math.round(T.reach * 100)}%"></i></div>` : ""}
    ${MODE === "curve" ? mustHTML() : ""}
    ${RECENT.length ? `<h3>Recently passed</h3><div class="sw-recent">${RECENT.map((r, i) => `<button data-swr="${i}" aria-label="Bring back: ${esc(r.x.title || r.x.from)}"><img src="${esc(r.x.thumb || (r.x.kind === "video" ? "" : r.x.src))}" alt="" loading="lazy" referrerpolicy="${r.x.ref ? "origin" : "no-referrer"}" onerror="this.remove()"><i>${r.how === "love" ? "&#9829;" : r.how === "less" ? "&#10005;" : ""}</i></button>`).join("")}</div><p class="note">Tap one to bring it back.</p>` : ""}
    ${MODE === "curve" ? empty : `<h3>Mixes</h3>${T.mixes.length ? `<ul>${T.mixes.map(m => `<li><span class="nm">${esc(m.name)}<small> · ${m.f.length} picked</small></span>
      <button data-sw="mix-play" data-m="${esc(m.name)}" aria-pressed="${T.mix === m.name}">${T.mix === m.name ? "On" : "Play"}</button><button data-sw="mix-del" data-m="${esc(m.name)}" aria-label="Delete ${esc(m.name)}">&#10005;</button></li>`).join("")}</ul>` : ""}
    <button class="btn sw-newmix" data-sw="mix-new">+ New mix</button>${empty}`}
    ${grp("Sources", sort(by("src")))}${grp("Creators", sort(by("by")))}${grp("Tags", sort(by("tag")))}
    <div class="sw-reset"><button class="btn" data-sw="again">Show posts I've swiped again</button> <button class="btn" data-sw="forget-all">Forget all of it</button></div></div>`;
}
// Curveball's "always include" list (curve.js keeps it and finds the posts).
function mustHTML() {
  const offers = CV.offers(), n = CV.must().length;
  return `<h3>Always include</h3><p class="note">Whatever you swipe, these keep turning up, taking turns.</p>
    ${n ? `<ul>${CV.must().map(e => `<li><span class="nm">${esc(e)}${CV.state(e) ? `<small> · ${CV.state(e)}</small>` : ""}</span><button data-sw="must-del" data-m="${esc(e)}" aria-label="Stop including ${esc(e)}">&#10005;</button></li>`).join("")}</ul>` : ""}
    <form class="sw-must"><input type="text" maxlength="80" aria-label="Always include" placeholder="A tag, or two spellings: a / b" autocapitalize="off" autocomplete="off"><button class="btn">Add</button></form>
    ${offers.length ? `<p class="note">Or pick from what these sites have that you don't usually see:</p><div class="sw-tags">${offers.map(t => `<button data-sw="must-add" data-m="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div>` : ""}
    ${n ? `<label class="sw-name">How often <select class="sw-every">${[[8, "1 card in 8"], [5, "1 card in 5"], [3, "1 card in 3"], [2, "Every other card"]].map(([v, t]) => `<option value="${v}"${T.every === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}`;
}
function setMust(e, on) {
  if (on && !e.trim()) return;
  if (!CV.setMust(e, on)) return toast("That one isn't allowed here");
  if (on) { for (const w of e.toLowerCase().split("/")) delete T.mute["tag:" + w.trim()]; save(); }
  taste(true); CV.stock(items => into("curve", items), POOL);
  if (on) { DRY = 0; toast(`"${e.trim()}" will keep turning up`); } else toast(`Stopped including "${e}"`, () => setMust(e, true));
}
function taste(on, mix) {
  $s(".sw-taste")?.remove();
  if (on) { clearTimeout(LT); $s(".sw-stage").insertAdjacentHTML("beforeend", mix ? mixHTML() : tasteHTML()); ($s(".sw-taste input") || $s(".sw-taste button"))?.focus(); }
  else leanArm();
}
function setShow(v) {
  T.show = v; save(); PAUSE = false; DRY = 0;
  for (const x of [BACK, CUR]) if (x) (SAVED ? SQ : POOL).unshift(x);
  CUR = BACK = null; const s = $s(".sw-show"); if (s) s.value = v; taste(false); deal();
}
// --- mixes ---
function mixOpts() {
  const sel = $s(".sw-mix"); if (!sel) return;
  const nfav = PV.fav.filter(isMedia).length;
  sel.innerHTML = `<option value="">Everything</option>${nfav ? `<option value="&#9829;">&#9829; Saved (${nfav})</option>` : ""}${T.mixes.map(m => `<option value="${esc(m.name)}">${esc(m.name)}</option>`).join("")}<option value="+">+ New mix…</option>`;
  sel.value = SAVED ? "\u2665" : T.mix;
}
function setMix(name) {
  const fav = name === "\u2665";
  if (!SAVED) { if (CUR) POOL.unshift(CUR); if (BACK) POOL.unshift(BACK); }
  SAVED = fav; CUR = BACK = null; PAUSE = false; FOCUS = ""; drawFocus();
  // Your ♥ Saved, newest first: swiping here never marks them seen or changes what's saved.
  if (fav) SQ = PV.fav.filter(isMedia).map(f => ({...f})); else T.mix = name;
  save(); mixOpts(); taste(false);
  deal(); toast(fav ? "Playing your saved posts" : name ? `Playing "${name}"` : "Playing everything");
}
// Pick from your sources, the creators and tags you've liked, and the tags in the deck right now.
function mixHTML() {
  const cnt = {}; for (const x of POOL) for (const t of x.tags || []) cnt[t] = (cnt[t] || 0) + 1;
  const liked = k => Object.entries(T.w).filter(([f, w]) => SW_KIND(f) === k && w > 1).sort((a, b) => b[1] - a[1]).map(([f]) => f);
  const tags = [...new Set([...liked("tag"), ...Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([t]) => "tag:" + t)])].slice(0, 40);
  const box = list => list.length ? `<div class="sw-picks">${list.map(f => `<label><input type="checkbox" value="${esc(f)}"> ${esc(label(f))}</label>`).join("")}</div>` : "";
  return `<div class="sw-taste" role="dialog" aria-label="New mix"><div class="sw-th"><h2>New mix</h2><button class="btn" data-sw="taste-x">Cancel</button></div>
    <p class="note">The deck deals only posts with at least one of what you pick, still in the order of your taste.</p>
    <label class="sw-name">Name <input type="text" maxlength="30" placeholder="Tonight"></label>
    <h3>Sources</h3>${box(PV.sources.map(l => "src:" + pvName(l)))}${liked("by").length ? `<h3>Creators</h3>${box(liked("by").slice(0, 30))}` : ""}${tags.length ? `<h3>Tags</h3>${box(tags)}` : ""}
    <div class="sw-reset"><button class="btn" data-sw="mix-save">Save and play</button></div></div>`;
}
function mixSave() {
  const f = [...document.querySelectorAll(".sw-taste input[type=checkbox]:checked")].map(i => i.value);
  let name = ($s(".sw-name input")?.value || "").trim().slice(0, 30);
  if (!f.length) return toast("Pick at least one source, creator or tag");
  if (!name) name = "Mix " + (T.mixes.length + 1);
  T.mixes = T.mixes.filter(m => m.name !== name).concat({name, f}); save(); setMix(name);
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
function open(mode = "swipe") {
  if (OPEN) return;
  setMode(mode); const curve = mode === "curve"; if (curve) CV.visit(T.every);
  OPEN = true; RET = document.activeElement; DONE = 0; PAUSE = false;
  document.body.insertAdjacentHTML("beforeend", `<div class="sw" role="dialog" aria-modal="true" aria-label="${curve ? "Curveball" : "Swipe"}"><img class="sw-amb" alt="" aria-hidden="true"><img class="sw-amb" alt="" aria-hidden="true">
    <div class="sw-top"><button class="sw-x" data-sw="close" aria-label="Close">&#10005;</button>${curve ? `<b class="sw-name1">Curveball</b>` : `<label class="sw-mixl"><span class="vh">Mix</span><select class="sw-mix" aria-label="Mix"></select></label>`}<select class="sw-show" aria-label="Show"><option value="">All</option><option value="pic">Pics</option><option value="gif">GIFs</option><option value="clip">Clips</option></select><span class="sw-n" aria-live="polite"></span><button class="sw-x" data-sw="lean" aria-pressed="false" title="Lean back: hands-free">&#9654;</button><button class="btn" data-sw="taste" aria-label="Your taste">Taste</button><div class="sw-prog" aria-hidden="true"></div></div>
    <div class="sw-stage"><div class="sw-card sw-back" aria-hidden="true"></div><div class="sw-card sw-front"></div><div class="sw-focus" hidden></div></div>
    <div class="sw-bot"><button data-sw="undo" aria-label="Undo last swipe" title="Undo">&#8634;</button><button class="less" data-sw="less" aria-label="Less of this" title="Less of this (←)">&#10005;</button>
      <button data-sw="skip" aria-label="Skip" title="Skip (↑)">&#8593;</button><button class="love" data-sw="love" aria-label="Love it, and save it" title="♥ (→)">&#9829;</button>
      <a class="sw-orig" href="#" target="_blank" rel="noopener noreferrer" aria-label="Open the original" title="Original">&#8599;</a></div></div>`);
  document.documentElement.classList.add("sw-on"); mixOpts();
  $s(".sw-show").value = T.show; $s(".sw-show").addEventListener("change", e => setShow(e.target.value)); drawFocus();
  $s(".sw-mix")?.addEventListener("change", e => { const v = e.target.value; if (v === "+") { e.target.value = T.mix; taste(true, true); } else setMix(v); });
  const st = $s(".sw-stage");
  st.addEventListener("pointerdown", down); st.addEventListener("pointermove", move); st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  st.addEventListener("dragstart", e => e.preventDefault()); st.addEventListener("contextmenu", e => e.preventDefault());
  if (!PV_SYNC && PV.relay) { PV_SYNC = "checking"; pvPull().then(() => { if (!POOL.length && !CUR) more(true); }); }
  // Start from whatever Private already loaded this visit, then read every source's newest page.
  if (CUR) { drawFront(); drawBack(); count(); }
  else if (curve) { drawFront(); more(true); }
  else {
    if (typeof PV_POOL !== "undefined" && PV_POOL.length) { add(PV_POOL); for (const l in PV_NEXT) if (PV_NEXT[l]) NEXT[l] = NEXT[l] ?? PV_NEXT[l]; }
    if (!CUR) drawFront();
    if (!Object.keys(NEXT).length || POOL.length < 15) more(!Object.keys(NEXT).length);
  }
  $s(".sw-x").focus();
}
function close() {
  if (!OPEN) return;
  OPEN = false; clearTimeout(LT); LEAN = false; $s(".sw-front video")?.pause();
  document.querySelector(".sw")?.remove(); document.documentElement.classList.remove("sw-on");
  RET?.focus?.();
}
document.addEventListener("click", e => {
  if (!OPEN) return;
  const f = e.target.closest("[data-swf]"); if (f) { e.stopPropagation(); return setFocus(f.dataset.swf); }
  const r = e.target.closest("[data-swr]"); if (r) return bringBack(+r.dataset.swr);
  const b = e.target.closest("[data-sw], [data-swt]"); if (!b) return;
  if (b.dataset.swt) return tasteAct(b);
  const k = b.dataset.sw;
  if (k === "close") close();
  else if (k === "love" || k === "less" || k === "skip") act(k);
  else if (k === "undo") undo();
  else if (k === "taste") taste(true);
  else if (k === "taste-x") taste(false);
  else if (k === "lean") lean(!LEAN);
  else if (k === "mix-new") taste(true, true);
  else if (k === "mix-play") setMix(b.dataset.m);
  else if (k === "mix-del") { const m = T.mixes.find(m => m.name === b.dataset.m); T.mixes = T.mixes.filter(x => x !== m); if (T.mix === m.name) setMix(""); save(); mixOpts(); taste(true);
    toast(`Deleted "${m.name}"`, () => { T.mixes.push(m); save(); mixOpts(); taste(true); }); }
  else if (k === "mix-save") mixSave();
  else if (k === "must-add") setMust(b.dataset.m, true);
  else if (k === "must-del") setMust(b.dataset.m, false);
  else if (k === "saved-again") setMix("\u2665");
  else if (k === "everything") setMix("");
  else if (k === "show-all") setShow("");
  else if (k === "look") { if (MODE === "swipe" && !Object.values(NEXT).some(Boolean)) toast("That's everything your sources have for now"); else { DRY = 0; more(false); } }
  else if (k === "go") { PAUSE = false; drawFront(); }
  else if (k === "again") { PAUSE = false; SEEN.clear(); T.seen = []; save(); taste(false); POOL = []; NEXT = {}; CUR = BACK = null; more(true); toast("Your swiped posts can come round again"); }
  else if (k === "forget-all") {
    const old = {w: T.w, mute: T.mute}; T.w = {}; T.mute = {}; save(); taste(true);
    toast("Forgot your taste", () => { T.w = old.w; T.mute = old.mute; save(); taste(true); });
  }
});
document.addEventListener("submit", e => { if (!OPEN || !e.target.closest(".sw-must")) return; e.preventDefault(); setMust(e.target.querySelector("input").value, true); });
document.addEventListener("change", e => { if (OPEN && e.target.closest(".sw-every")) { T.every = +e.target.value; save(); } });
document.addEventListener("keydown", e => {
  if (!OPEN || e.target.closest?.("input, textarea, select")) return;
  const k = e.key, inTaste = !!$s(".sw-taste");
  const map = {ArrowRight: "love", ArrowLeft: "less", ArrowUp: "skip"};
  if (k === "Escape") inTaste ? taste(false) : close();
  else if (!inTaste && map[k]) act(map[k]);
  else if (!inTaste && (k === "z" || k === "Backspace")) undo();
  else if (!inTaste && k === " " && CUR?.kind === "video") sound();
  else if (!inTaste && k === "l") lean(!LEAN);
  else if (k === "Tab") return;  // focus moves inside the dialog as usual
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

const css = document.createElement("style");
css.textContent = `
html.sw-on { overflow:hidden; } html.sw-on #toast { z-index:95; bottom:calc(96px + env(safe-area-inset-bottom)); }
.sw-taste { touch-action:pan-y; }
.sw { position:fixed; inset:0; z-index:90; overflow:hidden; overflow:clip; display:flex; flex-direction:column; color-scheme:dark;
  --bg:#0c070e; --panel:#160d19; --sunk:#211427; --line:#2f1d35; --text:#f5e9f0; --dim:#c9b1c0; --faint:#9a8392; --accent:#f472b6; --down:#c4b5fd; --link:#f9a8d4;
  background:radial-gradient(60% 45% at 85% -5%, #f472b62e, transparent 70%), radial-gradient(55% 45% at -5% 105%, #7e22ce2b, transparent 70%), var(--bg); color:var(--text);
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
.sw .btn { background:var(--sunk); color:var(--text); border-color:var(--line); }
.sw-amb { position:absolute; inset:-15%; width:130%; height:130%; object-fit:cover; filter:blur(70px) saturate(1.6) brightness(.5); opacity:0; transition:opacity .9s ease; pointer-events:none; z-index:0; }
.sw-amb.on { opacity:.85; }
.sw-top, .sw-stage, .sw-bot { position:relative; z-index:1; }
.sw-top { position:relative; display:flex; align-items:center; gap:8px; padding:10px 14px; }
.sw-mixl { flex:1; min-width:0; } .sw-mix { max-width:100%; height:40px; border-radius:999px; border:1px solid var(--line); background:var(--panel); color:var(--text); font:14px var(--sans); padding:0 12px; }
.sw .vh { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }
.sw-x[aria-pressed=true] { color:var(--accent); border-color:var(--accent); }
.sw-prog { position:absolute; left:14px; right:14px; bottom:0; height:2px; border-radius:999px; background:var(--accent); transform-origin:left; transform:scaleX(0); opacity:0; }
.sw-prog.run { opacity:.8; animation:swprog linear forwards; } @keyframes swprog { to { transform:scaleX(1); } }
.sw-lean .sw-bot { opacity:0; pointer-events:none; transition:opacity .6s; } .sw-lean .sw-cap { opacity:.0; transition:opacity .6s 2s; }
.sw-front.fade { transition:opacity .45s ease; opacity:0; } .sw-front.in { animation:swin .45s ease; } @keyframes swin { from { opacity:0; } }
.sw-taste small { color:var(--faint); }
.sw-newmix { margin-top:8px; min-height:40px; }
.sw-name { display:flex; align-items:center; gap:10px; margin:14px 0 4px; font-size:14px; color:var(--dim); }
.sw-name input { flex:1; height:40px; border-radius:999px; border:1px solid var(--line); background:var(--sunk); color:var(--text); padding:0 14px; font:16px var(--sans); }
.sw-must { display:flex; gap:8px; margin-top:10px; } .sw-must .btn { min-height:40px; }
.sw-must input, .sw-every { height:40px; min-width:0; border-radius:999px; border:1px solid var(--line); background:var(--sunk); color:var(--text); padding:0 14px; font:16px var(--sans); } .sw-must input { flex:1; }
.sw-taste .sw-tags button { border:1px solid var(--line); background:var(--sunk); min-height:40px; padding:0 14px; font-size:14px; cursor:pointer; }
.sw-picks { display:flex; flex-wrap:wrap; gap:6px; }
.sw-picks label { display:inline-flex; align-items:center; gap:6px; min-height:40px; padding:0 12px; border-radius:999px; border:1px solid var(--line); background:var(--sunk); font-size:14px; cursor:pointer; }
.sw-picks label:has(input:checked) { border-color:var(--accent); color:var(--accent); }
.sw-picks input { accent-color:var(--accent); }
.sw-top .sw-n { display:none; text-align:center; font:13px var(--sans); color:var(--faint); letter-spacing:.12em; }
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
.sw-cap button { pointer-events:auto; font:inherit; color:#c9b1c0; background:none; border:0; padding:4px 0; margin-right:10px; cursor:pointer; min-height:32px; }
.sw-cap button.src { color:#f5e9f0; } .sw-cap b { font-weight:600; }
.sw-cap button.on { color:var(--accent); }
.sw-tags button { font-size:12px; padding:2px 10px; margin:0; border-radius:999px; background:#ffffff1f; color:#f5e9f0; min-height:28px; }
.sw-tags button.on { background:var(--accent); color:#1a0a14; }
.sw-focus { position:absolute; z-index:2; top:12px; left:50%; transform:translateX(-50%); display:flex; align-items:center; gap:6px; padding:4px 4px 4px 14px; border-radius:999px; background:#000b; color:var(--text); font-size:14px; white-space:nowrap; max-width:80%; }
.sw-focus[hidden] { display:none; }
.sw-focus b { color:var(--accent); font-weight:600; overflow:hidden; text-overflow:ellipsis; }
.sw-focus button { width:32px; height:32px; border-radius:999px; border:0; background:#ffffff22; color:var(--text); cursor:pointer; }
.sw-show { height:40px; border-radius:999px; border:1px solid var(--line); background:var(--panel); color:var(--text); font:14px var(--sans); padding:0 8px; }
.sw-name1 { flex:1; font:italic 19px var(--serif); }
.sw-why { font-size:12px; color:var(--accent); margin-bottom:2px; }
.sw-far { height:5px; border-radius:999px; background:var(--line); overflow:hidden; } .sw-far i { display:block; height:100%; background:var(--accent); }
.sw-recent { display:flex; gap:8px; overflow-x:auto; padding-bottom:6px; }
.sw-recent button { position:relative; flex:none; width:64px; height:84px; border-radius:10px; overflow:hidden; border:1px solid var(--line); background:var(--sunk); padding:0; cursor:pointer; }
.sw-recent img { width:100%; height:100%; object-fit:cover; } .sw-recent i { position:absolute; right:4px; bottom:2px; font-style:normal; color:var(--accent); text-shadow:0 0 4px #000; }
.sw-card { -webkit-touch-callout:none; }
.sw-top, .sw-bot, .sw-cap, .sw-focus { transition:opacity .25s; }
.sw-peek .sw-top, .sw-peek .sw-bot, .sw-peek .sw-cap, .sw-peek .sw-focus, .sw-peek .sw-snd { opacity:0; pointer-events:none; }
.sw-peek .sw-stage { position:fixed; inset:0; margin:0; width:auto; z-index:5; }
.sw-peek .sw-back { display:none; } .sw-peek .sw-front { border-radius:0; box-shadow:none; background:#000; }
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
.sw-taste .bar { position:relative; display:block; max-width:140px; height:5px; margin:6px 0 0; border-radius:999px; background:var(--line); overflow:hidden; }
.sw-taste .bar i { position:absolute; left:0; top:0; bottom:0; background:var(--accent); }
.sw-taste li button { min-width:40px; height:40px; flex:none; border-radius:999px; border:1px solid var(--line); background:var(--sunk); color:var(--text); font-size:14px; cursor:pointer; padding:0 10px; }
.sw-reset { margin-top:22px; display:flex; flex-wrap:wrap; gap:8px; }
@media (min-width:900px) { .sw-top .sw-n { display:block; flex:1; } .sw-mixl { flex:none; } .sw-stage { width:min(560px, 92vw); margin:0 auto; } .sw-taste { width:min(560px, 92vw); } }
@media (prefers-reduced-motion: reduce) { .sw-front, .sw-front.fly, .sw-amb { transition:none; } .sw-pop, .sw-spin, .sw-front.in { animation:none; } }
`;
document.head.appendChild(css);
window.SW = {open, close, score, feats, kindOf, isMedia, readLine, elsewhere, label, _T: () => T};
})();
