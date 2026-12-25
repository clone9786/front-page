// Side B, loaded only when its tab is opened: music and video games. Where a beat came from, new records from the
// artists you follow, free games and deals, which old online games still have players, speedrun records, and a backlog picker.
// Data is data/sideb.json (made by sideb.py) and beats.json; music comes live from Apple's public search.
// Your artists are fpState.artists and your backlog fpState.games, so Sync carries both. Shares the page's globals (DATA, VERSION, esc, toast).
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0"), DAY = 864e5;
  const ext = (u, t, c = "") => /^https:\/\//.test(u || "") ? `<a ${c} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  const ymd = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), at = s => new Date(s + "T12:00"), away = s => Math.round((at(s) - at(ymd())) / DAY);
  const date = s => at(s).toLocaleDateString("en-US", {month: "short", day: "numeric", ...(s.slice(0, 4) === ymd().slice(0, 4) || Math.abs(away(s)) < 90 ? {} : {year: "numeric"})});
  const by = s => { const n = away(s); return n <= 0 ? "ends today" : n === 1 ? "ends tomorrow" : n < 7 ? "until " + at(s).toLocaleDateString("en-US", {weekday: "long"}) : "until " + date(s); }, usd = n => "$" + n.toFixed(2);

  document.head.insertAdjacentHTML("beforeend", `<style>
  .sb { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:0 44px; } .sb > * { min-width:0; }
  .sb section { padding:22px 0; border-top:1px solid var(--line); } .sb > div > section:first-child { border-top:0; padding-top:6px; }
  .sb h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .sb h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:20px 0 4px; }
  .sb p { font-size:16px; line-height:1.5; margin:0 0 10px; } .sb .dim { color:var(--dim); font-size:14px; } .sb a { color:inherit; text-underline-offset:3px; } .sb .dim a { color:var(--link); }
  .sb ul { list-style:none; margin:0; padding:0; } .sb li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .sb li:first-child { border-top:0; }
  .sb li b { font:600 17px/1.3 var(--serif); } .sb li span, .sb li p { color:var(--dim); font-size:14px; line-height:1.45; margin:0; } .sb li p.do { color:var(--text); }
  .sb .row1 { display:flex; justify-content:space-between; gap:12px; align-items:center; } .sb .row1 > div { min-width:0; } .sb .num { font:600 16px var(--sans); color:var(--text); font-variant-numeric:tabular-nums; white-space:nowrap; text-align:right; } .sb .num small { display:block; color:var(--dim); font-weight:400; font-size:12px; }
  .sb form { display:flex; flex-wrap:wrap; gap:8px; margin:12px 0; } .sb input, .sb select { flex:1 1 150px; min-width:0; box-sizing:border-box; min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:16px var(--sans); }
  .sb .go, .sb .more, .sb .x, .sb .chip { display:inline-flex; align-items:center; justify-content:center; gap:6px; min-height:40px; padding:0 16px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; } .sb .go { background:var(--accent); border-color:var(--accent); color:var(--bg); } .sb .x { min-width:40px; padding:0 10px; border-color:transparent; background:none; color:var(--dim); }
  .sb select { flex-basis:190px; } .sb-btns { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .sb summary { padding:10px 0; cursor:pointer; color:var(--link); font-size:14px; line-height:20px; }
  .sb-decks { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin:12px 0; } .sb-deck { background:var(--sunk); border-radius:var(--r); padding:14px; text-align:center; } .sb-deck b { display:block; font:600 17px/1.25 var(--serif); margin-top:10px; } .sb-deck span { display:block; font-size:13px; color:var(--dim); margin:2px 0 10px; }
  .sb-disc { width:88px; height:88px; margin:0 auto; border-radius:50%; background:repeating-radial-gradient(circle, #15130f 0 2px, #2b2720 2px 4px); display:grid; place-items:center; } .sb-disc i { width:32px; height:32px; border-radius:50%; background:var(--accent); display:block; background-size:cover; background-position:center; } .sb-disc.on { animation:sbspin 2.4s linear infinite; } @keyframes sbspin { to { transform:rotate(1turn); } }
  .sb-pick { background:var(--sunk); border-radius:var(--r); padding:18px; text-align:center; margin:10px 0; } .sb-pick b { display:block; font:700 27px/1.2 var(--serif); margin:4px 0 10px; } .sb-pick .sb-btns { justify-content:center; }
  .sb button:focus-visible, .sb a:focus-visible, .sb input:focus-visible, .sb select:focus-visible, .sb summary:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (prefers-reduced-motion:reduce) { .sb-disc.on { animation:none; box-shadow:0 0 0 3px var(--accent); } }
  @media (max-width:900px) { .sb { display:block; } .sb > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } }
  </style>`);

  let S = null, B = null, load = null, ALL = {}, FOUND = null, PICK = null, BI = null, TRK = {}, AU = null, ON = "", NEWS = null, FIND = "";
  const get = () => load || (load = Promise.all([fetch("data/sideb.json?v=" + Math.floor(DATA.fetched_at || 0)), fetch("beats.json?v=" + VERSION)]).then(r => { if (r.some(x => !x.ok)) throw 0; return Promise.all(r.map(x => x.json())); }).then(j => [S, B] = j).catch(() => { load = null; return null; }));
  const st = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  function put(sec, k, v) { const s = st(); s[sec] = {...s[sec], [k]: {...v, t: Date.now()}}; s.updated = Date.now(); try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); } }
  const mine = sec => Object.entries(st()[sec] || {}).filter(([, v]) => !v.off).map(([id, v]) => ({id, ...v}));
  const apple = q => fetch("https://itunes.apple.com/" + q).then(r => { if (!r.ok) throw r.status; return r.json(); }).then(j => j.results || []);
  const plain = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();

  // ---- where the beat came from: one a day, and "another one" for more
  const beat = () => BI === null ? BI = Math.floor(Date.UTC(...ymd().split("-").map((x, i) => i === 1 ? x - 1 : +x)) / DAY) * 11 % B.items.length : BI;
  // The right song from Apple's results: the title has to match, and somebody in the credits has to be the artist we asked for.
  function match(l, who, title) {
    const w = plain(title) || plain(title.replace(/[()]/g, " ")), a = plain(who).split(" ").filter(x => x.length > 2 && !["and", "the", "original", "broadway", "cast"].includes(x)), bad = /karaoke|tribute|made famous|in the style of|cover|instrumental version/i;
    const ok = l.filter(x => x.previewUrl && !bad.test(x.trackName + x.artistName + x.collectionName) && (plain(x.trackName).startsWith(w) || plain(x.trackName.replace(/[()]/g, " ")).includes(w)));
    return ok.find(x => a.some(y => (" " + plain(x.artistName) + " ").includes(" " + y + " "))) || null;
  }
  function track(k, who, title) {
    if (k in TRK) return Promise.resolve(TRK[k]);
    return apple("search?entity=song&limit=15&country=US&term=" + encodeURIComponent((who + " " + title).replace(/[^\p{L}\p{N}' ]+/gu, " "))).then(l => TRK[k] = match(l, who, title)).catch(() => null);
  }
  function deck(side, who, title, year) {
    const k = beat() + side, t = TRK[k], here = ON === k;
    return `<div class="sb-deck"><div class="sb-disc${here ? " on" : ""}"><i data-sb-art="${k}"></i></div><b>${esc(title)}</b><span>${esc(who)}, ${year}</span>${t ? `<button class="${here ? "go" : "chip"}" data-sb-play="${k}" aria-pressed="${here}">${here ? "❚❚ Pause" : "▶ Play"}</button>` : k in TRK ? ext("https://www.youtube.com/results?search_query=" + encodeURIComponent(who + " " + title), "Find it on YouTube", 'class="chip" style="text-decoration:none"') : `<button class="chip" disabled>Loading…</button>`}</div>`;
  }
  function beatHTML() {
    const b = B.items[beat()];
    return `<section id="sbBeat"><span class="kicker">Where the beat came from</span><h2>${esc(b.t2)} became ${esc(b.t)}</h2><div class="sb-decks">${deck("a", b.a2, b.t2, b.y2)}${deck("b", b.a, b.t, b.y)}</div><p>${esc(b.x)}</p><button class="more" data-sb-next>Another one</button>
      <p class="dim" style="margin-top:10px">Thirty-second previews from ${ext(TRK[beat() + "b"]?.trackViewUrl || "https://music.apple.com/", "Apple Music")}, so the borrowed part isn't always in the clip. Pairs picked and described by Claude.</p></section>`;
  }
  function art() { document.querySelectorAll("[data-sb-art]").forEach(i => { const t = TRK[i.dataset.sbArt]; if (/^https:\/\//.test(t?.artworkUrl60 || "")) i.style.backgroundImage = `url("${encodeURI(t.artworkUrl60)}")`; }); }
  const redo = (id, html) => { const el = $1(id); if (el) keepFocus(el.parentNode, () => { el.outerHTML = html(); art(); }); };
  function tune() {
    const n = beat(), b = B.items[n];
    Promise.all([track(n + "a", b.a2, b.t2), track(n + "b", b.a, b.t)]).then(([x, y]) => { if (!(n + "a" in TRK)) TRK[n + "a"] = x; if (!(n + "b" in TRK)) TRK[n + "b"] = y; if (beat() === n) redo("#sbBeat", beatHTML); });
  }
  function hush() { if (AU) AU.pause(); ON = ""; }
  function play(k) {
    if (ON === k) { hush(); return redo("#sbBeat", beatHTML); }
    hush(); AU = AU || new Audio(); AU.src = TRK[k].previewUrl; ON = k;
    AU.onended = () => { ON = ""; redo("#sbBeat", beatHTML); }; AU.play().catch(() => { ON = ""; toast("That preview wouldn't play"); redo("#sbBeat", beatHTML); }); redo("#sbBeat", beatHTML);
  }

  // ---- new from your artists
  const WINDOW = 120, cache = () => { try { return JSON.parse(localStorage.fpMusic || "{}"); } catch (e) { return {}; } };
  function releases(l, id) {   // Apple's list, minus clean copies of the same record and other people's albums
    const seen = new Set();
    return l.filter(x => x.wrapperType === "collection" && x.releaseDate).sort((a, b) => (b.collectionExplicitness === "explicit") - (a.collectionExplicitness === "explicit")).filter(x => { const k = plain(x.collectionName) + x.releaseDate.slice(0, 7); return !seen.has(k) && seen.add(k); })
      .map(x => ({n: x.collectionName.replace(/ - (Single|EP)$/, ""), k: / - Single$/.test(x.collectionName) || x.trackCount < 4 ? "Single" : / - EP$/.test(x.collectionName) ? "EP" : "Album", d: x.releaseDate.slice(0, 10), u: x.collectionViewUrl, by: x.artistId === id ? "" : x.artistName})).sort((a, b) => b.d.localeCompare(a.d));
  }
  async function check() {
    const l = mine("artists"), c = cache(), old = l.filter(a => !c[a.id] || Date.now() - c[a.id].at > DAY / 2);
    NEWS = old.length ? "Checking for new releases…" : "";
    let bad = 0;
    for (const a of old) {   // Apple allows about 20 lookups a minute
      try { c[a.id] = {at: Date.now(), l: releases(await apple(`lookup?id=${encodeURIComponent(a.id)}&entity=album&sort=recent&limit=25&country=US`), +a.id).slice(0, 12)}; try { localStorage.fpMusic = JSON.stringify(c); } catch (e) {} } catch (e) { bad++; if (bad > 2) break; }
      if (!$1("#sbNew")) return; await new Promise(r => setTimeout(r, old.length > 15 ? 3200 : 150));
    }
    NEWS = bad ? "Couldn't reach Apple for some of them. They'll be tried again next time." : ""; redo("#sbNew", newHTML);
  }
  function newHTML() {
    const l = mine("artists").sort((a, b) => a.n.localeCompare(b.n)), c = cache(), all = l.flatMap(a => (c[a.id]?.l || []).map(r => ({...r, a: a.n}))), seen = new Set();
    const fresh = all.filter(r => away(r.d) > -WINDOW && !seen.has(r.u) && seen.add(r.u)).sort((a, b) => b.d.localeCompare(a.d)), quiet = l.filter(a => c[a.id] && !fresh.some(r => r.a === a.n)), n = ALL.nw ? 60 : 8;
    return `<section id="sbNew"><span class="kicker">New from your artists</span><h2>${!l.length ? "Who do you listen to?" : fresh.length ? "Out now, and nobody else" : "Nothing new just yet"}</h2>${l.length ? "" : `<p>Add the musicians you care about. Their new albums and singles show up here, and only theirs.</p>`}
      <form data-sb-artist role="search" aria-label="Artists"><input name="q" autocomplete="off" aria-label="Add an artist" placeholder="Add an artist"><button class="go">Find</button></form>${FOUND ? FOUND.length ? `<div class="sb-btns" role="group" aria-label="Which one?">${FOUND.map(a => `<button class="chip" data-sb-follow="${esc(a.artistId)}">+ ${esc(a.artistName)} <span class="dim">${esc(a.primaryGenreName || "")}</span></button>`).join("")}</div>` : `<p class="dim" role="status">Nobody by that name. Check the spelling?</p>` : ""}
      ${NEWS ? `<p class="dim" role="status">${NEWS}</p>` : ""}${fresh.length ? `<ul>${fresh.slice(0, n).map(r => `<li><b>${ext(r.u, esc(r.n))}</b> <span>${esc(r.by || r.a)}</span><p>${r.k}, ${away(r.d) > 0 ? "coming " : ""}${date(r.d)}</p></li>`).join("")}</ul>${fresh.length > n ? `<button class="more" data-sb-all="nw">Show all ${fresh.length}</button>` : ""}` : ""}
      ${quiet.length ? `<p class="dim">Quiet for the last four months: ${quiet.map(a => { const r = c[a.id].l[0]; return esc(a.n) + (r ? ` (last: ${esc(r.n)}, ${r.d.slice(0, 4)})` : ""); }).join(", ")}.</p>` : ""}${l.length ? `<details${ALL.ar ? " open" : ""}><summary>Your artists (${l.length})</summary><ul>${l.map(a => `<li class="row1"><b>${esc(a.n)}</b><button class="x" data-sb-drop="${esc(a.id)}" aria-label="Remove ${esc(a.n)}">✕</button></li>`).join("")}</ul></details>` : ""}</section>`;
  }

  // ---- free games, deals, players, records
  function freeHTML() {
    const f = S.free?.items || [], d = S.deals?.items || [], nx = (S.free?.next || []).filter(n => n.at * 1000 > Date.now()), live = f.filter(g => !g.e || away(g.e) >= 0); if (!live.length && !d.length) return "";
    const n = ALL.fr ? 20 : 4, m = ALL.dl ? 40 : 8;
    return `<section><span class="kicker">Free games this week</span><h2>${live.length ? "Yours to keep" : "Nothing free worth having today"}</h2>${live.length ? `<ul>${live.slice(0, n).map(g => `<li><b>${ext(g.u, esc(g.t))}</b> <span>${esc(g.s)}${g.w ? `, normally ${esc(g.w)}` : ""}${g.e ? ", " + by(g.e) : ""}</span><p>${esc(g.x)}</p></li>`).join("")}</ul>${live.length > n ? `<button class="more" data-sb-all="fr">Show all ${live.length}</button>` : ""}` : ""}
      ${nx.length ? `<p class="dim" style="margin-top:8px">Next on Epic: ${nx.map(x => `${esc(x.t)}, ${new Date(x.at * 1000).toLocaleDateString("en-US", {weekday: "long"})} at ${new Date(x.at * 1000).toLocaleTimeString("en-US", {hour: "numeric"})}`).join("; ")}.</p>` : ""}
      ${d.length ? `<h3>Steam, half price or less</h3><ul>${d.slice(0, m).map(g => `<li class="row1"><div><b>${ext(`https://store.steampowered.com/app/${+g.id}/`, esc(g.t))}</b><p>${+g.r}% of players liked it</p></div><div class="num">${usd(g.p)}<small>was ${usd(g.o)}</small></div></li>`).join("")}</ul>${d.length > m ? `<button class="more" data-sb-all="dl">Show all ${d.length}</button>` : ""}` : ""}
      <p class="dim" style="margin-top:10px">Free games from ${ext("https://www.gamerpower.com/", "GamerPower")}, deals from ${ext("https://www.cheapshark.com/", "CheapShark")}. The deals are only games thousands of people reviewed and at least 85% liked.</p></section>`;
  }
  const mood = n => n >= 2000 ? "Packed, day or night" : n >= 300 ? "Alive. You'll find a game any evening" : n >= 60 ? "A few servers, at peak hours" : n >= 10 ? "Barely. Bring friends" : "A ghost town";
  const playList = q => (S.players?.items || []).filter(g => !q || plain(g.n).includes(plain(q)));
  function playRows() {
    const all = playList(FIND), pick = FIND || ALL.pl ? all : [440, 550, 10190, 1237970, 6060, 282440, 219640, 22350].map(id => all.find(g => g.id === id)).filter(Boolean);
    return pick.length ? `<ul>${pick.map(g => `<li class="row1"><div><b>${ext(`https://store.steampowered.com/app/${+g.id}/`, esc(g.n))}</b><p class="do">${mood(g.hi)}</p></div><div class="num">${g.now.toLocaleString("en-US")}<small>${g.hi > g.now ? `high of ${g.hi.toLocaleString("en-US")} this week` : "playing now"}</small></div></li>`).join("")}</ul>` : `<p class="dim">Not on the list yet. Ask and it can be added.</p>`;
  }
  function playHTML() {
    const n = S.players?.items?.length; if (!n) return "";
    return `<section><span class="kicker">Is anyone still playing?</span><h2>Old online games, checked today</h2><form data-sb-find role="search" aria-label="Online games"><input name="q" type="search" autocomplete="off" aria-label="Find a game" placeholder="Find a game" value="${esc(FIND)}"></form><div id="sbPlay">${playRows()}</div>${ALL.pl ? "" : `<button class="more" data-sb-all="pl">Show all ${n}</button>`}<p class="dim" style="margin-top:10px">Counted by Steam${S.players.at ? " at " + new Date(S.players.at * 1000).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"}) : ""}. People on consoles and other launchers aren't in it.</p></section>`;
  }
  const span = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, d = s < 3600 && s % 1 ? x.toFixed(2).padStart(5, "0") : pad(Math.floor(x)); return h ? `${h}:${pad(m)}:${d}` : m ? `${m}:${d}` : x.toFixed(2) + " seconds"; };
  function runHTML() {
    const l = S.records?.items || []; if (!l.length) return "";
    const n = ALL.wr ? 20 : 5;
    return `<section><span class="kicker">New world records</span><h2>The fastest anyone has done it</h2><ul>${l.slice(0, n).map(r => `<li class="row1"><div><b>${ext(r.u, esc(r.g))}</b><p>${esc(r.c)}, by ${esc(r.who)}, ${date(r.d)}</p>${r.v ? `<p>${ext(r.v, "Watch the run")}</p>` : ""}</div><div class="num">${span(r.s)}</div></li>`).join("")}</ul>${l.length > n ? `<button class="more" data-sb-all="wr">Show all ${l.length}</button>` : ""}<p class="dim" style="margin-top:10px">Newest top times across ${+S.records.of} well-known games on ${ext("https://www.speedrun.com/", "speedrun.com")} (CC BY-NC 4.0).</p></section>`;
  }

  // ---- the backlog picker
  const SIZE = {q: "20 minutes", h: "An hour", e: "All evening"}, RANK = {q: 0, h: 1, e: 2};
  // What fits the time you have: anything that size or smaller, with the best fit three times as likely, and not the one just shown.
  function choose(l, s, not, rnd = Math.random) {
    const fit = l.filter(g => !g.d && RANK[g.s] <= RANK[s]), two = fit.length > 1 ? fit.filter(g => g.id !== not) : fit, bag = two.flatMap(g => g.s === s ? [g, g, g] : [g]);
    return bag.length ? bag[Math.floor(rnd() * bag.length)] : null;
  }
  function backHTML() {
    const l = mine("games").sort((a, b) => a.n.localeCompare(b.n)), left = l.filter(g => !g.d), done = l.length - left.length, p = PICK && l.find(g => g.id === PICK.id);
    return `<section id="sbBack"><span class="kicker">Backlog picker</span><h2>${left.length ? "How long have you got?" : "Stop scrolling, start playing"}</h2>${left.length ? `<div class="sb-btns">${Object.entries(SIZE).map(([k, v]) => `<button class="${PICK?.s === k ? "go" : "chip"}" data-sb-pick="${k}">${v}</button>`).join("")}</div>` : `<p>List the games you own and haven't finished. Say how long you have, and it picks one.</p>`}
      ${PICK ? p ? `<div class="sb-pick" role="status"><span class="dim">Tonight you're playing</span><b>${esc(p.n)}</b><div class="sb-btns"><button class="chip" data-sb-pick="${PICK.s}" data-sb-again>Not that one</button><button class="chip" data-sb-done="${esc(p.id)}">I finished it</button></div></div>` : `<p class="dim" role="status">Nothing on your list fits that. Try longer, or add something shorter.</p>` : ""}
      <form data-sb-game><input name="n" autocomplete="off" aria-label="Games, separated by commas" placeholder="Hades, Portal 2"><select name="s" aria-label="Good for">${Object.entries(SIZE).map(([k, v]) => `<option value="${k}"${k === "h" ? " selected" : ""}>Good for ${v.toLowerCase()}</option>`).join("")}</select><button class="go">Add</button></form>
      ${l.length ? `<details${ALL.gm ? " open" : ""}><summary>Your list: ${left.length} to play${done ? `, ${done} finished` : ""}</summary><ul>${l.map(g => `<li class="row1"><div><b${g.d ? ' style="text-decoration:line-through;color:var(--dim)"' : ""}>${esc(g.n)}</b><p>${g.d ? "Finished" : SIZE[g.s]}</p></div><button class="x" data-sb-lose="${esc(g.id)}" aria-label="Remove ${esc(g.n)}">✕</button></li>`).join("")}</ul></details>` : ""}</section>`;
  }

  function draw() {
    const l = $1("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Music and games</span><h1>Side B</h1><p class="tag">The records behind the records, and something to play</p></header>` + (S && B ? `<div class="sb"><div>${beatHTML()}${newHTML()}${backHTML()}${playHTML()}</div><div>${freeHTML()}${runHTML()}</div></div>` : `<div class="empty">Couldn't load this page. Check your connection and try again.</div>`);
    art();
  }
  function open() {
    if ($1("#list .sb")?.contains(document.activeElement) || ON && $1("#sbBeat")) return;   // don't redraw under someone using it
    if (!S) $1("#list").innerHTML = `<p class="empty" role="status">Flipping the record…</p>`;
    get().then(() => { if ($1("#view").value !== "sideb") return; draw(); if (B) { tune(); check(); } });
  }
  setInterval(() => { if (ON && !$1("#sbBeat")) hush(); }, 1000);   // leaving the tab stops the music
  document.addEventListener("click", e => {
    const q = s => e.target.closest(".sb " + s); let x;
    if (x = q("[data-sb-all]")) { const top = scrollY; ALL[x.dataset.sbAll] = 1; draw(); scrollTo(0, top); }
    else if (x = q("[data-sb-play]")) { const k = x.dataset.sbPlay; play(k); $1(`[data-sb-play="${k}"]`)?.focus({preventScroll: true}); }
    else if (q("[data-sb-next]")) { hush(); BI = (beat() + 1) % B.items.length; redo("#sbBeat", beatHTML); $1("[data-sb-next]").focus({preventScroll: true}); tune(); }
    else if (x = q("[data-sb-follow]")) { const a = FOUND.find(y => String(y.artistId) === x.dataset.sbFollow); put("artists", String(a.artistId), {n: a.artistName}); FOUND = null; NEWS = "Checking for new releases…"; redo("#sbNew", newHTML); check(); toast(`Following ${a.artistName}`); }
    else if (x = q("[data-sb-drop]")) { const id = x.dataset.sbDrop, v = st().artists[id]; ALL.ar = 1; put("artists", id, {off: 1}); redo("#sbNew", newHTML); toast(`Removed ${v.n}`, () => { put("artists", id, v); redo("#sbNew", newHTML); }); }
    else if (x = q("[data-sb-pick]")) { const s = x.dataset.sbPick, g = choose(mine("games"), s, PICK?.id); PICK = {s, id: g?.id}; redo("#sbBack", backHTML); $1(`#sbBack [data-sb-pick="${s}"]`).focus({preventScroll: true}); }
    else if (x = q("[data-sb-done]")) { const id = x.dataset.sbDone, v = st().games[id]; PICK = null; put("games", id, {...v, d: 1}); redo("#sbBack", backHTML); toast(`Finished ${v.n}. Nice.`, () => { put("games", id, v); redo("#sbBack", backHTML); }); }
    else if (x = q("[data-sb-lose]")) { const id = x.dataset.sbLose, v = st().games[id]; ALL.gm = 1; put("games", id, {off: 1}); redo("#sbBack", backHTML); toast(`Removed ${v.n}`, () => { put("games", id, v); redo("#sbBack", backHTML); }); }
  });
  document.addEventListener("input", e => { if (e.target.closest("[data-sb-find]")) { FIND = e.target.value.trim(); $1("#sbPlay").innerHTML = playRows(); } });
  document.addEventListener("submit", e => {
    let f;
    if (f = e.target.closest("[data-sb-find]")) e.preventDefault();
    else if (f = e.target.closest("[data-sb-artist]")) {
      e.preventDefault(); const q = f.q.value.trim(); if (!q) return;
      apple("search?entity=musicArtist&limit=8&country=US&term=" + encodeURIComponent(q)).then(l => { const seen = new Set(); FOUND = l.filter(a => { const k = plain(a.artistName) + a.primaryGenreName; return a.artistId && !seen.has(k) && seen.add(k); }).slice(0, 5); redo("#sbNew", newHTML); }).catch(() => toast("Couldn't reach Apple's search. Try again in a minute."));
    } else if (f = e.target.closest("[data-sb-game]")) {
      e.preventDefault(); const l = f.n.value.split(/[,\n]/).map(x => x.trim()).filter(Boolean).slice(0, 100); if (!l.length) return; const s = f.s.value;
      l.forEach(n => put("games", plain(n) || n, {n: n.slice(0, 80), s})); PICK = null; redo("#sbBack", backHTML); $1("[data-sb-game]").s.value = s; $1("[data-sb-game]").n.focus({preventScroll: true}); toast(l.length > 1 ? `Added ${l.length} games` : `Added ${l[0]}`);
    }
  });
  window.sideb = {open, _t: {match, releases, mood, span, choose, plain}};
})();
