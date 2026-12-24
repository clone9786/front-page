// The Sports Desk, loaded only when its tab is opened: every game with its channel and the Ledger's forecast,
// playoff odds, this day in black and gold, and the young players on b's teams.
// Games come live from ESPN's public scoreboards; the odds run the Diamond Ledger's own simulators in a worker;
// history and players are data/sports.json (made by sports.py and blackgold.json).
// Shares the page's globals (DATA, LG, fav, shortTeam, esc, ago, toast).
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0"), HOUR = 36e5;
  const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const at = s => new Date(s + "T12:00"), dayName = s => s === plus(0) ? "Today" : s === plus(1) ? "Tomorrow" : at(s).toLocaleDateString("en-US", {weekday: "short"}) + " " + at(s).getDate();
  const ext = (u, t) => /^https:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  const wiki = t => "https://en.wikipedia.org/wiki/" + encodeURIComponent(t.replace(/ /g, "_"));

  document.head.insertAdjacentHTML("beforeend", `<style>
  .sd { display:grid; grid-template-columns:minmax(0, 1.25fr) minmax(0, 1fr); gap:0 44px; } .sd > * { min-width:0; } .sd .wide { grid-column:1 / -1; }
  .sd section { padding:22px 0; border-top:1px solid var(--line); } .sd > div > section:first-child { border-top:0; padding-top:6px; }
  .sd h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .sd h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:20px 0 4px; }
  .sd .dim { color:var(--dim); font-size:14px; line-height:1.5; margin:0 0 10px; } .sd a { color:inherit; text-decoration-color:var(--line); text-underline-offset:3px; } .sd .dim a { color:var(--link); }
  .sd ul { list-style:none; margin:0; padding:0; } .sd li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .sd li:first-child { border-top:0; }
  .sd li b { font:600 17px/1.3 var(--serif); } .sd li p a { text-decoration-color:currentColor; } .sd li b a { text-decoration:none; } .sd li b a:hover { text-decoration:underline; } .sd li span, .sd li p { color:var(--dim); font-size:14px; line-height:1.45; margin:0; }
  .sd-pick { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .sd-pick button, .sd .more { display:inline-flex; align-items:center; min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; }
  .sd-pick button[aria-pressed=true] { background:var(--accent); border-color:var(--accent); color:var(--bg); }
  .sd .g { display:grid; grid-template-columns:74px minmax(0, 1fr); gap:4px 14px; } .sd .g .w { font-variant-numeric:tabular-nums; font-size:14px; line-height:22px; } .sd .g .w b { display:block; font:600 14px/22px var(--sans); color:var(--accent); }
  .sd .g .t { display:flex; justify-content:space-between; gap:10px; font:600 17px/1.35 var(--serif); color:var(--text); } .sd .g .t i { font:500 13px/22px var(--sans); color:var(--dim); } .sd .g .t em { font-style:normal; font-variant-numeric:tabular-nums; } .sd .g .lost { color:var(--dim); font-weight:500; }
  .sd .g p { margin-top:3px; } .sd .g p b { font:600 14px/1.45 var(--sans); color:var(--text); }
  .sd-odds { display:grid; gap:14px; } .sd-card { border:1px solid var(--line); border-radius:var(--r); background:var(--panel); padding:14px 18px; } .sd-card label { display:block; font:600 12px/1.4 var(--sans); color:var(--dim); } .sd-card select { min-height:40px; max-width:100%; font:600 17px var(--serif); color:var(--text); background:var(--panel); border:1px solid var(--line); border-radius:8px; padding:0 8px; margin-top:4px; }
  .sd-card .big { font:700 34px/1.1 var(--serif); margin:12px 0 2px; font-variant-numeric:tabular-nums; } .sd-card .big small { font:400 14px/1.4 var(--sans); display:inline-block; color:var(--dim); } .sd-card p { font-size:14px; line-height:1.5; margin:8px 0 0; } .sd-bar { height:8px; margin:8px 0; border-radius:999px; background:var(--sunk); overflow:hidden; } .sd-bar i { display:block; height:100%; background:var(--accent); }
  .sd .yr { color:var(--accent) !important; font:700 17px/1.3 var(--serif) !important; margin-right:4px; }
  .sd-kids { display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:0 32px; } .sd-kids li { border-top:1px solid var(--line) !important; }
  .sd button:focus-visible, .sd a:focus-visible, .sd select:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (max-width:900px) { .sd { display:block; } .sd > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } .sd-kids { display:block; } }
  </style>`);

  let DAY = "", TEAM = "steelers", KIDS = null, load = null, ODDS = {}, WHO = {nfl: "PIT", nhl: "PIT"}, OPEN = {}, timer = 0;
  const GAMES = {};   // day -> {list, at, missing}

  // ---- what's on
  const LEAGUES = [["nfl", "NFL", "football/nfl", ""], ["nhl", "NHL", "hockey/nhl", ""], ["cfb", "College football", "football/college-football", "&groups=80&limit=300"], ["nba", "NBA", "basketball/nba", ""],
    ["cbb", "College basketball", "basketball/mens-college-basketball", "&groups=50&limit=300"], ["mlb", "Baseball", "baseball/mlb", ""], ["usl", "USL Championship", "soccer/usa.usl.1", ""]];
  const MINE = {nfl: ["Pittsburgh Steelers"], nhl: ["Pittsburgh Penguins"], mlb: ["Pittsburgh Pirates"], cfb: ["Pittsburgh Panthers", "Penn State Nittany Lions"], cbb: ["Pittsburgh Panthers", "Penn State Nittany Lions"], usl: ["Pittsburgh Riverhounds SC", "Pittsburgh Riverhounds"]};
  const isMine = (sp, name) => (MINE[sp] || []).includes(name);
  // One ESPN event, boiled down. Channels: the national ones, plus the local one when it's your team.
  function game(sp, e) {
    const c = e.competitions[0], side = w => { const x = c.competitors.find(t => t.homeAway === w), r = x.curatedRank?.current; return {n: x.team.displayName, s: x.score, win: !!x.winner, r: r > 0 && r < 26 ? r : 0, rec: x.records?.[0]?.summary || ""}; };
    const h = side("home"), a = side("away"), tv = {national: [], home: [], away: []};
    (c.broadcasts || []).forEach(b => (tv[b.market] || (tv[b.market] = [])).push(...(b.names || [])));
    const mine = isMine(sp, h.n) ? "home" : isMine(sp, a.n) ? "away" : "", ch = [...tv.national, ...(mine ? tv[mine] : [])];
    return {sp, id: String(e.id), t: +new Date(e.date), h, a, mine: !!mine, nat: tv.national.some(n => !/\+|network/i.test(n)), tv: [...new Set(ch.length ? ch : [...tv.home, ...tv.away])], st: e.status.type.state, why: e.status.type.shortDetail || "", tbd: e.status.type.shortDetail === "TBD" || c.timeValid === false, u: (e.links || [])[0]?.href || ""};
  }
  async function loadDay(day) {
    const old = GAMES[day];
    const all = await Promise.all(LEAGUES.map(async ([sp, name, path, more]) => {
      try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard?dates=${day.replace(/-/g, "")}${more}`); if (!r.ok) throw 0; return {sp, list: (await r.json()).events.map(e => { try { return game(sp, e); } catch (x) { return null; } }).filter(Boolean)}; }
      catch (e) { return {sp, name, list: old ? old.list.filter(g => g.sp === sp) : [], bad: 1}; }
    }));
    return GAMES[day] = {list: all.flatMap(x => x.list), at: Date.now(), missing: all.filter(x => x.bad).map(x => x.name)};
  }
  // A big college night has 60 games: show yours, the ranked and the ones on national TV first.
  const headliner = g => g.mine || !["cbb", "cfb"].includes(g.sp) || g.h.r || g.a.r || g.nat;
  const order = {in: 0, pre: 1, post: 2};
  const sorted = l => [...l].sort((x, y) => order[x.st] - order[y.st] || x.t - y.t);
  function gameLI(g) {
    const f = LG()[g.sp + ":" + g.id], clock = g.tbd ? "Time TBD" : new Date(g.t).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"});
    const when = g.st === "in" ? `<b>Live</b>${esc(g.why)}` : g.st === "post" ? esc(g.why) : /postponed|canceled/i.test(g.why) ? esc(g.why) : clock;
    const row = x => `<span class="t${g.st === "post" && !x.win ? " lost" : ""}"><span style="font:inherit;color:inherit">${x.r ? `<i>${x.r}</i> ` : ""}${esc(shortTeam(x.n, g.sp))} ${g.st === "pre" && x.rec ? `<i>${esc(x.rec)}</i>` : ""}</span>${g.st === "pre" ? "" : `<em>${esc(String(x.s ?? ""))}</em>`}</span>`;
    const said = f && (() => { const p = fav(f), r = x => g.sp === "nhl" ? x.toFixed(1) : Math.round(x), hi = p.home ? f.hs : f.as, lo = p.home ? f.as : f.hs; return `Ledger: <b>${esc(p.name)} ${p.pct}%</b>${hi > lo ? `, ${r(hi)} to ${r(lo)}` : ""}`; })();
    const notes = [g.st === "post" ? "" : g.tv.slice(0, 3).map(esc).join(", "), said ? ext((DATA.ledger.base || "") + f.url, said) : ""].filter(Boolean).join(" · ");
    return `<li class="g"><span class="w">${when}</span><div>${row(g.a)}${row(g.h)}${notes ? `<p>${notes}</p>` : ""}</div></li>`;
  }
  function gamesHTML() {
    const d = GAMES[DAY], days = [0, 1, 2, 3, 4, 5, 6].map(plus);
    let body = `<p class="dim" role="status">Checking the schedules…</p>`;
    if (d) {
      const mine = sorted(d.list.filter(g => g.mine));
      const part = LEAGUES.map(([sp, name]) => {
        const all = sorted(d.list.filter(g => g.sp === sp && !g.mine)), main = all.filter(headliner), some = main.length ? main : all, max = OPEN["g" + sp] ? 999 : 8;
        const show = OPEN["g" + sp] ? all : some.slice(0, max);
        return all.length ? `<h3>${name}</h3><ul>${show.map(gameLI).join("")}</ul>${all.length > show.length ? `<button class="more" data-sd-all="g${sp}">Show all ${all.length}</button>` : ""}` : "";
      }).join("");
      body = (mine.length ? `<h3>Your teams</h3><ul>${mine.map(gameLI).join("")}</ul>` : "") + part || `<p class="dim">${d.missing.length ? "Couldn't reach the schedules. Try again in a minute." : "No games."}</p>`;
      if (d.missing.length && d.list.length) body += `<p class="dim">Couldn't load ${esc(d.missing.join(", "))} just now.</p>`;
    }
    return `<section id="sdGames"><span class="kicker">What's on</span><h2>${DAY === plus(0) ? new Date().getHours() < 17 ? "Every game today" : "Every game tonight" : "Every game, " + at(DAY).toLocaleDateString("en-US", {weekday: "long"})}</h2>
      <div class="sd-pick" role="group" aria-label="Day">${days.map(x => `<button data-sd-day="${x}" aria-pressed="${x === DAY}">${dayName(x)}</button>`).join("")}</div>${body}
      <p class="dim" style="margin-top:14px">Times are in your time zone. Schedules, scores and channels from ESPN. "Ledger" is the Diamond Ledger model's forecast, not a person's pick and not betting advice. It covers the next four days.</p></section>`;
  }
  async function showDay(day) {
    clearTimeout(timer);
    const d = GAMES[day];
    if (!d || Date.now() - d.at > 45e3) { await loadDay(day); if (day !== DAY || !$1("#sdGames")) return; paint(); }
    // Scores refresh each minute, only while games are on and you're looking.
    const near = GAMES[day].list.some(g => g.st === "in" || g.st === "pre" && g.t - Date.now() < 6e4);
    if (near && day === DAY) timer = setTimeout(() => $1("#sdGames") && !document.hidden ? showDay(day) : clearTimeout(timer), 6e4);
  }
  function paint() {
    const el = $1("#sdGames"); if (!el) return;
    const f = document.activeElement?.closest?.("#sdGames [data-sd-day], #sdGames a"), key = f?.dataset.sdDay, href = !key && f?.href;
    el.outerHTML = gamesHTML();
    (key ? $1(`[data-sd-day="${key}"]`) : href && [...document.querySelectorAll("#sdGames a")].find(a => a.href === href))?.focus({preventScroll: true});
  }

  // ---- the playoff math, by the Ledger's own simulators, off the main thread
  const pct = x => x > 0.995 ? ">99%" : x < 0.005 ? "<1%" : Math.round(x * 100) + "%";
  function run(sp) {
    const base = DATA.ledger?.base; if (!base || ODDS[sp]) return;
    ODDS[sp] = {wait: 1};
    const done = r => { ODDS[sp] = r; const el = $1("#sdOdds"); if (el && !el.contains(document.activeElement)) el.outerHTML = oddsHTML(); };
    const [js, name, file] = sp === "nfl" ? ["playoff-sim.js", "PlayoffSim", "nfl-playoffs.json"] : ["league-sim.js", "LeagueSim", "nhl-playoffs.json"];
    try {
      const url = URL.createObjectURL(new Blob([`importScripts(${JSON.stringify(base + js)}); fetch(${JSON.stringify(base + "data/" + file)}).then(r => r.json()).then(d => { const r = ${name}.simulate(d, {n: 2000}), c = ${name}.current(d); postMessage({teams: r.teams, record: c.record, seeds: c.seeds, info: d.teams, at: d.generated_at, left: d.games.filter(g => !g.final).length}); }).catch(e => postMessage({bad: 1}));`], {type: "text/javascript"}));
      const w = new Worker(url), quit = setTimeout(() => { w.terminate(); done({bad: 1}); }, 3e4);
      const end = r => { clearTimeout(quit); w.terminate(); URL.revokeObjectURL(url); done(r); };
      w.onmessage = e => end(e.data); w.onerror = () => end({bad: 1});
    } catch (e) { done({bad: 1}); }
  }
  // What a team needs, in plain words.
  function needs(sp, o, abbr) {
    const T = o.teams.find(t => t.abbr === abbr), nm = a => { const i = o.info.find(t => t.abbr === a); return i ? i.short || i.name : a; }, r = o.record.find(x => x.abbr === abbr);
    if (!T || !r) return null;
    const spot = Object.entries(o.seeds).map(([c, l]) => [c, l.indexOf(abbr) + 1]).find(x => x[1]);
    const rec = sp === "nhl" ? `${r.w}-${r.l}-${r.otl}, ${r.pts} points` : `${r.w}-${r.l}${r.t ? "-" + r.t : ""}`;
    const lines = [`${rec}. If the season ended now, they'd be ${spot ? `in, ${sp === "nhl" ? "holding a playoff spot" : "as the " + spot[0] + "'s No. " + spot[1] + " seed"}` : "out"}.`];
    const n = T.next;
    if (n && T.playoff > 0.001 && T.playoff < 0.999) lines.push(`Next, ${n.home ? "against" : "at"} the ${nm(n.opponent)}: a win makes it <b>${pct(n.win)}</b>, a loss <b>${pct(n.lose)}</b>.`);
    if (T.rootFor && T.rootFor.swing >= 0.02) lines.push(`The other game to watch: root for the ${nm(T.rootFor.team)} over the ${nm(T.rootFor.over)}.`);
    return {p: T.playoff, div: T.division, lines};
  }
  function oddsHTML() {
    const cards = [["nfl", "NFL"], ["nhl", "NHL"]].map(([sp, name]) => {
      const o = ODDS[sp];
      if (!o || o.wait) return `<div class="sd-card"><p class="dim" role="status">Playing out the rest of the ${name} season…</p></div>`;
      if (o.bad || !o.left) return "";
      const x = needs(sp, o, WHO[sp]); if (!x) return "";
      return `<div class="sd-card"><label>${name} team<br><select data-sd-who="${sp}">${[...o.info].sort((a, b) => (a.short || a.name).localeCompare(b.short || b.name)).map(t => `<option value="${esc(t.abbr)}"${t.abbr === WHO[sp] ? " selected" : ""}>${esc(t.short || t.name)}</option>`).join("")}</select></label>
        <div class="big">${pct(x.p)} <small>to make the playoffs${x.div >= 0.005 ? `, ${pct(x.div)} to win the division` : ""}</small></div><div class="sd-bar" aria-hidden="true"><i style="width:${Math.round(x.p * 100)}%"></i></div>${x.lines.map(l => `<p>${l}</p>`).join("")}</div>`;
    }).join("");
    return `<section id="sdOdds"${cards ? "" : " hidden"}><span class="kicker">The playoff math</span><h2>What they need</h2><div class="sd-odds">${cards}</div>
      <p class="dim" style="margin-top:12px">The Diamond Ledger model plays out every game left 2,000 times. These are estimates, not clinching math. ${ext((DATA.ledger?.base || "") + "playoffs.html", "The full picture")}</p></section>`;
  }

  // ---- this day in black and gold
  const get = () => load || (load = fetch("data/sports.json?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => KIDS = j).catch(() => { load = null; return null; }));
  const TEAMS = {s: "Steelers", p: "Penguins", b: "Pirates", t: "Pitt", n: "Penn State", r: "Riverhounds"};
  const NFL = {ARI: "Cardinals", ATL: "Falcons", BAL: "Ravens", BUF: "Bills", CAR: "Panthers", CHI: "Bears", CIN: "Bengals", CLE: "Browns", DAL: "Cowboys", DEN: "Broncos", DET: "Lions", GB: "Packers", HOU: "Texans", IND: "Colts", JAX: "Jaguars", KC: "Chiefs", LA: "Rams", STL: "Rams", LAC: "Chargers", SD: "Chargers", LV: "Raiders", OAK: "Raiders", MIA: "Dolphins", MIN: "Vikings", NE: "Patriots", NO: "Saints", NYG: "Giants", NYJ: "Jets", PHI: "Eagles", SEA: "Seahawks", SF: "49ers", TB: "Buccaneers", TEN: "Titans", WAS: "Washington"};
  const NHLN = {ARI: "Coyotes", UTA: "Utah"};
  // The few old games worth a line: playoffs, then blowouts. Rows are [year, opponent, us, them, home, playoff?].
  const best = (rows, n, big) => rows.filter(g => g[5] || g[2] - g[3] >= big).sort((a, b) => !!b[5] - !!a[5] || (b[2] - b[3]) - (a[2] - a[3])).slice(0, n).sort((a, b) => a[0] - b[0]);
  function tally(rows) { const w = rows.filter(g => g[2] > g[3]).length, l = rows.filter(g => g[2] < g[3]).length, t = rows.length - w - l; return `${w}-${l}${t ? "-" + t : ""}`; }
  function dayHTML() {
    const key = plus(0).slice(5), d = KIDS.days?.[key]; if (!d) return "";
    const long = at(plus(0)).toLocaleDateString("en-US", {month: "long", day: "numeric"});
    const mo = m => `<li><p><span class="yr">${m[0].slice(0, 4)}</span> ${esc(m[2])} ${m[3] ? ext(wiki(m[3]), "More") : ""}</p></li>`;
    const old = (rows, names) => ([y, o, us, them, home, po]) => `<li><p><span class="yr">${y}</span> ${names} ${us > them ? "beat" : us < them ? "lost to" : "tied"} the ${esc(NFL[o] || NHLN[o] || o)} ${home ? "at home" : "on the road"}, ${Math.max(us, them)}-${Math.min(us, them)}${po ? ", in the playoffs" : ""}.</p></li>`;
    const has = new Set((d.m || []).map(m => m[1] + m[0].slice(0, 4))), s = (d.s || []).filter(g => !has.has("s" + g[0])), p = (d.p || []).filter(g => !has.has("p" + g[0]));
    const li = [...(d.m || []).map(mo), ...best(s, 3, 14).map(old(s, "The Steelers")), ...best(p, 3, 4).map(old(p, "The Penguins"))];
    const sum = [d.s?.length > 1 ? `The Steelers are ${tally(d.s)} on ${long} since 1999.` : "", d.p?.length > 1 ? `The Penguins are ${tally(d.p)}${KIDS.seasons > 55 ? " all time" : ` in the ${KIDS.seasons} seasons loaded so far`}.` : ""].filter(Boolean).join(" ");
    const nx = (KIDS.next || []).filter(m => m[0].slice(5) !== key).slice(0, li.length > 2 ? 1 : 2);
    const up = nx.map(m => `<li><p><b>${at("2024-" + m[0].slice(5)).toLocaleDateString("en-US", {month: "long", day: "numeric"})}:</b> <span class="yr">${m[0].slice(0, 4)}</span> ${esc(m[2])} ${m[3] ? ext(wiki(m[3]), "More") : ""}</p></li>`).join("");
    return `<section><span class="kicker">${long}</span><h2>This day in black and gold</h2>${li.length ? `<ul>${li.join("")}</ul>` : `<p class="dim">A quiet date in Pittsburgh sports history.</p>`}${sum ? `<p class="dim" style="margin-top:8px">${sum}</p>` : ""}
      ${up ? `<h3>Coming up</h3><ul>${up}</ul>` : ""}<p class="dim" style="margin-top:12px">Moments were written by Claude from the record; scores come from nflverse and the NHL.</p></section>`;
  }

  // ---- the future
  const kid = p => `<li><b>${ext(p.u, esc(p.n))}</b> <span>${esc([p.pos, p.age].filter(Boolean).join(", "))}</span><p>${[p.at, p.how].filter(Boolean).map(esc).join(" · ")}</p>${p.line ? `<p style="color:var(--text)">${esc(p.line)}</p>` : ""}${p.end ? `<p>Signed through the ${p.end} season</p>` : ""}${(p.h || []).slice(0, 1).map(h => `<p>${ext(h[1], esc(h[0]))} (${esc(h[2])}, ${ago(h[3])} ago)</p>`).join("")}</li>`;
  function futureHTML() {
    const T = KIDS.teams || {}, have = ["steelers", "penguins", "pirates"].filter(t => T[t]?.items.length); if (!have.length) return "";
    if (!have.includes(TEAM)) TEAM = have[0];
    const cap = t => t[0].toUpperCase() + t.slice(1), all = T[TEAM].items, k = "k" + TEAM;
    const block = (title, l, max) => l.length ? `<h3>${title}</h3><ul class="sd-kids">${(OPEN[k + title] ? l : l.slice(0, max)).map(kid).join("")}</ul>${l.length > max && !OPEN[k + title] ? `<button class="more" data-sd-all="${esc(k + title)}">Show all ${l.length}</button>` : ""}` : "";
    const rule = {steelers: "Listed in draft order. Drafted rookies sign for four seasons, and first-rounders have a team option for a fifth. Numbers from ESPN.",
      penguins: "Everyone 24 and under. Ordered by a simple rule: points for the league he's in, how young he is, and how high he was picked. Not a scout's opinion. Numbers from the NHL.",
      pirates: "\"Already here\" means rookies and anyone 24 and under. Ordered by a simple rule: how young he is for his level, how he's played, and how high he was picked. Not a scout's opinion. Numbers from MLB."}[TEAM];
    const split = TEAM === "steelers" ? block("Rookies", all.filter(p => p.at === "Rookie"), 9) + block("Second year", all.filter(p => p.at !== "Rookie"), 6) : block("Already here", all.filter(p => p.here), 6) + block("On the way", all.filter(p => !p.here), 9);
    return `<section class="wide" id="sdKids"><span class="kicker">The future</span><h2>Names to keep an eye on</h2><div class="sd-pick" role="group" aria-label="Team">${have.map(t => `<button data-sd-team="${t}" aria-pressed="${t === TEAM}">${cap(t)}</button>`).join("")}</div>${split}<p class="dim" style="margin-top:14px">${rule}</p></section>`;
  }

  function draw() {
    const l = $1("#list"); if (!l) return;
    if (!DAY || DAY < plus(0)) DAY = plus(0);
    l.innerHTML = `<header class="mast"><span class="kicker">Black and gold first</span><h1>Sports Desk</h1><p class="tag">What's on, what they need, what happened today, and who's next</p></header>
      <div class="sd"><div>${gamesHTML()}</div><div>${oddsHTML()}${KIDS ? dayHTML() : ""}</div>${KIDS ? futureHTML() : ""}</div>`;
    showDay(DAY); run("nfl"); run("nhl");
  }
  function open() {
    if ($1("#list .sd")?.contains(document.activeElement)) return;   // don't redraw under someone using it
    draw();
    if (!KIDS) get().then(j => j && $1("#view").value === "sports" && $1("#list .sd") && draw());
  }
  document.addEventListener("click", e => {
    const q = s => e.target.closest(".sd " + s); let x;
    if (x = q("[data-sd-day]")) { DAY = x.dataset.sdDay; paint(); showDay(DAY); }
    else if (x = q("[data-sd-team]")) { TEAM = x.dataset.sdTeam; $1("#sdKids").outerHTML = futureHTML(); $1(`[data-sd-team="${TEAM}"]`).focus({preventScroll: true}); }
    else if (x = q("[data-sd-all]")) { OPEN[x.dataset.sdAll] = 1; x.dataset.sdAll[0] === "g" ? paint() : $1("#sdKids").outerHTML = futureHTML(); }
  });
  document.addEventListener("change", e => { const x = e.target.closest("[data-sd-who]"); if (x) { WHO[x.dataset.sdWho] = x.value; $1("#sdOdds").outerHTML = oddsHTML(); $1(`[data-sd-who="${x.dataset.sdWho}"]`).focus({preventScroll: true}); } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && $1("#sdGames")) showDay(DAY); });
  window.sports = {open, _t: {game, headliner, sorted, needs, best, tally, pct}};
})();
