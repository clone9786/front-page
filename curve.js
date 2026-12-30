// Curveball: the deck that leans away from your usual. Swipe learns what you like; this reads that (never
// changes it), works out which tags are your home ground, and searches the same sites for tags that aren't.
// Its own taste and its own seen list live in fpCurve. Loaded on demand after private.js and swipe.js,
// which draws the deck. Only sites that can be searched by tag can be explored, and only ones in your list.
(() => {
const HOME = {n: 0, c: {}}, WIDE = {n: 0, c: {}}, TRIED = new Set(), SEEN = new Set(), CUR = {};
let LIKE = {}, MUTE = {}, EXTRA = null;  // EXTRA: pages of your own sources, read here when Private hasn't loaded them yet
const bump = (b, x, k = 1) => { b.n += k; for (const t of new Set(x.tags || [])) b.c[t] = (b.c[t] || 0) + k; };
// The tag-searchable sites behind your sources, one entry each.
function sites() {
  const out = {};
  for (const l of PV.sources) {
    const s = pvDetect(l); if (!s) continue;
    if (s.kind === "gbooru") out[s.base] = {kind: s.kind, base: s.base, host: s.host, all: true};
    if (s.kind === "dbooru") out[s.origin] = {kind: s.kind, origin: s.origin, host: s.host, all: true};
    if (s.kind === "redgifs") out[s.kind] = {kind: s.kind, mode: "tags", host: s.label};
  }
  return Object.values(out);
}
const siteOf = x => sites().find(s => s.base ? x.link.startsWith(s.base) : s.origin ? x.link.startsWith(s.origin + "/") : /redgifs/.test(x.link));
const spec = (s, tag) => s.kind === "redgifs" ? {...s, name: tag} : {...s, tags: tag.replace(/ /g, "_")};
// How much a tag is home ground, 0 (foreign) to 1 (yours): how often it turns up in your own sources and ♥s
// against how often it turns up on those sites at large, then pulled by what your swipes said about it.
function near(t) {
  const h = ((HOME.c[t] || 0) + 0.5) / (HOME.n + 1), w = ((WIDE.c[t] || 0) + 0.5) / (WIDE.n + 1);
  return 1 / (1 + Math.exp(-(Math.log(h / w) + 2 * Math.log(LIKE["tag:" + t] || 1))));
}
// How far a post is from home: its tags averaged, the telling ones (clearly yours or clearly not) counting most.
function far(x) {
  let s = 0, n = 0;
  for (const t of x.tags || []) { const v = near(t), k = 0.05 + Math.abs(v - 0.5); s += (1 - v) * k; n += k; }
  return n ? s / n : 0.5;
}
const why = x => (x.tags || []).filter(t => near(t) < 0.35).sort((a, b) => (WIDE.c[b] || 0) * (1 - near(b)) - (WIDE.c[a] || 0) * (1 - near(a))).slice(0, 2);
function home() {
  let sw = {}; try { sw = JSON.parse(localStorage.fpSwipe || "{}"); } catch (e) {}
  LIKE = sw.w || {}; MUTE = sw.mute || {};
  HOME.n = 0; HOME.c = {};
  for (const x of [...PV_POOL, ...(EXTRA || [])]) if (x.tags?.length) bump(HOME, x);
  for (const x of PV.fav) if (x.tags?.length) bump(HOME, x, 3);
}
// --- always include: things you asked to be shown however you swipe ---
// PV.must holds the words (they travel with your Private list). One card in every T.every comes from it, the entries
// taking turns, near the start of every visit. "a / b" is one entry with two spellings, since sites name things differently.
const HAVE = {}, PAGE = {}; let BUSY = null, TURN = Math.floor(Math.random() * 97), SINCE = 99;
const must = () => PV.must || [];
const words = e => e.toLowerCase().split("/").map(w => w.replace(/[\s_]+/g, " ").trim()).filter(Boolean);
const allowed = e => words(e).length > 0 && !words(e).some(w => PV_BAR.test(w) || w.split(" ").some(p => PV_BAR.test(p)));
const flat = t => t.toLowerCase().replace(/[_-]+/g, " ");
const fits = (x, e) => (x.must || []).includes(e) || words(e).some(w => (x.tags || []).some(t => flat(t) === flat(w)));
const mustOf = x => must().find(e => fits(x, e)) || "";
const spots = e => sites().flatMap(s => words(e).slice(0, 4).map(w => [s, w, s.host + "|" + w]));
const spent = e => spots(e).every(([, , k]) => PAGE[k] === null);
// Entries with little waiting in the deck and pages left to read.
const hungry = pool => must().filter(e => allowed(e) && !spent(e) && pool.filter(x => fits(x, e)).length < 3);
function stock(got, pool) {
  if (BUSY) return BUSY;
  const list = hungry(pool); if (!list.length) return Promise.resolve();
  return BUSY = Promise.all(list.flatMap(e => spots(e).filter(([, , k]) => PAGE[k] !== null).map(async ([s, w, k]) => {
    try {
      const r = await read(s, w, PAGE[k] || null, true);       // RedGifs' search is loose: keep only what it really tagged that way. Picture boards match exactly, or by alias.
      const items = r.items.filter(x => s.kind !== "redgifs" || x.tags.some(t => (" " + flat(t) + " ").includes(" " + flat(w) + " ")));
      items.forEach(x => { x.must = [e]; }); PAGE[k] = items.length ? r.next || null : null; HAVE[e] = (HAVE[e] || 0) + items.length; got(items);
    } catch (err) { PAGE[k] = null; }
  }))).finally(() => { BUSY = null; });
}
// The card to deal now if one is due: the next entry's turn, or the one after when it has nothing waiting.
function due(ok, score, every) {
  const list = must(); if (!list.length || ++SINCE < every) return null;
  for (let i = 0; i < list.length; i++) {
    const e = list[(TURN + i) % list.length], c = ok.filter(x => fits(x, e)); if (!c.length) continue;
    TURN = (TURN + i + 1) % list.length; SINCE = 0;
    return c.map(x => [x, score(x) * (0.5 + Math.random())]).sort((a, b) => b[1] - a[1])[0][0];
  }
  return null;
}
const visit = every => { SINCE = every - 2; };  // a new visit: the second card at the latest
// Tags common on these sites but not in your usual, to pick from without guessing how a site spells them.
const offers = () => Object.keys(WIDE.c).filter(t => WIDE.c[t] >= 3 && near(t) < 0.35 && allowed(t) && !must().some(e => words(e).includes(t))).sort((a, b) => WIDE.c[b] - WIDE.c[a]).slice(0, 12);
const state = e => HAVE[e] ? "" : spent(e) ? "nothing found, try another spelling" : "";
function setMust(e, on) {
  e = e.replace(/\s+/g, " ").trim().slice(0, 80);
  if (on && !allowed(e)) return false;
  PV.must = must().filter(m => m !== e); if (on) PV.must = [...PV.must, e].slice(-12);
  for (const [, , k] of spots(e)) delete PAGE[k];
  pvSave(); return true;
}
const muted = x => SW.feats(x).some(f => MUTE[f]);
// Which tags to go looking for: seen a couple of times, not tried yet, about as far out as you've been taking it.
function scout(site, reach, n) {
  const c = {}; for (const b of [WIDE, HOME]) for (const t in b.c) c[t] = (c[t] || 0) + b.c[t];
  const ok = Object.keys(c).filter(t => c[t] >= 2 && near(t) < 0.5 && !MUTE["tag:" + t] && !PV_BAR.test(t) && !TRIED.has(site.host + "|" + t)).sort((a, b) => near(b) - near(a));
  if (!ok.length) return [];
  const mid = Math.round(reach * (ok.length - 1)), span = Math.max(6, Math.round(ok.length * 0.12));
  const band = ok.slice(Math.max(0, mid - span), mid + span + 1), out = [];
  while (band.length && out.length < n) out.push(band.splice(Math.floor(Math.random() * band.length), 1)[0]);
  return out;
}
async function read(site, tag, cur, asked) {
  const r = await SW.readLine("", cur, tag === null ? {...site, tags: ""} : spec(site, tag));
  const items = r.items.map(x => ({...x, from: site.host + (tag ? " · " + tag : ""), tags: x.tags?.length || !tag ? x.tags || [] : [tag]}))
    .filter(x => { const k = pvKey(x); if (SEEN.has(k)) return false; SEEN.add(k); return x.tags.length && (asked || !muted(x)); });
  // Searching for a tag floods the results with it, so that tag itself doesn't count as common.
  items.forEach(x => bump(WIDE, {tags: x.tags.filter(t => t !== tag)}));
  return {items, next: r.next};
}
async function more(got, pool = []) {
  home(); const asked = stock(got, pool);
  if (HOME.n < 40 && !EXTRA) {  // a fresh visit: read a few of your own sources first, to know home from away
    EXTRA = []; const lines = PV.sources.filter(l => /^(redgifs|[gd]booru)$/.test(pvDetect(l)?.kind)).slice(0, 8);
    (await Promise.all(lines.map(l => SW.readLine(l, null).catch(() => ({items: []}))))).forEach(r => EXTRA.push(...r.items)); home();
  }
  const all = sites(), reach = SW._T().reach, quiet = p => p.then(r => got(r.items), () => {});
  // First a page of everything from each site (its own newest, whatever the tag), so there's something to compare with.
  await Promise.all(all.filter(s => s.all && CUR[s.host] !== null).map(async s => {
    try { const r = await read(s, null, CUR[s.host]); CUR[s.host] = r.next; got(r.items); } catch (e) { CUR[s.host] = null; }
  }));
  await Promise.all(all.flatMap(s => scout(s, reach, all.length > 2 ? 2 : 3).map(t => { TRIED.add(s.host + "|" + t); return quiet(read(s, t, null)); })));
  await asked;
}
// Deal around the distance you're at now (reach 0-1, a rank among what's waiting), and among those,
// lean toward what Curveball itself has learned you'll go for. Never the same search twice running if it can help it.
function pick(ok, score, reach, last) {
  // Cards you asked for keep to their own turns, so "1 in 5" means 1 in 5, unless nothing else is left.
  const own = ok.filter(x => !mustOf(x)); if (own.length) ok = own;
  const line = ok.map(x => [x, far(x)]).sort((a, b) => a[1] - b[1]), n = Math.max(1, line.length - 1);
  let best = null, top = -1;
  line.forEach(([x], i) => {
    const v = Math.exp(-(((i / n - reach) / 0.15) ** 2)) * Math.sqrt(Math.max(0, score(x))) * (0.7 + Math.random() * 0.6) * (x.from === last ? 0.3 : 1) * (reach > 0.35 && !why(x).length ? 0.1 : 1);
    if (v > top) { top = v; best = x; }
  });
  return best;
}
window.CV = {stock, hungry, due, visit, mustOf, must, setMust, offers, state, more, pick, why, sites, siteOf, far, near, _HOME: HOME, _WIDE: WIDE};
})();
