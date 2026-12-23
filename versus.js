// This or that: two posts, pick one. Eight go in, winners meet winners, one is left. Every choice teaches it
// what tipped it (only what the two posts didn't share), so it learns from comparisons, not from likes.
// Its taste is its own (fpVersus, this browser only) and it never shows what Swipe or Curveball already has.
// Loaded on demand after private.js and swipe.js, whose post reader and styles it uses.
(() => {
const SK = "fpVersus", RATE = {src: 0.25, by: 0.5, tag: 0.35}, CAP = 2.5, SIZE = 8;
let V; try { V = JSON.parse(localStorage[SK] || "{}"); } catch (e) { V = {}; }
V = {th: V.th || {}, mute: V.mute || {}, seen: V.seen || [], n: V.n || 0, wins: V.wins || [], show: V.show || ""};
const save = () => { V.seen = V.seen.slice(-5000); try { localStorage[SK] = JSON.stringify(V); } catch (e) {} };
const kind = f => f.split(":")[0], th = f => V.th[f] || 0;
// How much it expects you to like a post. Tags count as a group, so a long tag list can't drown the rest.
function rate(x) {
  const fs = SW.feats(x), tags = fs.filter(f => kind(f) === "tag");
  return fs.filter(f => kind(f) !== "tag").reduce((n, f) => n + th(f), 0) + tags.reduce((n, f) => n + th(f), 0) / Math.sqrt(tags.length || 1);
}
// A choice moves only what set the two apart, and moves it more when the choice was a surprise.
function learn(win, lose) {
  const a = SW.feats(win), b = SW.feats(lose), g = 1 - 1 / (1 + Math.exp(rate(lose) - rate(win)));
  const step = (f, d) => { const v = Math.max(-CAP, Math.min(CAP, th(f) + d * RATE[kind(f)] * g)); if (Math.abs(v) < 0.02) delete V.th[f]; else V.th[f] = +v.toFixed(3); };
  a.filter(f => !b.includes(f)).forEach(f => step(f, 1)); b.filter(f => !a.includes(f)).forEach(f => step(f, -1));
}

// --- posts ---
let OPEN = false, POOL = [], NEXT = {}, LOADING = 0, SEEN = new Set(V.seen), OTHER = new Set(), HIST = [], RET = null, BUSY = false, DRY = 0;
let B = null;  // the bracket: {now: [posts], won: [posts], i: pair number, champ}
function add(items) {
  const have = new Set([...POOL, ...(B ? [...B.now, ...B.won] : [])].map(pvKey));
  for (const x of items) { const k = pvKey(x); if (SW.isMedia(x) && !have.has(k) && !SEEN.has(k) && !OTHER.has(k) && !pvHidden(x) && pvOK(x)) { have.add(k); POOL.push(x); } }
}
async function more() {
  if (LOADING) return;
  const first = !Object.keys(NEXT).length;
  const lines = first ? PV.sources : PV.sources.filter(l => NEXT[l]).sort((a, b) => th("src:" + pvName(b)) - th("src:" + pvName(a)) + Math.random() - 0.5).slice(0, 6);
  if (!lines.length) return;
  LOADING++;
  await Promise.all(lines.map(async l => { try { const r = await SW.readLine(l, first ? null : NEXT[l]); NEXT[l] = r.next; add(r.items); } catch (e) { NEXT[l] = null; } if (OPEN && !B && usable().length >= 24) start(); }));
  LOADING--; if (OPEN && !B) start();
}
const usable = () => POOL.filter(x => (!V.show || SW.kindOf(x) === V.show) && !SW.feats(x).some(f => V.mute[f]));
// Who goes in: mostly what it thinks you'd like, about a third wild cards, no more than two from one source.
function field(n, taken = []) {
  const from = {}, out = []; taken.forEach(x => from[x.from] = (from[x.from] || 0) + 1);
  const all = usable(), rank = all.map(x => [x, rate(x) + Math.random() * 0.8]).sort((a, b) => b[1] - a[1]).map(r => r[0]);
  const wild = all.slice().sort(() => Math.random() - 0.5);
  for (const cap of [2, 99]) for (let i = 0; out.length < n && i < all.length * 2; i++) {
    const src = Math.random() < 0.35 ? wild : rank, x = src.find(y => !out.includes(y) && (from[y.from] || 0) < cap); if (!x) break;
    out.push(x); from[x.from] = (from[x.from] || 0) + 1;
  }
  POOL = POOL.filter(x => !out.includes(x));
  return out.sort(() => Math.random() - 0.5);
}
function start() {
  const n = usable().length;
  if (n < 2) { B = null; draw(); if (!LOADING && DRY < 4 && (!Object.keys(NEXT).length || Object.values(NEXT).some(Boolean))) { DRY++; more(); draw(); } return; }
  DRY = 0; B = {now: field(n >= SIZE ? SIZE : n >= 4 ? 4 : 2), won: [], i: 0, champ: null}; HIST = [];
  draw(); if (usable().length < 24) more();
}
const pair = () => B && !B.champ ? [B.now[B.i * 2], B.now[B.i * 2 + 1]] : [];
const seen = x => { const k = pvKey(x); if (!SEEN.has(k)) { SEEN.add(k); V.seen.push(k); } };
const snap = () => { HIST = [{B: {...B, now: B.now.slice(), won: B.won.slice()}, th: {...V.th}, n: V.n, wins: V.wins}, ...HIST].slice(0, 20); };
function choose(side) {
  const p = pair(); if (BUSY || p.length < 2 || !p[1]) return;
  snap(); const win = p[side], lose = p[1 - side]; learn(win, lose); p.forEach(seen); V.n++;
  B.won.push(win); B.i++;
  if (B.i * 2 >= B.now.length) {
    if (B.won.length === 1) { B.champ = win; V.wins = [{title: win.title, from: win.from, thumb: win.thumb, src: win.src, kind: win.kind, link: win.link, ref: win.ref}, ...V.wins].slice(0, 40); }
    else { B.now = B.won; B.won = []; B.i = 0; }
  }
  save();
  const el = document.querySelectorAll(".vs-c"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || el.length < 2) return draw();
  BUSY = true; el[side].classList.add("won"); el[1 - side].classList.add("lost");
  setTimeout(() => { BUSY = false; draw(); }, 340);
}
// Neither: both go, two fresh ones take their places, and nothing is learned about one over the other.
function neither() {
  const p = pair(); if (BUSY || p.length < 2) return;
  const fresh = field(2, B.now); if (fresh.length < 2) { POOL.push(...fresh); more(); return toast("Getting more posts…"); }
  snap(); p.forEach(seen); B.now.splice(B.i * 2, 2, ...fresh); save(); draw(); if (usable().length < 24) more();
}
function undo() {
  const h = HIST.shift(); if (!h) return toast("Nothing to undo");
  if (BUSY) return; B = h.B; V.th = h.th; V.n = h.n; V.wins = h.wins; save(); draw();
}

// --- drawing (Swipe's styles, plus a few of its own) ---
const $v = q => document.querySelector(".vs " + q);
const stage = () => { const n = B.now.length; return n === 2 ? "Final" : (n === 4 ? "Semifinal" : "First round") + ` · ${B.i + 1} of ${n / 2}`; };
function media(x) {
  const rp = x.ref ? "origin" : "no-referrer", bg = esc(x.thumb || (x.kind === "video" ? "" : x.src)), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return `${bg ? `<img class="sw-bg" src="${bg}" alt="" referrerpolicy="${rp}" aria-hidden="true" onerror="this.remove()">` : ""}${x.kind === "video"
    ? `<video class="sw-m" src="${esc(x.src)}" poster="${esc(x.thumb)}" ${still ? "" : "autoplay"} muted loop playsinline></video>`
    : `<img class="sw-m" src="${esc(x.src)}" alt="${esc(x.title || "")}" referrerpolicy="${rp}" onerror="if(this.dataset.t!=='1'&&'${esc(x.thumb)}'){this.dataset.t='1';this.src='${esc(x.thumb)}'}">`}`;
}
const heart = (x, i) => `<button class="vs-fav${pvIsFav(x) ? " on" : ""}" data-vs="fav" data-i="${i}" aria-pressed="${pvIsFav(x)}" aria-label="Save to Private's Saved">&#9829;</button>`;
function card(x, i) {
  return `<div class="vs-c"><button class="vs-pick" data-vs="pick" data-i="${i}" aria-label="Pick ${i ? "that" : "this"}: ${esc(x.title || x.from)}">${media(x)}</button>${heart(x, i)}
    <div class="sw-cap"><b>${esc(x.from)}</b>${(x.tags || []).length ? `<div class="sw-tags">${x.tags.slice(0, 3).map(t => `<span>#${esc(t)}</span>`).join("")}</div>` : ""}</div></div>`;
}
function draw() {
  const el = $v(".vs-stage"); if (!el) return;
  const p = pair(), n = $v(".vs-n"), bot = $v(".sw-bot"); bot.classList.toggle("off", !p.length); n.textContent = p.length ? stage() : "";
  el.classList.toggle("one", !p.length);
  if (B?.champ) {
    const x = B.champ;
    el.innerHTML = `<div class="vs-c champ">${media(x)}${heart(x, "c")}<div class="sw-cap"><div class="sw-why">Winner</div><b>${esc(x.from)}</b>${x.title ? `<p>${esc(x.title)}</p>` : ""}
      <div class="vs-go"><button class="btn" data-vs="again">Next eight</button><a class="btn" href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">Original &#8599;</a></div></div></div>`;
    if (x.full === "post") fill(x); return;
  }
  if (!p.length) { el.innerHTML = `<div class="sw-end">${!PV.sources.length ? `<h2>Nothing to compare yet</h2><p>Add some sources to Private first.</p>` : LOADING ? `<div class="sw-spin" aria-hidden="true"></div><p>Finding a good matchup…</p>`
    : `<h2>That's everything for now</h2><p>${V.show ? "Nothing more of that kind right now." : "Nothing new from your sources right now."}</p><div>${V.show ? `<button class="btn" data-vs="all">Show everything</button>` : ""}<button class="btn" data-vs="reset">Use posts I've seen</button></div>`}</div>`; return; }
  el.innerHTML = card(p[0], 0) + `<span class="vs-or" aria-hidden="true">or</span>` + card(p[1], 1);
  p.forEach(x => x.full === "post" && fill(x));
  for (const x of B.now.slice(B.i * 2 + 2, B.i * 2 + 4)) if (x.kind !== "video") { const i = new Image(); i.referrerPolicy = x.ref ? "origin" : "no-referrer"; i.src = x.src; }
}
// Preview-only pictures: swap in the full file when it's found, unless you've already moved on.
const fill = x => { const key = x.src; window.pvFull(x, -2).then(() => { if (OPEN && !BUSY && x.src !== key && (pair().includes(x) || B?.champ === x)) draw(); }); };
function taste(on) {
  $v(".sw-taste")?.remove(); if (!on) return;
  const rows = Object.entries(V.th).sort((a, b) => b[1] - a[1]), muted = Object.keys(V.mute);
  const row = ([f, v]) => `<li${V.mute[f] ? ' class="muted"' : ""}><span class="nm">${esc(SW.label(f))}<span class="bar" aria-hidden="true"><i style="width:${Math.round((v + CAP) / CAP * 50)}%"></i></span></span><button data-vs="mute" data-f="${esc(f)}">${V.mute[f] ? "Unmute" : "Mute"}</button><button data-vs="forget" data-f="${esc(f)}" aria-label="Forget ${esc(SW.label(f))}">&#10005;</button></li>`;
  const up = rows.filter(r => r[1] > 0).slice(0, 25), dn = rows.filter(r => r[1] < 0).reverse().slice(0, 15), mt = muted.filter(f => !(f in V.th)).map(f => [f, 0]);
  $v(".vs-wrap").insertAdjacentHTML("beforeend", `<div class="sw-taste" role="dialog" aria-label="What tips it"><div class="sw-th"><h2>What tips it</h2><button class="btn" data-vs="taste-x">Close</button></div>
    <p class="note">${V.n} choices. This is only about what wins when you have to choose, separate from Swipe's taste. Only in this browser.</p>
    ${V.wins.length ? `<h3>Winners</h3><div class="sw-recent">${V.wins.map((w, i) => `<button data-vs="win" data-i="${i}" aria-label="Open: ${esc(w.title || w.from)}"><img src="${esc(w.thumb || (w.kind === "video" ? "" : w.src))}" alt="" loading="lazy" referrerpolicy="${w.ref ? "origin" : "no-referrer"}" onerror="this.remove()"></button>`).join("")}</div>` : ""}
    ${up.length ? `<h3>Wins</h3><ul>${up.map(row).join("")}</ul>` : `<p class="note">Nothing yet. Make a few choices first.</p>`}${dn.length ? `<h3>Loses</h3><ul>${dn.map(row).join("")}</ul>` : ""}${mt.length ? `<h3>Muted</h3><ul>${mt.map(row).join("")}</ul>` : ""}
    <div class="sw-reset"><button class="btn" data-vs="forget-all">Forget all of it</button></div></div>`);
  $v(".sw-taste button").focus();
}

// --- open and close ---
function open() {
  if (OPEN) return; OPEN = true; RET = document.activeElement; OTHER = SW.elsewhere("versus"); DRY = 0;
  document.body.insertAdjacentHTML("beforeend", `<div class="sw vs" role="dialog" aria-modal="true" aria-label="This or that">
    <div class="sw-top"><button class="sw-x" data-vs="close" aria-label="Close">&#10005;</button><span class="vs-t"><b>This or that</b><span class="vs-n" aria-live="polite"></span></span>
      <select class="sw-show" aria-label="Show"><option value="">All</option><option value="pic">Pics</option><option value="gif">GIFs</option><option value="clip">Clips</option></select><button class="btn" data-vs="taste" aria-label="What tips it">Taste</button></div>
    <div class="vs-wrap"><div class="vs-stage"></div></div>
    <div class="sw-bot"><button data-vs="undo" aria-label="Undo last choice" title="Undo (z)">&#8634;</button><button class="vs-nei" data-vs="neither" title="Neither (↓)">Neither</button></div></div>`);
  document.documentElement.classList.add("sw-on");
  const s = $v(".sw-show"); s.value = V.show; s.onchange = () => { V.show = s.value; save(); if (B && !B.champ) POOL.push(...B.now, ...B.won); DRY = 0; start(); };
  if (!PV_SYNC && PV.relay) { PV_SYNC = "checking"; pvPull().then(() => { if (OPEN && !B) more(); }); }
  if (B) return draw(), $v(".sw-x").focus();
  add(PV_POOL); draw(); if (usable().length >= SIZE) start(); if (!Object.keys(NEXT).length) more(); if (!B) draw();
  $v(".sw-x").focus();
}
function close() { if (!OPEN) return; OPEN = false; document.querySelector(".vs")?.remove(); document.documentElement.classList.remove("sw-on"); RET?.focus?.(); }
// Hold a card to look closer; let go to come back. (The click that ends a hold isn't a choice.)
let HOLD = 0, PEEK = false;
const unpeek = () => { clearTimeout(HOLD); document.querySelector(".vs-c.peek")?.classList.remove("peek"); };
document.addEventListener("pointerdown", e => { const c = OPEN && e.target.closest(".vs-pick"); PEEK = false; if (c) HOLD = setTimeout(() => { PEEK = true; c.closest(".vs-c").classList.add("peek"); }, 380); });
for (const ev of ["pointerup", "pointercancel"]) document.addEventListener(ev, unpeek);
document.addEventListener("contextmenu", e => { if (OPEN && e.target.closest(".vs-pick")) e.preventDefault(); });
document.addEventListener("click", e => {
  const b = OPEN && e.target.closest("[data-vs]"); if (!b) return;
  const k = b.dataset.vs, f = b.dataset.f;
  if (k === "pick") { if (PEEK) { PEEK = false; return; } choose(+b.dataset.i); }
  else if (k === "fav") { const x = b.dataset.i === "c" ? B.champ : pair()[+b.dataset.i]; if (!x) return; const on = pvToggleFav(x); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); toast(on ? "Saved to \u2665 Saved" : "Removed from Saved"); }
  else if (k === "close") close();
  else if (k === "neither") neither();
  else if (k === "undo") undo();
  else if (k === "again") start();
  else if (k === "all") { V.show = ""; $v(".sw-show").value = ""; save(); DRY = 0; start(); }
  else if (k === "reset") { SEEN.clear(); OTHER = new Set(); V.seen = []; NEXT = {}; DRY = 0; save(); add(PV_POOL); more(); start(); }
  else if (k === "taste") taste(true);
  else if (k === "taste-x") taste(false);
  else if (k === "mute") { if (V.mute[f]) delete V.mute[f]; else V.mute[f] = 1; save(); taste(true); }
  else if (k === "forget") { delete V.th[f]; delete V.mute[f]; save(); taste(true); }
  else if (k === "forget-all") { const old = [V.th, V.mute]; V.th = {}; V.mute = {}; save(); taste(true); toast("Forgot it all", () => { [V.th, V.mute] = old; save(); taste(true); }); }
  else if (k === "win") { const w = V.wins[+b.dataset.i]; if (w) window.open(w.link, "_blank", "noopener"); }
});
document.addEventListener("keydown", e => {
  if (!OPEN || e.target.closest?.("select, input")) return;
  const k = e.key, t = !!$v(".sw-taste");
  if (k === "Escape") t ? taste(false) : close();
  else if (t) return;
  else if (k === "ArrowLeft") choose(0); else if (k === "ArrowRight") choose(1);
  else if (k === "ArrowDown") neither(); else if (k === "z" || k === "Backspace") undo();
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
const css = document.createElement("style");
css.textContent = `
.vs-t { flex:1; min-width:0; display:flex; flex-direction:column; line-height:1.2; } .vs-t b { font:italic 19px/1.2 var(--serif); } .vs-n { font-size:12px; color:var(--dim); }
.vs-wrap { position:relative; flex:1; min-height:0; margin:0 10px; }
.vs-stage { position:absolute; inset:0; display:flex; flex-direction:column; gap:10px; }
.vs-c { position:relative; flex:1; min-height:0; min-width:0; border-radius:16px; overflow:hidden; background:#000; box-shadow:0 0 0 1px var(--line); transition:transform .32s ease, opacity .32s ease; animation:swin .3s ease; }
.vs-pick { position:absolute; inset:0; width:100%; padding:0; border:0; background:none; cursor:pointer; overflow:hidden; -webkit-touch-callout:none; user-select:none; -webkit-user-select:none; touch-action:manipulation; }
.vs-c.won { transform:scale(1.03); box-shadow:0 0 0 2px var(--accent), 0 0 40px #f472b655; z-index:1; } .vs-c.lost { transform:scale(.92); opacity:.15; }
.vs-c.peek { position:fixed; inset:0; z-index:9; border-radius:0; } .vs-c.peek .sw-cap, .vs-c.peek .vs-fav { display:none; }
.vs-c .sw-cap { padding:34px 14px 10px; } .vs-c .sw-tags { margin-top:4px; }
.vs-or { position:absolute; z-index:2; left:50%; top:50%; transform:translate(-50%,-50%); width:40px; height:40px; border-radius:999px; background:var(--bg); border:1px solid var(--line); display:grid; place-items:center; font:italic 16px var(--serif); color:var(--accent); pointer-events:none; }
.vs-fav { position:absolute; z-index:2; right:8px; top:8px; width:44px; height:44px; border-radius:999px; border:0; background:#0009; color:#f5e9f0; font-size:19px; cursor:pointer; } .vs-fav.on { color:var(--accent); }
.vs-go { display:flex; gap:8px; margin-top:12px; pointer-events:auto; } .sw-cap .vs-go .btn { min-height:44px; display:inline-flex; align-items:center; text-decoration:none; padding:0 18px; margin:0; font-size:14px; color:var(--text); background:var(--sunk); border:1px solid var(--line); } .sw-cap .vs-go button.btn { background:var(--accent); border-color:var(--accent); color:#1a0a14; }
.sw-bot .vs-nei { width:auto; padding:0 22px; font-size:16px; }
.vs .sw-taste { inset:0; }
@media (min-width:900px) { .vs-stage { flex-direction:row; } .vs-wrap { width:min(1200px, 94vw); margin:0 auto; } .vs-stage.one { left:50%; right:auto; width:min(620px, 92vw); transform:translateX(-50%); } .vs .sw-taste { left:50%; right:auto; transform:translateX(-50%); } }
@media (prefers-reduced-motion: reduce) { .vs-c { transition:none; animation:none; } }
`;
document.head.appendChild(css);
window.VS = {open, close, rate, learn, field, _V: V, _add: add, _B: () => B, _choose: choose};
})();
