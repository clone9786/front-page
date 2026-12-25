// Passport, loaded only when its tab is opened: learn a language by riding a train across the country that speaks it.
// Words and sentences are lessons.json. Progress is fpState.lang, so Sync carries it: "it:3" is stop 3 in Italy
// ({s: stamp, b: how well each word is known, d: the day each comes back}), "it:rush" a best Rush hour, "on" the language you're on.
// The city articles come live from Wikipedia, word meanings from Wiktionary, the voice from the phone itself. Shares the page's globals.
(function () {
  const $1 = s => document.querySelector(s), DAY = 864e5, WAIT = [0, 1, 3, 7, 14, 30, 60], RUSH = 60;
  const today = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  const shuffle = (l, rnd = Math.random) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  document.head.insertAdjacentHTML("beforeend", `<style>
  .lg section { padding:22px 0; border-top:1px solid var(--line); } .lg section:first-of-type { border-top:0; padding-top:10px; }
  .lg h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .lg p { font-size:16px; line-height:1.5; margin:0 0 10px; } .lg .dim, .lg small { color:var(--dim); font-size:14px; } .lg a { color:var(--link); text-underline-offset:3px; }
  .lg button { font:500 14px var(--sans); color:var(--text); cursor:pointer; } .lg .go, .lg .chip { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:0 18px; border:1px solid var(--line); border-radius:999px; background:var(--panel); }
  .lg .go, .lg .chip[aria-pressed=true] { background:var(--text); color:var(--bg); border-color:var(--text); font-weight:600; } .lg .go:disabled { opacity:.45; cursor:default; } .lg-btns { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; }
  .lg-cols { display:grid; grid-template-columns:minmax(0, 1.1fr) minmax(0, 1fr); gap:0 44px; } .lg-cols > div:last-child > section:first-child { border-top:0; padding-top:10px; }
  .lg-line { list-style:none; margin:10px 0 0; padding:0; } .lg-line li { position:relative; } .lg-line li::before { content:""; position:absolute; left:15px; top:0; bottom:0; width:3px; background:var(--line); } .lg-line li.in::before { background:var(--accent); } .lg-line li:first-child::before { top:50%; } .lg-line li:last-child::before { bottom:50%; }
  .lg-line button { display:flex; align-items:center; gap:14px; width:100%; min-height:56px; padding:6px 0; border:0; background:none; text-align:left; } .lg-line i { position:relative; flex:none; box-sizing:border-box; width:33px; height:33px; border-radius:50%; border:3px solid var(--line); background:var(--bg); display:grid; place-items:center; font:600 13px var(--sans); color:var(--dim); }
  .lg-line li.in i { background:var(--accent); border-color:var(--accent); color:var(--bg); } .lg-line li.nx i { border-color:var(--accent); color:var(--accent); } .lg-line b { display:block; font:600 17px/1.3 var(--serif); } .lg-line span span { color:var(--dim); font-size:14px; } .lg-line em { margin-left:auto; font:500 13px var(--sans); color:var(--accent); white-space:nowrap; }
  .lg-stamps { display:flex; flex-wrap:wrap; gap:10px; margin:12px 0; } .lg-st { box-sizing:border-box; width:92px; height:92px; border:3px double var(--accent); border-radius:50%; display:grid; place-content:center; text-align:center; color:var(--accent); font:700 12px/1.25 var(--sans); overflow-wrap:anywhere; padding:6px; transform:rotate(var(--r)); } .lg-st small { display:block; color:inherit; font-size:11px; font-weight:500; } .lg-st.g { background:var(--accent-soft); border-style:solid; }
  .lg-q { max-width:620px; margin:0 auto; } .lg-top { display:flex; align-items:center; gap:14px; } .lg-bar { flex:1; height:6px; border-radius:999px; background:var(--sunk); overflow:hidden; } .lg-bar i { display:block; height:100%; background:var(--accent); transition:width .25s; }
  .lg-ask { text-align:center; padding:26px 0 18px; } .lg-ask b { display:block; font:700 34px/1.25 var(--serif); overflow-wrap:anywhere; } .lg-ask .rom, .lg-opt small, .lg-tile small { display:block; color:var(--dim); font:400 13px/1.3 var(--sans); } .lg-ask .rom { font-size:16px; margin-top:4px; }
  .lg-opts { display:grid; grid-template-columns:1fr 1fr; gap:10px; } .lg .lg-opt { min-height:60px; padding:8px 14px; border:1px solid var(--line); border-radius:var(--r); background:var(--panel); font:600 17px/1.3 var(--sans); overflow-wrap:anywhere; } .lg .lg-opt[aria-pressed=true] { border-color:var(--text); box-shadow:inset 0 0 0 1px var(--text); }
  .lg .ok { border-color:#2f7d4a !important; box-shadow:inset 0 0 0 1px #2f7d4a; } .lg .no { border-color:var(--err) !important; box-shadow:inset 0 0 0 1px var(--err); }
  .lg .lg-opt { position:relative; } .lg-opt:is(.ok, .no)::after { position:absolute; top:6px; right:10px; font:700 14px/1 var(--sans); content:"\\2713"; color:#2f7d4a; } .lg-opt.no::after { content:"\\2717"; color:var(--err); } .lg .gone { visibility:hidden; }
  .lg-out { display:flex; flex-wrap:wrap; gap:8px; min-height:62px; padding:8px; border:1px dashed var(--dim); border-radius:var(--r); margin-bottom:14px; } .lg-bank { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; min-height:56px; } .lg .lg-tile { min-height:44px; padding:6px 14px; border:1px solid var(--line); border-radius:10px; background:var(--panel); font:500 17px/1.2 var(--sans); }
  .lg-foot { min-height:112px; margin-top:18px; text-align:center; } .lg-foot p { margin:0 0 12px; } .lg-type { display:flex; gap:8px; } .lg-type input { flex:1; min-width:0; min-height:48px; box-sizing:border-box; padding:0 16px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 17px var(--sans); }
  .lg-words { list-style:none; margin:10px 0; padding:0; } .lg-words li { display:flex; align-items:center; gap:10px; min-height:44px; padding:4px 0; border-top:1px solid var(--line); } .lg-words li:first-child { border-top:0; } .lg-words b { font:600 17px/1.3 var(--serif); } .lg-words .en { margin-left:auto; text-align:right; color:var(--dim); font-size:15px; }
  .lg .say { flex:none; width:40px; height:40px; border:0; border-radius:50%; background:var(--sunk); color:var(--accent); font-size:14px; } .lg .say.big { width:84px; height:84px; font-size:27px; } .lg-tip { background:var(--accent-soft); border-radius:var(--r); padding:14px 18px; margin:14px 0; } .lg-tip p { margin:0; }
  .lg-real { font:400 19px/1.65 var(--serif); } .lg .lg-real button { padding:0; border:0; background:none; font:inherit; border-bottom:1px dotted var(--dim); } .lg .lg-real button[aria-pressed=true] { background:var(--accent-soft); }
  .lg button:focus-visible, .lg a:focus-visible, .lg input:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (prefers-color-scheme:dark) { .lg-opt.ok::after { color:#7cc795; } .lg .ok { border-color:#7cc795 !important; box-shadow:inset 0 0 0 1px #7cc795; } }
  @media (max-width:900px) { .lg-cols { display:block; } .lg-cols > div:last-child > section:first-child { border-top:1px solid var(--line); padding-top:22px; } .lg-ask b { font-size:27px; } }
  @media (prefers-reduced-motion:no-preference) { .lg-done .lg-st { animation:lgst .35s ease-out; } @keyframes lgst { from { transform:scale(1.7) rotate(calc(var(--r) + 14deg)); opacity:0; } } }
  </style>`);

  let C = null, load = null, Q = null, SEEN = null, REAL = {}, WORD = null, TICK = 0;
  const get = () => load || (load = fetch("lessons.json?v=" + VERSION).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => C = j).catch(() => { load = null; }));
  const st = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  const all = () => st().lang || {};
  function put(k, v) { const s = st(); s.lang = {...s.lang, [k]: {...v, t: Date.now()}}; s.updated = Date.now(); try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); } }
  const lang = () => C.langs.find(l => l.id === all().on?.l) || C.langs[0], col = l => C.langs.indexOf(l) + 1;
  const stop = (l, i) => { const [w, en] = l.stops[i].split("|"); return {w, n: en || w}; };

  // ---- words. A cell is "text" or, in Japanese, "text~how it sounds". After " / " come other right answers, never taught, only accepted.
  const cell = c => { const [w, r] = c.split("~").map(x => x.split(" / ")); return {w: w[0], r: r ? r[0] : "", alt: [...w.slice(1), ...(r || []).slice(1)]}; };
  const word = (l, u, i) => { const x = C.units[u].w[i]; return {u, i, en: x[0], ...cell(x[col(l)])}; };
  const bare = s => String(s || "").toLowerCase().normalize("NFD").replace(/ß/g, "ss").replace(/œ/g, "oe").replace(/[\u0300-\u036f]/g, "").replace(/[’'´`]/g, "'").replace(/[.,!?¿¡。、~-]/g, " ").replace(/\s+/g, " ").trim();
  const ART = /^(the|il|lo|la|le|el|der|die|das|l') ?/;
  const core = s => bare(s).replace(ART, "");
  // Typed answers: accents, capitals and a missing "the" are forgiven. A wrong "the" isn't, because it's part of the word.
  const sound = s => bare(s).replace(/ /g, "").replace(/ou|oo/g, "o").replace(/([auie])\1/g, "$1").replace(/m(?=[bp])/g, "n");   // arigatou, arigato and arigatō are one word
  const fits = (said, x, ja) => { const a = bare(said); return !!a && (a === bare(x) || a === core(x) || ja && sound(said) === sound(x)); };
  const typed = (said, w) => fits(said, w.w) || !!w.r && (fits(said, w.r, 1) || said.trim() === w.w) || (w.alt || []).some(x => fits(said, x, !!w.r));
  const other = (said, w) => !(fits(said, w.w) || !!w.r && (fits(said, w.r, 1) || said.trim() === w.w));
  const accents = (said, w) => !w.r && bare(said) === bare(w.w) && said.trim().toLowerCase() !== w.w.toLowerCase();
  // Every right way to say a sentence, as rows of tiles.
  function ways(c) {
    const [w, r] = c.split("~"), rs = (r || "").split(" / ");
    return w.split(" / ").map((x, n) => { const t = x.trim().split(" "), y = n < rs.length && rs[n] ? rs[n].trim().split(" ") : []; return t.map((v, i) => ({w: v, r: y.length === t.length ? y[i] : ""})); });
  }
  const right = (said, c) => ways(c).some(x => x.map(y => y.w).join(" ") === said.join(" "));
  function others(l, w, pool, rnd) {   // three wrong answers that couldn't also be right
    const seen = new Set([core(w.w)]), en = new Set([core(w.en)]);
    const alts = x => (x.alt || []).map(core), both = x => alts(w).includes(core(x.w)) || alts(x).includes(core(w.w));
    return shuffle(pool, rnd).filter(x => !both(x) && !seen.has(core(x.w)) && !en.has(core(x.en)) && seen.add(core(x.w)) && en.add(core(x.en))).slice(0, 3);
  }

  // ---- what you know
  const entry = (k, v = all()[k]) => ({s: v?.s || 0, b: v?.b || Array(10).fill(0), d: v?.d || Array(10).fill(0)});
  function mark(l, u, i, ok) { const k = l.id + ":" + u, e = entry(k); if (ok && e.b[i] > 1 && e.d[i] > today()) return;   // cramming the same day doesn't count twice
    const b = ok ? Math.min(6, e.b[i] + 1) : 1; e.b = e.b.map((x, n) => n === i ? b : x); e.d = e.d.map((x, n) => n === i ? today() + WAIT[b] : x); put(k, e); }
  function met(l, s = all()) { return C.units.flatMap((_, u) => { const e = entry(l.id + ":" + u, s[l.id + ":" + u]); return e.b.flatMap((b, i) => b ? [{...word(l, u, i), b, due: e.d[i]}] : []); }); }
  const due = l => met(l).filter(w => w.due <= today()).sort((a, b) => a.due - b.due || a.b - b.b);
  const next = l => { const i = C.units.findIndex((_, u) => !entry(l.id + ":" + u).s); return i < 0 ? 9 : i; };

  // ---- the phone's own voice, only ever when tapped
  const voice = l => { const s = window.speechSynthesis; if (!s) return null; const m = s.getVoices().filter(v => v.lang.replace("_", "-").toLowerCase().startsWith(l.id)); return m.find(v => v.lang.replace("_", "-") === l.v) || m[0] || null; };
  function say(t) { const l = lang(), v = voice(l); if (!v) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; u.rate = .85; speechSynthesis.speak(u); }
  const sayBtn = (t, big) => voice(lang()) ? `<button class="say${big ? " big" : ""}" data-lg-say="${esc(t)}" aria-label="Hear it">▶</button>` : "";

  // ---- making the questions
  function ask(l, w, kind, pool, rnd) {
    const q = {k: kind, w, u: w.u, i: w.i}; if (kind === "type") return q;
    q.o = shuffle([w, ...others(l, w, pool, rnd)], rnd).map(x => ({u: x.u, i: x.i, w: x.w, r: x.r, en: x.en, ok: x.u === w.u && x.i === w.i})); return q;
  }
  function build(l, u, n, rnd) {
    const s = C.units[u].s[n], c = s[col(l)], a = [], used = new Set(ways(c).flat().map(x => x.w));
    for (const w of ways(c)) { const have = a.map(x => x.w); for (const x of w) { const i = have.indexOf(x.w); if (i < 0) a.push(x); else have.splice(i, 1); } }   // tiles for every right way to say it
    const extra = shuffle(C.units[u].s.filter(x => x !== s).flatMap(x => ways(x[col(l)])[0]).filter(x => !used.has(x.w)), rnd).slice(0, a.length > ways(c)[0].length + 1 ? 0 : 2);
    return {k: "build", u, n, en: s[0], c, tiles: shuffle([...a, ...extra], rnd).map((x, id) => ({...x, id})), out: []};
  }
  function lesson(l, u, rnd = Math.random, hears = false) {   // easy to hard: recognize, pairs, recall, sentences, spell
    const p = C.units[u].w.map((_, i) => word(l, u, i)), o = shuffle(p, rnd), e = entry(l.id + ":" + u), hard = e.s ? 4 : 2;
    return [...o.slice(0, 3).map(w => ask(l, w, "read", p, rnd)), {k: "pairs", u, l: shuffle(o.slice(3, 8), rnd), r: shuffle(o.slice(3, 8), rnd), done: []}, build(l, u, 0, rnd),
      ...o.slice(3, 6).map((w, n) => ask(l, w, hears && n < 2 ? "hear" : "pick", p, rnd)), build(l, u, 1, rnd), ...o.slice(6, 10 - hard + 2).map(w => ask(l, w, "pick", p, rnd)), build(l, u, 2, rnd), ...shuffle(o, rnd).slice(0, hard).map(w => ask(l, w, "type", p, rnd))];
  }
  function review(l, rnd = Math.random, hears = false) {
    const m = met(l), pool = m.length > 7 ? m : C.units[0].w.map((_, i) => word(l, 0, i));
    return due(l).slice(0, 15).map((w, n) => ask(l, w, w.b > 2 ? "type" : hears && n % 3 === 2 ? "hear" : w.b > 1 ? "pick" : "read", pool, rnd));
  }
  function rushQ() { const l = lang(), m = met(l), p = m.length > 7 ? m : C.units.slice(0, 2).flatMap((x, u) => x.w.map((_, i) => word(l, u, i))); let w; do w = p[Math.floor(Math.random() * p.length)]; while (Q.q && w.w === Q.q.w.w); return ask(l, w, Math.random() < .5 ? "read" : "pick", p); }

  // ---- playing
  function begin(mode, u) {
    const l = lang(), h = !!voice(l); WORD = null; clearInterval(TICK);
    Q = {mode, u, l: l.id, n: 0, miss: 0, got: 0, bad: [], list: mode === "ride" ? lesson(l, u, Math.random, h) : mode === "review" ? review(l, Math.random, h) : [], ans: null};
    if (mode === "rush") { Q.end = Date.now() + RUSH * 1000; Q.q = rushQ(); TICK = setInterval(tick, 250); } else { Q.total = Q.list.length; Q.q = Q.list[0]; }
    draw(); scrollTo(0, 0); land();
  }
  const land = () => ($1(".lg-type input") || $1(".lg [data-lg-ask]"))?.focus({preventScroll: true});
  function tick() {
    if (!Q || Q.mode !== "rush" || !$1("#lgClock")) { clearInterval(TICK); if (Q?.mode === "rush") Q = null; return; }   // left the tab: the round is over
    const s = Math.max(0, Math.ceil((Q.end - Date.now()) / 1000)); $1("#lgClock").textContent = s; $1(".lg-bar i").style.width = s / RUSH * 100 + "%"; if (!s) { clearInterval(TICK); finish(); }
  }
  function judge(ok, note = "") {
    const q = Q.q, l = lang(); Q.ans = {ok, note}; ok ? Q.got++ : Q.miss++;
    if (q.w && Q.mode !== "rush" && !q.again) mark(l, q.u, q.i, ok);
    if (!ok && Q.mode !== "rush") Q.bad.push(q);
    draw();
    if (Q.mode === "rush") { const me = Q; setTimeout(() => { if (Q !== me || me.over) return; Q.ans = null; Q.q = rushQ(); draw(); land(); }, ok ? 250 : 1100); } else $1("[data-lg-next]")?.focus({preventScroll: true});
  }
  function step() {
    const l = lang(); Q.ans = null; Q.n++;
    if (Q.n >= Q.list.length && Q.bad.length) {   // missed ones come back until they're right
      const p = C.units.flatMap((_, u) => u === Q.bad[0].u ? C.units[u].w.map((x, i) => word(l, u, i)) : []);
      Q.list.push(...Q.bad.map(q => ({...(q.k === "build" ? build(l, q.u, q.n) : q.k === "type" ? ask(l, q.w, "type", p) : ask(l, q.w, q.k, C.units[q.u].w.map((_, i) => word(l, q.u, i)))), again: true}))); Q.bad = [];
    }
    if (Q.n >= Q.list.length) return finish();
    Q.q = Q.list[Q.n]; draw(); land();
  }
  function finish() {
    const l = lang(); Q.over = true;
    if (Q.mode === "ride") { const k = l.id + ":" + Q.u, e = entry(k); Q.first = !e.s; e.s = Math.max(e.s, Q.miss <= 1 ? 2 : 1); put(k, e); }
    if (Q.mode === "rush") { const b = all()[l.id + ":rush"]?.n || 0; Q.best = b; if (Q.got > b) put(l.id + ":rush", {n: Q.got}); }
    draw(); $1(".lg-done h2")?.focus({preventScroll: true});
  }

  // ---- drawing a question
  const rom = w => w.r ? `<small>${esc(w.r)}</small>` : "";
  function options(q) {
    const eng = q.k === "read" || q.k === "hear";
    return `<div class="lg-opts">${q.o.map((o, n) => `<button class="lg-opt${Q.ans ? o.ok ? " ok" : Q.ans.n === n ? " no" : "" : ""}" data-lg-opt="${n}"${Q.ans ? " disabled" : ""}${eng ? "" : ` lang="${lang().id}"`}>${eng ? esc(o.en) : esc(o.w) + rom(o)}</button>`).join("")}</div>`;
  }
  function body(q) {
    const l = lang(), a = Q.ans, L = ` lang="${l.id}"`;
    const head = (k, big, extra = "") => `<div class="lg-ask" data-lg-ask tabindex="-1" style="outline:0"><span class="kicker">${k}</span>${big}${extra}</div>`;
    if (q.k === "read") return head("What does this mean?", `<b${L}>${esc(q.w.w)}</b>`, (q.w.r ? `<span class="rom">${esc(q.w.r)}</span>` : "") + (Q.mode === "rush" ? "" : `<div class="lg-btns" style="justify-content:center">${sayBtn(q.w.w)}</div>`)) + options(q);
    if (q.k === "pick") return head(`Which one is it in ${l.n}?`, `<b>${esc(q.w.en)}</b>`) + options(q);
    if (q.k === "hear") return head("Tap to hear it. What does it mean?", `<div style="margin-top:14px">${sayBtn(q.w.w, 1)}</div>`, a ? `<b${L}>${esc(q.w.w)}</b>` : "") + options(q);
    if (q.k === "type") return head(l.id === "ja" ? "Type how it sounds" : `Write it in ${l.n}`, `<b>${esc(q.w.en)}</b>`) + `<form class="lg-type" data-lg-type><input name="a" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"${L} aria-label="Your answer" value="${esc(q.said || "")}"${a ? " disabled" : ""} class="${a ? a.ok ? "ok" : "no" : ""}">${a ? "" : `<button class="go">Check</button>`}</form>`;
    if (q.k === "pairs") return head("Match the pairs", "") + `<div class="lg-opts">${q.l.flatMap((w, n) => [[w, "l", esc(w.w) + rom(w)], [q.r[n], "r", esc(q.r[n].en)]]).map(([w, s, t]) => `<button class="lg-opt${q.done.includes(w.i) ? " gone" : q.no === s + w.i ? " no" : ""}" data-lg-pair="${s}${w.i}" aria-pressed="${q.sel === s + w.i}"${s === "l" ? L : ""}${a ? " disabled" : ""}>${t}</button>`).join("")}</div>`;
    const tile = (t, on) => `<button class="lg-tile" data-lg-tile="${t.id}"${L}${a ? " disabled" : ""}${on ? ` aria-label="Take back ${esc(t.w)}"` : ""}>${esc(t.w)}${rom(t)}</button>`;
    return head(`Say it in ${l.n}`, `<b>${esc(q.en)}</b>`) + `<div class="lg-out${a ? a.ok ? " ok" : " no" : ""}" role="group" aria-label="Your sentence">${q.out.map(id => tile(q.tiles[id], 1)).join("")}</div><div class="lg-bank" role="group" aria-label="Words to use">${q.tiles.filter(t => !q.out.includes(t.id)).map(t => tile(t)).join("")}</div>${a ? "" : `<div class="lg-btns" style="justify-content:center"><button class="go" data-lg-check${q.out.length ? "" : " disabled"}>Check</button></div>`}`;
  }
  const joined = (x, l) => { const s = x.map(y => y.w).join(l.id === "ja" ? "" : " "); return s[0].toUpperCase() + s.slice(1); };
  function answer(q) { const l = lang(); if (q.k === "build") { const x = ways(q.c)[0]; return `<b lang="${l.id}">${esc(joined(x, l))}</b>${x[0].r ? `<br><span class="dim">${esc(x.map(y => y.r).join(" "))}</span>` : ""}`; } return `<b lang="${l.id}">${esc(q.w.w)}</b>${q.w.r ? ` (${esc(q.w.r)})` : ""} is “${esc(q.w.en)}”`; }
  function quizHTML() {
    const q = Q.q, a = Q.ans, rush = Q.mode === "rush", l = lang();
    return `<div class="lg lg-q"><h1 class="vh">Passport</h1><div class="lg-top"><button class="chip" data-lg-quit aria-label="Leave this ride">✕</button><div class="lg-bar"><i style="width:${rush ? 100 : Math.round(Math.min(Q.n + (a ? 1 : 0), Q.list.length) / Q.list.length * 100)}%"></i></div>${rush ? `<b><span id="lgClock">${Math.max(0, Math.ceil((Q.end - Date.now()) / 1000))}</span>s</b><b>${Q.got} right</b>` : ""}</div>
      ${body(q)}<div class="lg-foot" aria-live="polite">${a && !rush ? `<p>${q.k === "pairs" ? a.ok ? "All matched." : "All matched, with a wrong turn or two." : a.ok ? "Right. " : "Not quite. "}${q.k === "pairs" ? "" : answer(q)}${a.note ? `<br><span class="dim">${esc(a.note)}</span>` : ""}</p><div class="lg-btns" style="justify-content:center">${q.k === "pairs" ? "" : sayBtn(q.k === "build" ? joined(ways(q.c)[0], l) : q.w.w)}<button class="go" data-lg-next>Next</button></div>` : rush && a && !a.ok ? `<p>${answer(q)}</p>` : ""}</div></div>`;
  }
  const stamp = (l, u, s) => { const c = stop(l, u); return `<div class="lg-st${s > 1 ? " g" : ""}" style="--r:${[-9, 6, -4, 11, -13, 3, 8, -6, 13, -2][u]}deg">${esc(c.n)}<small>${esc(l.o)}</small></div>`; };
  function doneHTML() {
    const l = lang(), t = (h, p, b) => `<div class="lg lg-q lg-done" style="text-align:center;padding:26px 0"><h1 class="vh">Passport</h1>${h}${p}<div class="lg-btns" style="justify-content:center">${b}</div></div>`, home = `<button class="chip" data-lg-home>Back to the map</button>`;
    if (Q.mode === "rush") return t(`<h2 tabindex="-1" style="outline:0">${Q.got} right in a minute</h2>`, `<p>${Q.got > Q.best && Q.best ? `Your old best was ${Q.best}.` : Q.best ? `Your best is ${Math.max(Q.best, Q.got)}.` : "That's your number to beat."}</p>`, `<button class="go" data-lg-rush>Go again</button>${home}`);
    if (Q.mode === "review") return t(`<h2 tabindex="-1" style="outline:0">All caught up in ${esc(l.n)}</h2>`, `<p>The words you knew will wait longer before they come back. The ones you missed return tomorrow.</p>`, home);
    const n = Q.u + 1, c = stop(l, Q.u);
    return t(`<div class="lg-stamps" style="justify-content:center">${stamp(l, Q.u, Q.miss <= 1 ? 2 : 1)}</div><h2 tabindex="-1" style="outline:0">${esc(c.n)}, stamped</h2>`, `<p>${Q.miss ? `${Q.miss} missed along the way, and right in the end.` : "Not one mistake."}${Q.miss > 1 ? " Ride it again with one miss or none for a filled-in stamp." : ""}</p>`, `${n < 10 ? `<button class="go" data-lg-stop="${n}">On to ${esc(stop(l, n).n)}</button>` : ""}<button class="chip" data-lg-ride="${Q.u}">Ride again</button>${home}`);
  }

  // ---- the station: a stop's words before you ride
  function stopHTML(u) {
    const l = lang(), c = stop(l, u), x = C.units[u];
    return `<div class="lg lg-q"><h1 class="vh">Passport</h1><button class="chip" data-lg-home>← The map</button><section style="border:0"><span class="kicker">Stop ${u + 1}, ${esc(c.n)}</span><h2>${esc(x.t)}</h2><ul class="lg-words">${x.w.map((_, i) => { const w = word(l, u, i); return `<li>${sayBtn(w.w)}<div lang="${l.id}"><b>${esc(w.w)}</b>${w.r ? ` <small>${esc(w.r)}</small>` : ""}</div><span class="en">${esc(w.en)}</span></li>`; }).join("")}</ul>
      <div class="lg-tip"><p><b>Worth knowing.</b> ${esc(l.tips[u])}</p></div><button class="go" data-lg-ride="${u}">All aboard</button></section></div>`;
  }

  // ---- something real: the city's article, in the language
  function realHTML() {
    const l = lang(), done = C.units.map((_, u) => u).filter(u => entry(l.id + ":" + u).s), u = done.length ? done[done.length - 1] : 0, c = stop(l, u), k = l.id + u, r = REAL[k];
    if (r === undefined) { REAL[k] = null; fetch(`https://${l.id}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(c.w)}`).then(x => { if (!x.ok) throw 0; return x.json(); }).then(j => REAL[k] = {x: trim(j.extract), u: j.content_urls?.desktop?.page}).catch(() => REAL[k] = false).then(() => { const e = $1("#lgReal"); if (e) e.outerHTML = realHTML(); }); }
    if (r === false) return `<section id="lgReal"><span class="kicker">Read something real</span><p class="dim">Couldn't reach Wikipedia just now.</p></section>`;
    return `<section id="lgReal"><span class="kicker">Read something real</span><h2>${esc(c.n)}, in ${esc(l.n)}</h2>${r ? `<p class="lg-real" lang="${l.id}">${cut(r.x, l.id).map((t, n) => t.w ? `<button data-lg-word="${n}" aria-pressed="${WORD?.n === n}">${esc(t.t)}</button>` : esc(t.t)).join("")}</p><p role="status">${WORD ? WORD.html : `<span class="dim">Tap any word to see what it means.</span>`}</p>
      <p class="dim">From ${/^https:\/\//.test(r.u || "") ? `<a href="${esc(r.u)}" target="_blank" rel="noopener noreferrer">Wikipedia</a>` : "Wikipedia"} (CC BY-SA). Meanings from Wiktionary.</p>` : `<p class="dim">Getting the article…</p>`}</section>`;
  }
  function trim(s) { s = String(s || "").replace(/\s+/g, " ").trim(); const m = s.match(/^[\s\S]{90,320}?[.。](?=\s|$|[^\d\s.])/); return m ? m[0] : s.length > 320 ? s.slice(0, 320).replace(/\s\S*$/, "") + "…" : s; }
  function cut(s, id) {
    if (window.Intl?.Segmenter) return [...new Intl.Segmenter(id, {granularity: "word"}).segment(s)].map(x => ({t: x.segment, w: x.isWordLike && !/^\d/.test(x.segment)}));
    return s.split(/([\p{L}\p{M}]+)/u).map((t, i) => ({t, w: i % 2 === 1}));
  }
  const LN = {sl: "Slovene"};
  function meaning(j, l) {   // Wiktionary files entries by language; Slovenian ones sit under "other"
    const e = Object.values(j || {}).flat().filter(x => x.language === (LN[l.id] || l.n)); const txt = h => new DOMParser().parseFromString(h, "text/html").body.textContent.replace(/\s+/g, " ").trim();
    return e.slice(0, 2).map(x => ({p: String(x.partOfSpeech || "").toLowerCase(), d: x.definitions.map(d => txt(d.definition)).filter(Boolean).slice(0, 2).map(d => d.length > 140 ? d.slice(0, 140) + "…" : d)})).filter(x => x.d.length);
  }
  async function look(n) {
    const l = lang(), k = Object.keys(REAL).find(x => REAL[x] && $1("#lgReal") && x.startsWith(l.id) && cut(REAL[x].x, l.id)[n]?.t === $1(`[data-lg-word="${n}"]`)?.textContent), t = cut(REAL[k].x, l.id)[n].t;
    const show = html => { if (!$1("#lgReal") || lang() !== l) return; WORD = {n, html}; $1("#lgReal").outerHTML = realHTML(); $1(`[data-lg-word="${n}"]`)?.focus({preventScroll: true}); };
    show(`<b>${esc(t)}</b> …`); const me = WORD; let m = [];
    const plainT = t.replace(/^.*[’']/, "") || t, tries = [...new Set([t, plainT, plainT.toLowerCase(), l.id === "sl" ? plainT.toLowerCase().normalize("NFD").replace(/[\u0300\u0301\u0302\u0311]/g, "").normalize("NFC") : plainT.toLowerCase()])];
    try { for (const w of tries) { const r = await fetch("https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(w)); if (r.ok) m = meaning(await r.json(), l); else if (r.status !== 404) throw 0; if (m.length) break; } } catch (e) { if (WORD === me) show(`<b>${esc(t)}</b> Couldn't reach Wiktionary.`); return; }
    if (WORD === me) show(`<b>${esc(t)}</b> ${m.length ? m.map(x => `<span class="dim">${esc(x.p)}</span> ${esc(x.d.join("; "))}`).join(". ") : "isn't in Wiktionary. It may be a name, or a form of another word."}`);
  }

  // ---- the map
  function homeHTML() {
    const l = lang(), s = all(), d = due(l).length, m = met(l).length, nx = next(l), left = C.units.some((_, u) => !entry(l.id + ":" + u).s), best = s[l.id + ":rush"]?.n;
    const got = C.langs.flatMap(x => C.units.flatMap((_, u) => { const e = s[x.id + ":" + u]; return e?.s ? [[x, u, e.s, e.t]] : []; })).sort((a, b) => b[3] - a[3]);
    return `<div class="lg"><div class="lg-btns" role="group" aria-label="Language">${C.langs.map(x => `<button class="chip" data-lg-lang="${x.id}" aria-pressed="${x === l}">${esc(x.n)}</button>`).join("")}</div>
      <div class="lg-cols"><div><section><span class="kicker" lang="${l.id}">${esc(l.o)}</span><h2>${left ? nx ? `Next stop, ${esc(stop(l, nx).n)}` : `The train leaves from ${esc(stop(l, 0).n)}` : "End of the line"}</h2><p>${left ? "Ten words, three sentences and a few minutes at each stop. Start anywhere you like." : "Every stop is stamped. Ride any of them again, or keep the words fresh."}</p>
        <div class="lg-btns">${left ? `<button class="go" data-lg-stop="${nx}">${nx ? "Continue" : "Start"}: ${esc(C.units[nx].t)}</button>` : ""}${d ? `<button class="${left ? "chip" : "go"}" data-lg-review>Freshen up ${d > 15 ? 15 : d} word${d === 1 ? "" : "s"}</button>` : ""}</div>
        <ol class="lg-line">${l.stops.map((_, u) => { const e = entry(l.id + ":" + u), c = stop(l, u); return `<li class="${e.s ? "in" : u === nx ? "nx" : ""}"><button data-lg-stop="${u}"><i>${e.s ? "✓" : u + 1}</i><span><b>${esc(c.n)}</b><span>${esc(C.units[u].t)}</span></span>${e.s ? `<em>${e.s > 1 ? "Stamped in full" : "Stamped"}</em>` : ""}</button></li>`; }).join("")}</ol></section></div>
      <div><section><span class="kicker">Rush hour</span><h2>One minute, as many as you can</h2><p>${m > 7 ? `Quick picks from the ${m} words you've met.` : "Quick picks from the first two stops until you've met more words."}${best ? ` Your best is ${best}.` : ""}</p><button class="chip" data-lg-rush>Start the clock</button></section>
        ${realHTML()}<section><span class="kicker">Your passport</span><h2>${got.length ? `${got.length} stamp${got.length === 1 ? "" : "s"}` : "No stamps yet"}</h2>${got.length ? `<div class="lg-stamps">${got.slice(0, 60).map(([x, u, n]) => stamp(x, u, n)).join("")}</div>` : `<p>Finish a stop and it gets stamped here. Miss one or none and the stamp is filled in.</p>`}</section></div></div>
      <p class="dim" style="border-top:1px solid var(--line);padding-top:14px">Lessons written by Claude, not by a teacher, so trust a native speaker over this page. ${voice(l) ? "The voice is the one built into your device." : `Your device has no ${esc(l.n)} voice installed, so there are no listening questions.`}</p></div>`;
  }
  function draw() {
    const l = $1("#list"); if (!l) return; const mast = `<header class="mast"><span class="kicker">Languages</span><h1>Passport</h1><p class="tag">Learn a language one train stop at a time</p></header>`;
    l.innerHTML = !C ? mast + `<div class="empty">Couldn't load this page. Check your connection and try again.<br><button class="btn" data-view="lingo">Try again</button></div>` : Q ? Q.over ? doneHTML() : quizHTML() : SEEN !== null ? stopHTML(SEEN) : mast + homeHTML();
  }
  function open() {
    if ($1("#list .lg") && (Q || SEEN !== null || $1("#list .lg").contains(document.activeElement))) return;   // don't redraw under someone using it
    if (Q?.mode === "rush") Q = null;
    if (!C) $1("#list").innerHTML = `<p class="empty" role="status">Waiting on the platform…</p>`;
    get().then(() => { if ($1("#view").value === "lingo") draw(); });
  }
  window.speechSynthesis?.addEventListener?.("voiceschanged", () => { if (C && !Q && $1("#list .lg") && !$1("#list .lg").contains(document.activeElement)) draw(); });
  const home = () => { Q = null; SEEN = null; WORD = null; draw(); scrollTo(0, 0); };
  document.addEventListener("click", e => {
    const q = s => e.target.closest(".lg " + s); let x;
    if (x = q("[data-lg-say]")) say(x.dataset.lgSay);
    else if (x = q("[data-lg-lang]")) { const id = x.dataset.lgLang; put("on", {l: id}); WORD = null; draw(); $1(`[data-lg-lang="${id}"]`).focus({preventScroll: true}); }
    else if (x = q("[data-lg-stop]")) { Q = null; SEEN = +x.dataset.lgStop; draw(); scrollTo(0, 0); }
    else if (x = q("[data-lg-ride]")) begin("ride", +x.dataset.lgRide);
    else if (q("[data-lg-review]")) begin("review");
    else if (q("[data-lg-rush]")) begin("rush");
    else if (q("[data-lg-home]")) home();
    else if (q("[data-lg-quit]")) { clearInterval(TICK); const me = Q, was = SEEN; home(); if (me.mode !== "rush") toast("Left the ride. The words you got right still count.", () => { Q = me; SEEN = was; draw(); }); }
    else if (x = q("[data-lg-word]")) look(+x.dataset.lgWord);
    else if (q("[data-lg-next]")) step();
    else if (!Q || Q.ans || Q.over) return;
    else if (x = q("[data-lg-opt]")) { const n = +x.dataset.lgOpt; judge(Q.q.o[n].ok); if (Q?.ans) { Q.ans.n = n; const b = $1(`[data-lg-opt="${n}"]`); if (b && !Q.ans.ok) b.classList.add("no"); } }
    else if (x = q("[data-lg-tile]")) { const id = +x.dataset.lgTile, o = Q.q.out; o.includes(id) ? o.splice(o.indexOf(id), 1) : o.push(id); draw(); $1(`[data-lg-tile="${id}"]`).focus({preventScroll: true}); }
    else if (q("[data-lg-check]")) judge(right(Q.q.out.map(id => Q.q.tiles[id].w), Q.q.c));
    else if (x = q("[data-lg-pair]")) {
      const p = Q.q, v = x.dataset.lgPair; p.no = null;
      if (!p.sel || p.sel[0] === v[0]) p.sel = p.sel === v ? null : v;
      else if (p.sel.slice(1) === v.slice(1)) { const i = +v.slice(1); p.done.push(i); mark(lang(), p.u, i, !(p.bad || []).includes(i)); p.sel = null; if (p.done.length === p.l.length) { Q.miss += p.bad ? 1 : 0; Q.ans = {ok: !p.bad}; Q.got++; } }
      else { p.bad = [...(p.bad || []), +v.slice(1), +p.sel.slice(1)]; p.no = v; p.sel = null; }
      draw(); (Q.ans ? $1("[data-lg-next]") : $1(`[data-lg-pair="${v}"]:not(.gone)`))?.focus({preventScroll: true});
    }
  });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-lg-type]"); if (!f) return; e.preventDefault(); const v = f.a.value.trim(); if (!v || !Q || Q.ans) return;
    Q.q.said = v; const ok = typed(v, Q.q.w); judge(ok, ok && other(v, Q.q.w) ? `That works too. This stop teaches ${Q.q.w.r || Q.q.w.w}.` : ok && accents(v, Q.q.w) ? "Mind the spelling: " + Q.q.w.w : "");
  });
  document.addEventListener("keydown", e => {   // 1 to 4 pick an answer
    if (Q && !Q.ans && !Q.over && Q.q.o && $1("#list .lg") && /^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); $1(`[data-lg-opt="${e.key - 1}"]`)?.click(); }
  });
  window.lingo = {open, _t: {typed, right, ways, core, trim, cut, use: c => C = c, lesson, others, word, build, today, WAIT}};
})();
