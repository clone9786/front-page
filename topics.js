// Topics: your votes teach Front Page what a story is about, not only who published it.
// A ▲ or ▼ also nudges the people, places, teams and subjects the headline names ("Steelers",
// "T.J. Watt", "tariffs"). Topics come from the headline itself, checked against the rest of the edition
// (a topic has to appear in at least one other story), so nothing is guessed or made up.
// Guard rails, so no single vote snowballs: each vote moves a topic x1.25 (or /1.25), a topic is held
// between 0.5 and 2, and all of a story's topics together give it at most 1.5x its place in Latest
// (about 1.2x on Today, where importance leads) and at least half. Everything you've taught is shown
// right after the vote (with Undo), on the story page, and in Tune, where any topic can be changed or forgotten.
// Stored with your source weights (STATE.weights "topic:<name>"), so Sync carries it. Shares the page's globals.
(function () {
  const STEP = 1.25, LO = 0.5, HI = 2, PRE = "topic:";
  const STOP = new Set(("a an and as at by for from in into is it its of off on onto or out over per than the to up upon via vs with " +
    "after amid before despite during since under until while about against among around behind beyond without " +
    "says say said new why how what who whom when where which will can could would should may might must more most " +
    "this that these those here there his her their our your my we you they he she i me us them all any every some no not " +
    "first last next just now today tonight week year years day days watch live breaking report update exclusive opinion analysis review " +
    "is are was were be been being has have had do does did get gets got make makes made take takes took " +
    "january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday " +
    "one two three four five six seven eight nine ten top best worst big biggest another other man men woman women people guy kid kids").split(" "));
  // Ordinary words that are never a topic on their own.
  const GENERIC = new Set(("about above actually again almost already also always another anyone anything around asked asking " +
    "because become becomes being better between beyond bring brings build calls came cannot change changes check claims coming " +
    "could details doesn early ends enough even ever every everything expected explains facing final finally finds following " +
    "found future gives going gone great group happened happens heads helps highlights inside instead issue issues keeps known " +
    "large later latest leads least leave little looks looking major makes many means might million billion moves never news " +
    "night nothing number offers other others part people place plans play plays points possible power really reason reasons " +
    "record recap reveals right round saying season second shows since small someone something start starts still story stories " +
    "takes talks there these thing things think third those though three through times title together tonight trying under until " +
    "using video videos wants watch ways where whether which while whole within world would years young games game early late " +
    "against again today years photos people public state states house team teams player players league coach fans home first " +
    "should could would after before still being their there where these those other about above below every never always " +
    "thanks please really getting looking making taking having going coming doing being".split(" ")));
  const SHOUT = new Set(["WATCH", "LIVE", "BREAKING", "EXCLUSIVE", "UPDATE", "OPINION", "ANALYSIS", "REVIEW", "VIDEO", "PHOTOS", "NEW", "GAME", "DAY", "THE", "AND"]);
  const LINK = new Set(["of", "the", "de", "for", "and", "da", "von", "van", "la", "le", "del", "&"]);
  const low = w => w.toLowerCase();
  const clean = raw => raw.replace(/[‘’]/g, "'").replace(/^[^\p{L}\p{N}&]+/u, "").replace(/[^\p{L}\p{N}.]+$/u, "").replace(/'s$/i, "").replace(/^([^.]*)\.$/, "$1");
  const capd = w => /^\p{Lu}/u.test(w) && /\p{L}/u.test(w);
  const acro = w => /^[\p{Lu}\d.&]{2,6}$/u.test(w) && /\p{Lu}.*\p{Lu}|\p{Lu}\d|\d\p{Lu}/u.test(w.replace(/\./g, "")) && !SHOUT.has(w);
  const words = t => String(t || "").replace(/["“”|]/g, " ").split(/\s+/).filter(Boolean);
  const isTitleCase = ws => ws.filter(w => capd(clean(w))).length / Math.max(1, ws.length) > 0.6;

  // Edition-wide word statistics: how often a word is capitalized mid-sentence (a name) or not.
  let CORPUS = null;
  function corpus() {
    const list = (typeof DATA !== "undefined" && DATA && DATA.stories) || [];
    if (CORPUS && CORPUS.list === list && CORPUS.n === list.length) return CORPUS;
    const cap = new Map(), lc = new Map(), first = new Map(), titles = [], raw = [];
    const once = new Set();
    for (const s of list) {  // each headline once, however many sources ran it
      const nt = norm(s.title); if (once.has(nt)) continue; once.add(nt);
      const ws = words(s.title), tc = isTitleCase(ws);
      titles.push(" " + nt + " "); raw.push(ws);
      if (tc) continue;
      ws.forEach((raw, i) => {
        const w = clean(raw); if (!w) return; const k = low(w);
        if (capd(w)) { const m = i > 0 && !/[:;!?]$/.test(ws[i - 1]) ? cap : first; m.set(k, (m.get(k) || 0) + 1); }
        else lc.set(k, (lc.get(k) || 0) + 1);
      });
    }
    return CORPUS = {list, n: list.length, cap, lc, first, titles, raw, df: new Map()};
  }
  // Lowercase, punctuation to spaces, so " t.j. watt " style lookups are plain substring checks.
  function norm(t) { return low(String(t || "")).replace(/[‘’]/g, "'").replace(/'s\b/g, "").replace(/[^\p{L}\p{N}.&]+/gu, " ").replace(/\.(?=\s|$)/g, "").replace(/\s+/g, " ").trim(); }
  function df(term) {
    const C = corpus(), k = norm(term); if (C.df.has(k)) return C.df.get(k);
    const pad = " " + k + " "; let n = 0; for (const t of C.titles) if (t.includes(pad)) n++;
    C.df.set(k, n); return n;
  }
  // A name: capitalized mid-sentence at least as often as not, or always capitalized and starting two or more headlines.
  // Headlines where a word stands alone as a name (no capitalized word right before or after it).
  function solo(w, self) {
    const C = corpus(), k = low(w); let n = 0;
    for (const ws of C.raw) for (let i = 0; i < ws.length; i++) {
      if (ws === self || low(clean(ws[i])) !== k || !capd(clean(ws[i]))) continue;
      const side = j => j >= 0 && j < ws.length && !/[:;,!?]$/.test(ws[Math.min(i, j)]) && capd(clean(ws[j])) && !STOP.has(low(clean(ws[j])));
      if (!side(i - 1) && !side(i + 1)) { n++; break; }
    }
    return n;
  }
  const proper = w => { const C = corpus(), k = low(w), c = C.cap.get(k) || 0, l = C.lc.get(k) || 0;
    return acro(w) || (c > 0 && c >= l) || (!l && (C.first.get(k) || 0) >= 2 && !GENERIC.has(k)); };

  // The topics a headline names: names first (in the order they appear), then one subject word.
  function topicsOf(s) {
    if (s._tp) return s._tp;
    const ws = words(s.title), tc = isTitleCase(ws), runs = []; let run = [];
    const C = corpus(), self = C.raw[C.titles.indexOf(" " + norm(s.title) + " ")];
    const flush = () => { while (run.length && LINK.has(low(run[run.length - 1]))) run.pop(); if (run.length) runs.push(run); run = []; };
    ws.forEach((raw, i) => {
      const w = clean(raw), k = low(w);
      const name = w && capd(w) && !STOP.has(k) && !SHOUT.has(w) && (acro(w) || (!tc && i > 0 && !/[:;!?]$/.test(ws[i - 1])) || proper(w));
      if (name) run.push(w);
      else if (run.length && w && LINK.has(k) && (w === k || w === "&")) run.push(w);
      else flush();
      if (/[:;,!?]$/.test(raw) || /'s$/i.test(raw.replace(/’/g, "'"))) flush();
    });
    flush();
    const out = [], seen = new Set();
    const add = t => { const k = norm(t); if (!k || seen.has(k) || [...seen].some(x => (" " + x + " ").includes(" " + k + " ") || (" " + k + " ").includes(" " + x + " "))) return; seen.add(k); out.push(t); };
    for (const r of runs) {
      if (out.length >= 3) break;
      const full = r.join(" ");
      if (r.length > 1 && r.length <= 4 && df(full) >= 2) { add(full); continue; }
      // A name seen only here: its last word ("Rodgers"), then its first ("Steelers"), if the edition knows it.
      const cands = r.length > 1 ? [r[r.length - 1], r[0]] : [r[0]];
      // It must stand alone elsewhere too, so "LeBron James" never teaches "James" (James Webb).
      for (const c of cands) if (!LINK.has(low(c)) && c.length > 1 && (c.length > 2 || acro(c)) && solo(c, self) >= 1) { add(c); break; }
    }
    return s._tp = out;
  }

  // ------------------------------------------------------------------ weights
  const W = () => STATE.weights || (STATE.weights = {});
  const keyOf = t => { const k = norm(t); return Object.keys(W()).find(x => x.startsWith(PRE) && norm(x.slice(PRE.length)) === k) || PRE + t; };
  const wOf = t => W()[keyOf(t)] ?? 1;
  const taught = () => Object.entries(W()).filter(([k]) => k.startsWith(PRE)).map(([k, w]) => ({t: k.slice(PRE.length), w}));
  let VER = 0, RX = null;
  function matchers() {
    if (RX && RX.v === VER && RX.ref === STATE.weights) return RX.list;
    RX = {v: VER, ref: STATE.weights, list: taught().map(({t, w}) => ({t, w, pad: " " + norm(t) + " "}))};
    return RX.list;
  }
  // Which of your topics a story touches (headline only, whole words).
  function hits(s) {
    const L = matchers(); if (!L.length) return [];
    if (!s._tn) s._tn = " " + norm(s.title) + " ";
    return L.filter(x => s._tn.includes(x.pad));
  }
  // A story's topic factor: at most 1.5 (1.22 on Today), at least 0.5, however many topics it touches.
  function factor(s, today) {
    const h = hits(s); if (!h.length) return 1;
    let x = h.reduce((p, a) => p * a.w, 1);
    x = Math.min(HI, Math.max(LO, x));
    if (x > 1) { x = 1 + 0.5 * Math.log2(x); if (today) x = Math.sqrt(x); }
    return x;
  }
  // Latest: your topics move a story up or down the round-robin a little; nothing jumps the whole page.
  function order(list) {
    if (!matchers().length) return list;
    return list.map((s, i) => [s, (i + 2) / factor(s)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }
  async function set(t, v) {
    const k = keyOf(t); v = Math.min(HI, Math.max(LO, Math.round(v * 100) / 100));
    if (Math.abs(v - 1) < 0.05) { delete W()[k]; v = null; } else W()[k] = v;
    VER++; await patch([{section: "weights", key: k, value: v}]);
  }
  const level = w => w >= 1.9 ? "a lot more" : w > 1.05 ? "more" : w <= 0.55 ? "a lot less" : w < 0.95 ? "less" : "usual";
  const list = a => a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

  // A vote: nudge the story's topics. Returns the words for the toast and an undo.
  function vote(s, dir) {
    const ts = topicsOf(s); if (!ts.length) return {txt: "", undo: () => {}};
    const before = ts.map(t => [t, W()[keyOf(t)]]);
    ts.forEach(t => set(t, wOf(t) * Math.pow(STEP, dir)));
    return {
      txt: ` · ${dir > 0 ? "more" : "less"} on ${list(ts)}`,
      undo: () => { before.forEach(([t, v]) => set(t, v ?? 1)); },
    };
  }

  // ------------------------------------------------------------------ what you see
  function why(s) {
    const h = hits(s); if (!h.length) return "";
    const up = h.filter(x => x.w > 1).map(x => esc(x.t)), dn = h.filter(x => x.w < 1).map(x => esc(x.t));
    return [up.length ? `you asked for more on ${list(up)}` : "", dn.length ? `you asked for less on ${list(dn)} (so it sits lower)` : ""].filter(Boolean).join(", ");
  }
  function chips(s) {
    const ts = topicsOf(s); if (!ts.length) return "";
    return `<div class="tps" data-tps="${esc(s.key)}"><span class="tps-h">Topics</span>${ts.map(t => { const w = wOf(t), st = w > 1.05 ? "up" : w < 0.95 ? "dn" : "";
      return `<span class="tp ${st}"><button data-tp="1" data-t="${esc(t)}" aria-label="More on ${esc(t)}" aria-pressed="${w > 1.05}">▲</button><a href="#" data-tq="${esc(t)}" title="Search for ${esc(t)}">${esc(t)}</a><button data-tp="-1" data-t="${esc(t)}" aria-label="Less on ${esc(t)}" aria-pressed="${w < 0.95}">▼</button></span>`; }).join("")}</div>`;
  }
  function tune() {
    const all = taught().sort((a, b) => b.w - a.w);
    return `<h4>Topics you've taught</h4>
    <p>Every ▲ or ▼ also nudges the people, teams and subjects in that headline, a little at a time. A topic can lift a story to at most 1.5 times its usual place (about 1.2 times on Today) and never past the day's big stories. Change or forget any of them here.</p>
    ${all.length ? `<table class="prefs tpt">${all.map(({t, w}) => `<tr><td>${esc(t)}</td><td><span class="bar" style="width:${Math.round(Math.abs(Math.log2(w)) * 60) + 4}px;background:${w >= 1 ? "var(--up)" : "var(--down)"}"></span></td><td class="kbd" style="display:table-cell">${level(w)}</td><td style="white-space:nowrap"><button class="x" data-tpk="1" data-t="${esc(t)}" aria-label="More on ${esc(t)}">▲</button> <button class="x" data-tpk="-1" data-t="${esc(t)}" aria-label="Less on ${esc(t)}">▼</button> <button class="x" data-tpk="0" data-t="${esc(t)}" aria-label="Forget ${esc(t)}">forget</button></td></tr>`).join("")}</table>`
      : `<p class="empty">None yet. Vote on a story, or use ▲ ▼ next to a topic on any story page.</p>`}
    <p style="display:flex;gap:8px"><input id="tpAdd" placeholder="Add a topic, e.g. Penguins or tariffs" aria-label="Add a topic" style="flex:1;min-width:0;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:999px;padding:8px 12px"><button class="btn" id="tpMore">More</button><button class="btn" id="tpLess">Less</button></p>`;
  }

  document.head.appendChild(Object.assign(document.createElement("style"), {textContent: `
  .tps { display:flex; flex-wrap:wrap; align-items:center; gap:6px 8px; margin:10px 0 0; font-size:13px; }
  .tps-h { color:var(--faint); font-size:12px; text-transform:uppercase; letter-spacing:.12em; margin-right:2px; }
  .tp { display:inline-flex; align-items:center; border:1px solid var(--line); border-radius:999px; background:var(--panel); }
  .tp a { font-weight:600; color:var(--text); text-decoration:none; padding:0 2px; max-width:16em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .tp button { background:none; border:0; color:var(--faint); font-size:11px; min-width:34px; min-height:34px; border-radius:999px; cursor:pointer; }
  .tp button:focus-visible { outline:2px solid var(--link); outline-offset:-2px; }
  .tp.up { border-color:var(--accent); } .tp.up button[data-tp="1"] { color:var(--accent); }
  .tp.dn { border-color:var(--down); } .tp.dn button[data-tp="-1"] { color:var(--down); }
  @media (max-width:900px) { .tp button { min-width:40px; min-height:40px; } }
  `}));

  const redrawChips = () => { const el = document.querySelector("[data-tps]"); if (!el) return; const s = DATA.stories.find(x => x.key === el.dataset.tps); if (s) el.outerHTML = chips(s); };
  const after = () => { RX = null; redrawChips(); if (typeof renderList === "function") renderList(); };
  document.addEventListener("click", async e => {
    const q = e.target.closest("[data-tq]");
    if (q) { e.preventDefault(); e.stopPropagation(); if (selected) closeStory(); $("#q").value = q.dataset.tq; renderList(); window.scrollTo(0, 0); return; }
    const b = e.target.closest("[data-tp],[data-tpk],#tpMore,#tpLess"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.id === "tpMore" || b.id === "tpLess") {
      const t = (document.getElementById("tpAdd").value || "").trim().slice(0, 60); if (!t) return;
      await set(t, wOf(t) * Math.pow(STEP, b.id === "tpMore" ? 1 : -1)); after(); toast(`${b.id === "tpMore" ? "More" : "Less"} on ${t}`); return openPrefs();
    }
    const t = b.dataset.t, was = W()[keyOf(t)];
    if (b.dataset.tpk === "0") await set(t, 1);
    else await set(t, wOf(t) * Math.pow(STEP, +(b.dataset.tp || b.dataset.tpk)));
    after();
    const now = wOf(t);
    toast(now === 1 ? `${t}: back to usual` : `You'll see ${level(now)} on ${t}`, async () => { await set(t, was ?? 1); after(); if (b.dataset.tpk) openPrefs(); });
    if (b.dataset.tpk) openPrefs();
  }, true);

  // Following on Today: your three strongest "more" topics that have unread stories from the last day and a half
  // (a topic you also watch as words shows once). Tapping one searches for it.
  function rows() {
    const now = Date.now() / 1000, watched = new Set((typeof WATCH !== "undefined" ? WATCH : []).map(norm));
    return taught().filter(x => x.w > 1.05 && !watched.has(norm(x.t))).sort((a, b) => b.w - a.w).map(({t}) => {
      const pad = " " + norm(t) + " ";
      const fresh = DATA.stories.filter(s => !s.kept && !galStory(s) && now - s.ts < 36 * 3600 && !STATE.hidden[s.key] && !STATE.seen[s.key] && !isMuted(s)
        && (" " + norm(s.title) + " ").includes(pad)).sort((a, b) => imp(b) - imp(a));
      return {w: t, n: fresh.length, top: fresh[0]};
    }).filter(x => x.n).slice(0, 3);
  }
  window.TP = {rows, of: topicsOf, f: factor, order, vote, why, chips, tune, bump: () => { VER++; RX = null; }};
})();
