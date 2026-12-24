// The Kitchen Table, loaded only when its tab is opened: what things cost here and in the cities next door, b's own
// price notes, the week's economic reports, scams, the garden, the trout truck and a ten-minute workout.
// Data is data/kitchen.json (made by kitchen.py) and almanac.json. Shares the page's globals (DATA, VERSION, esc, toast).
// Your prices are fpState.basket and your workouts fpState.moves, so Sync carries both.
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0"), DAY = 864e5;
  const ext = (u, t) => /^https?:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  const ymd = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), at = s => new Date(s + "T12:00");
  const date = (s, o = {month: "short", day: "numeric"}) => at(s).toLocaleDateString("en-US", o), full = {weekday: "long", month: "long", day: "numeric"};
  const away = s => Math.round((at(s) - at(ymd())) / DAY), usd = (n, d = 2) => "$" + n.toLocaleString("en-US", {minimumFractionDigits: d, maximumFractionDigits: d});
  const near = s => { const n = away(s); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? date(s, {weekday: "long"}) : date(s, {weekday: "short", month: "short", day: "numeric"}); };
  const pct = (now, was) => was ? Math.round((now / was - 1) * 100) : null;
  const moved = (now, was, than) => { const p = pct(now, was); return p === null ? "" : p === 0 ? `same as ${than}` : `${p > 0 ? "up" : "down"} ${Math.abs(p)}% from ${than}`; };

  document.head.insertAdjacentHTML("beforeend", `<style>
  .kt { display:grid; grid-template-columns:minmax(0, 1.2fr) minmax(0, 1fr); gap:0 44px; } .kt > * { min-width:0; }
  .kt section { padding:22px 0; border-top:1px solid var(--line); } .kt > div > section:first-child { border-top:0; padding-top:6px; }
  .kt h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .kt h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:20px 0 4px; }
  .kt p { font-size:16px; line-height:1.5; margin:0 0 10px; } .kt .dim { color:var(--dim); font-size:14px; } .kt a { color:inherit; text-underline-offset:3px; } .kt .dim a { color:var(--link); }
  .kt ul { list-style:none; margin:0; padding:0; } .kt li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .kt li:first-child { border-top:0; }
  .kt li b { font:600 17px/1.3 var(--serif); } .kt li span, .kt li p { color:var(--dim); font-size:14px; line-height:1.45; margin:0; } .kt li .do { color:var(--text); margin-top:4px; }
  .kt table { width:100%; border-collapse:collapse; margin:10px 0; font-variant-numeric:tabular-nums; } .kt th { font:600 12px/1.3 var(--sans); color:var(--dim); text-align:right; padding:6px 0 6px 8px; vertical-align:bottom; } .kt td { padding:9px 0 9px 8px; border-top:1px solid var(--line); text-align:right; font-size:15px; vertical-align:top; }
  .kt th:first-child, .kt td:first-child { text-align:left; padding-left:0; } .kt td small { display:block; color:var(--dim); font-size:12px; } .kt tr.us td { font-weight:700; } .kt tr.us td:first-child { color:var(--accent); } .kt tr.us small { font-weight:400; }
  .kt form { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:12px 0; } .kt label { font-size:12px; color:var(--dim); display:block; } .kt label[hidden] { display:none; } .kt input, .kt select { width:100%; box-sizing:border-box; min-height:40px; margin-top:4px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:16px var(--sans); }
  .kt .go, .kt .more, .kt .x { display:inline-flex; align-items:center; justify-content:center; min-height:40px; padding:0 16px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; } .kt .go { background:var(--accent); border-color:var(--accent); color:var(--bg); } .kt form .go { align-self:end; }
  .kt .row1 { display:flex; justify-content:space-between; gap:10px; align-items:center; } .kt .x { min-width:40px; padding:0 10px; border-color:transparent; background:none; color:var(--dim); }
  .kt details { margin-top:8px; } .kt summary { min-height:40px; display:flex; align-items:center; cursor:pointer; color:var(--link); font-size:14px; }
  .kt-say { font:italic 17px/1.45 var(--serif) !important; color:var(--text) !important; margin:4px 0 !important; }
  .kt-run { background:var(--sunk); border-radius:var(--r); padding:18px; text-align:center; margin:10px 0; } .kt-run b { display:block; font:700 27px/1.2 var(--serif); } .kt-sec { font:700 64px/1.1 var(--serif); font-variant-numeric:tabular-nums; margin:6px 0; } .kt-btns { display:flex; flex-wrap:wrap; gap:8px; } .kt-run .kt-btns { justify-content:center; }
  .kt button:focus-visible, .kt a:focus-visible, .kt input:focus-visible, .kt select:focus-visible, .kt summary:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (max-width:900px) { .kt { display:block; } .kt > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } }
  </style>`);

  let K = null, A = null, load = null, COLD = null, RUN = null, ALL = {};
  const get = () => load || (load = Promise.all([fetch("data/kitchen.json?v=" + Math.floor(DATA.fetched_at || 0)), fetch("almanac.json?v=" + VERSION)]).then(r => { if (r.some(x => !x.ok)) throw 0; return Promise.all(r.map(x => x.json())); }).then(j => [K, A] = j).catch(() => { load = null; return null; }));

  // Kept in this browser's fpState, like the taste trainer: st() reads it, put() changes one entry.
  const st = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  function put(sec, k, v) { const s = st(); s[sec] = {...s[sec], [k]: {...v, t: Date.now()}}; s.updated = Date.now(); try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); } }

  // ---- your own prices
  const THINGS = [["eggs", "Eggs, a dozen"], ["milk", "Milk, a gallon"], ["bread", "Bread, a loaf"], ["beef", "Ground beef, a pound"], ["coffee", "Coffee, a bag"], ["draft", "Draft beer, a pint"], ["case", "Beer, a 12-pack"], ["wings", "Wings, ten"], ["fish", "Fish sandwich"], ["pizza", "Pizza, a large"], ["latte", "Coffee out"], ["burger", "Burger and fries"], ["gas", "Gas, a gallon"], ["movie", "Movie ticket"]];
  const nameOf = i => (THINGS.find(t => t[0] === i) || [])[1] || i;
  const notes = () => Object.entries(st().basket || {}).filter(([, v]) => !v.off).map(([id, v]) => ({id, ...v})).sort((a, b) => b.d.localeCompare(a.d) || b.t - a.t);
  // Our own index: for each thing with a price here at least 30 days apart, newest over oldest, averaged. Needs three things.
  function index(l, city = "Pittsburgh") {
    const by = {}; l.filter(x => x.c === city).forEach(x => (by[x.i] = by[x.i] || []).push(x));
    const r = Object.values(by).map(v => v.sort((a, b) => a.d.localeCompare(b.d))).filter(v => at(v[v.length - 1].d) - at(v[0].d) >= 30 * DAY).map(v => ({r: v[v.length - 1].p / v[0].p, d: v[0].d}));
    return r.length < 3 ? null : {pct: Math.round((Math.exp(r.reduce((a, b) => a + Math.log(b.r), 0) / r.length) - 1) * 1000) / 10, n: r.length, since: r.map(x => x.d).sort()[0]};
  }
  function mineHTML() {
    const l = notes(), ix = index(l), cities = K.cities.map(c => c[0]), last = {};
    l.forEach(x => { last[x.i] = last[x.i] || {}; last[x.i][x.c] = last[x.i][x.c] || x; });
    const cmp = Object.entries(last).filter(([, v]) => Object.keys(v).length > 1);
    return `<section id="ktMine"><span class="kicker">Your Pittsburgh basket</span><h2>Write down what you paid</h2><p class="dim">The government stopped publishing Pittsburgh's own price index after 2017, so this is your record. Note a price when you see one, here or on the road, and the page works out what's really going up.</p>
      ${ix ? `<p>Your prices are <b>${ix.pct > 0 ? "up" : ix.pct < 0 ? "down" : "flat, at"} ${Math.abs(ix.pct)}%</b> since ${date(ix.since, {month: "long", year: "numeric"})}, across ${ix.n} things you've noted more than once.</p>` : ""}
      <form data-kt-add><label>What<select name="i">${THINGS.map(t => `<option value="${t[0]}">${t[1]}</option>`).join("")}<option value="">Something else…</option></select></label><label>Price<input name="p" inputmode="decimal" autocomplete="off" placeholder="3.49" required></label>
      <label data-kt-other hidden>Name it<input name="o" maxlength="40" autocomplete="off"></label><label>City<select name="c">${cities.map(c => `<option>${esc(c)}</option>`).join("")}</select></label><label>Where, if you like<input name="w" maxlength="40" autocomplete="off" placeholder="Giant Eagle"></label><button class="go">Save price</button></form>
      ${cmp.length ? `<h3>Here and there</h3><ul>${cmp.map(([i, v]) => `<li><b>${esc(nameOf(i))}</b><p>${Object.values(v).sort((a, b) => a.p - b.p).map(x => `${esc(x.c)} ${usd(x.p)}`).join(" · ")}</p></li>`).join("")}</ul>` : ""}
      ${l.length ? `<details${ALL.mine ? " open" : ""} data-kt-list><summary>Everything you've noted (${l.length})</summary><ul>${l.map(x => `<li class="row1"><div><b>${esc(nameOf(x.i))}</b> <span>${usd(x.p)}, ${esc(x.w ? x.w + ", " : "")}${esc(x.c)}, ${date(x.d)}</span></div><button class="x" data-kt-del="${esc(x.id)}" aria-label="Remove ${esc(nameOf(x.i))}, ${usd(x.p)}">✕</button></li>`).join("")}</ul></details>` : ""}</section>`;
  }

  // ---- gas, rent and groceries
  function pricesHTML() {
    const g = K.gas?.items || {}, r = K.rent?.items || {}, pa = K.parity?.items || {}, has = K.cities.map(c => c[0]).filter(c => g[c] || r[c]), pg = g.Pittsburgh, rp = r.Pittsburgh;
    const rows = l => l.map(c => `<tr${c === "Pittsburgh" ? ' class="us"' : ""}><td>${esc(c)}</td><td>${g[c] ? usd(g[c].p) + `<small>${moved(g[c].p, g[c].y, "last year").replace(" from last year", "")}</small>` : "–"}</td><td>${r[c] ? usd(r[c].p, 0) + `<small>${moved(r[c].p, r[c].y, "last year").replace(" from last year", "")}</small>` : "–"}</td><td>${pa[c] ? pa[c].goods < 99.5 ? `${Math.round(100 - pa[c].goods)}% under` : pa[c].goods > 100.5 ? `${Math.round(pa[c].goods - 100)}% over` : "average" : "–"}</td></tr>`).join("");
    const town = K.cities.filter(c => c[1]).map(c => c[0]), p = K.prices?.items || [], h = K.gas?.h?.Pittsburgh || [], low = h.length > 30 ? h.reduce((a, b) => b[1] < a[1] ? b : a) : null;
    return `<section><span class="kicker">What it costs here</span><h2>${pg ? `Gas is ${usd(pg.p)} in Pittsburgh` : "Prices, city by city"}</h2>
      ${pg ? `<p>That's ${[moved(pg.p, pg.w, "last week"), moved(pg.p, pg.m, "last month"), moved(pg.p, pg.y, "last year")].filter(Boolean).join(", ")}.${low ? ` The lowest since we started keeping track was ${usd(low[1])} on ${date(low[0])}.` : ""}</p>` : ""}${rp ? `<p>A typical new lease is <b>${usd(rp.p, 0)}</b> a month, ${moved(rp.p, rp.y, "last year")}${rp.f ? ` and ${moved(rp.p, rp.f, "five years ago")}` : ""}.</p>` : ""}
      ${has.length ? `<table><thead><tr><th scope="col">City</th><th scope="col">Gas</th><th scope="col">Rent</th><th scope="col">Goods vs. US</th></tr></thead><tbody>${rows(has.filter(c => !town.includes(c)))}</tbody></table><h3>College towns</h3><table><thead><tr><th scope="col">Town</th><th scope="col">Gas</th><th scope="col">Rent</th><th scope="col">Goods vs. US</th></tr></thead><tbody>${rows(has.filter(c => town.includes(c)))}</tbody></table><p class="dim">Small print shows the change in a year. Student housing pushes college-town rents around, so compare gas and goods there. Athens is the one in Ohio.</p>` : ""}
      ${p.length ? `<h3>At the store, across the country</h3><table><thead><tr><th scope="col">Average price</th><th scope="col">${at(p[0].m + "-01").toLocaleDateString("en-US", {month: "long"})}</th><th scope="col">In a year</th></tr></thead><tbody>${(ALL.food ? p : p.slice(0, 5)).map(x => `<tr><td>${esc(x.n)}<small>${esc(x.per)}</small></td><td>${usd(x.p)}</td><td>${x.y ? (pct(x.p, x.y) > 0 ? "up " : pct(x.p, x.y) < 0 ? "down " : "") + Math.abs(pct(x.p, x.y)) + "%" : "–"}</td></tr>`).join("")}</tbody></table>${p.length > 5 && !ALL.food ? `<button class="more" data-kt-all="food">Show all ${p.length}</button>` : ""}` : ""}
      <p class="dim" style="margin-top:10px">Gas from ${ext("https://gasprices.aaa.com/?state=PA", "AAA")}${K.gas ? `, ${date(K.gas.day)}` : ""}. Rent from ${ext("https://www.zillow.com/research/data/", "Zillow")}${K.rent ? `, ${at(K.rent.month + "-15").toLocaleDateString("en-US", {month: "long"})}` : ""}. Groceries from ${ext("https://www.bls.gov/cpi/data.htm", "the Bureau of Labor Statistics")}, which has no Pittsburgh numbers. Goods from ${ext("https://fred.stlouisfed.org/series/RPPGOOD38300", "the Bureau of Economic Analysis")}, ${esc(pa.Pittsburgh?.year || "")}.</p></section>`;
  }

  // ---- economic reports
  function econ(day = ymd()) { return A.econ.flatMap(e => e.d.map(d => ({...e, day: A.year + "-" + d}))).filter(e => e.day >= day).sort((a, b) => a.day.localeCompare(b.day) || a.t.length - b.t.length); }
  function econHTML() {
    const l = econ(), soon = l.filter(e => away(e.day) <= 7), show = soon.length ? soon : l.slice(0, 3), c = K.prices || {}, mon = m => at(m + "-15").toLocaleDateString("en-US", {month: "long"});
    const last = {cpi: c.cpi && `Last time: prices were up ${c.cpi[0]}% in the year to ${mon(c.cpi[1])}.`, jobs: c.jobless && `Last time: ${c.jobless[0]}% unemployment in ${mon(c.jobless[1])}.`};
    if (!l.length) return "";
    return `<section><span class="kicker">Numbers to watch</span><h2>${soon.length ? "This week's big reports" : "A quiet week for reports"}</h2>${soon.length ? "" : `<p class="dim">Nothing big is due in the next seven days. Here's what comes next.</p>`}<ul>${show.map(e => `<li><b>${ext(e.u, esc(e.n))}</b> <span>${near(e.day)}, ${esc(e.t)}</span><p>${esc(e.x)}</p><p class="do">Why care: ${esc(e.w)}</p>${last[e.id] ? `<p>${last[e.id]}</p>` : ""}</li>`).join("")}</ul></section>`;
  }

  // ---- scams: the alert is the agency's, the "how it opens" lines are ours, matched by subject
  const opener = t => A.scams.find(s => new RegExp("\\b(" + s[0] + ")", "i").test(t));
  function scamHTML() {
    const l = K.scams?.items || []; if (!l.length) return "";
    const n = ALL.scam ? 20 : 3, used = new Set();
    const item = x => { const o = opener(x.t), fresh = o && !used.has(o[0]); if (o) used.add(o[0]); return `<li><b>${ext(x.u, esc(x.t))}</b> <span>${esc(x.s)}, ${date(x.d)}</span><p>${esc(x.x)}</p>${fresh ? `<p class="do">How it often opens: ${esc(o[1])}</p><p class="kt-say">${esc(o[2])}</p><p class="do">${esc(o[3])}</p>` : ""}</li>`; };
    const pa = l.filter(x => x.pa), us = l.filter(x => !x.pa), mix = []; for (let i = 0; i < l.length; i++) { if (pa[i]) mix.push(pa[i]); if (us[i]) mix.push(us[i]); }
    return `<section><span class="kicker">Scam watch</span><h2>What they're trying now</h2><ul>${mix.slice(0, n).map(item).join("")}</ul>${l.length > n ? `<button class="more" data-kt-all="scam">Show all ${l.length}</button>` : ""}<p class="dim" style="margin-top:10px">Alerts from the ${ext("https://consumer.ftc.gov/consumer-alerts", "FTC")} and the ${ext("https://www.attorneygeneral.gov/", "Pennsylvania Attorney General")}. The opening lines are typical examples written by Claude. If it happens to you, call the Attorney General's consumer line, <a href="tel:18004412555">800-441-2555</a>.</p></section>`;
  }

  // ---- the garden
  const half = (d = new Date()) => A.garden[d.getMonth() * 2 + (d.getDate() > 15 ? 1 : 0)];
  function gardenHTML() {
    const g = half(), m = new Date().getMonth(), cold = COLD && COLD.reduce((a, b) => b[1] < a[1] ? b : a), frost = COLD && COLD.find(c => c[1] <= 34);
    const note = !cold ? "" : m >= 3 && m <= 4 || m >= 8 && m <= 9 ? frost ? `Frost is possible ${near(frost[0]).toLowerCase() === "today" ? "tonight" : "by " + near(frost[0])}: a low of ${Math.round(frost[1])}°. Cover anything tender.` : `No frost in the forecast. The coldest night this week is ${Math.round(cold[1])}°.` : `The coldest night this week is ${near(cold[0])}, down to ${Math.round(cold[1])}°.`;
    return `<section id="ktGarden"><span class="kicker">Plant this week</span><h2>${new Date().getDate() > 15 ? "Late" : "Early"} ${new Date().toLocaleDateString("en-US", {month: "long"})} in the yard</h2>${note ? `<p>${note}</p>` : ""}<ul><li><b>Sow</b><p>${esc(g[1])}</p></li><li><b>Prune</b><p>${esc(g[2])}</p></li><li><b>Leave alone</b><p>${esc(g[3])}</p></li></ul><p class="dim" style="margin-top:10px">Seed dates follow ${ext("https://www.phipps.conservatory.org/assets/documents/Indoor_Seed_Starting_Calendar_%28combined%29.pdf", "Phipps Conservatory's calendar")} for Pittsburgh. The rest was written by Claude.</p></section>`;
  }

  // ---- the trout truck
  const SEASON = {youth: "2027-03-27", open: "2027-04-03"};
  function troutHTML() {
    const t = K.trout, l = t?.items || [], ahead = l.filter(x => x.d >= ymd()), past = l.filter(x => x.d < ymd()), n = ALL.fish ? 60 : 5;
    const dates = away(SEASON.open) >= 0 ? `Kids' day is ${date(SEASON.youth, full)}, and opening day is ${date(SEASON.open, full)}.` : "";
    const li = (x, up) => `<li><b>${esc(x.w)}</b> <span>${esc(x.c)} County, ${up ? near(x.d) : date(x.d)}</span>${x.a || x.b ? `<p>${x.a && x.b ? `${esc(x.a)} to ${esc(x.b)}` : esc(x.a || x.b)}</p>` : ""}${up && x.meet ? `<p class="do">Follow the truck: ${esc(x.meet)}${x.at ? ", " + esc(x.at) : ""}</p>` : ""}</li>`;
    if (!l.length && !dates) return "";
    return `<section><span class="kicker">Trout truck</span><h2>${ahead.length ? "Where they're stocking next" : "The truck is parked for winter"}</h2>${ahead.length ? `<ul>${ahead.slice(0, n).map(x => li(x, 1)).join("")}</ul>${ahead.length > n ? `<button class="more" data-kt-all="fish">Show all ${ahead.length}</button>` : ""}` : `<p>The state usually posts the spring schedule in late January and starts stocking in the second half of February. It will show up here on its own.</p>`}${dates ? `<p>${dates}</p>` : ""}
      ${!ahead.length && past.length ? `<h3>Last stocked near you</h3><ul>${past.slice(0, 4).map(x => li(x, 0)).join("")}</ul>` : ""}<p class="dim" style="margin-top:10px">From the ${ext("https://fbweb.pa.gov/TroutStocking", "Fish and Boat Commission")}, for Allegheny and the counties around it. Dates can change without notice.</p></section>`;
  }

  // ---- the workout: five moves, 40 seconds on and 20 off, twice through. Ten minutes.
  const ORDER = ["legs", "push", "core", "back", "move"], ON = 40, OFF = 20, ROUNDS = 2;
  const dayNo = (d = new Date()) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  const workout = (n = dayNo()) => ORDER.map((k, i) => A.moves[k][(n * (i + 1) + i) % A.moves[k].length]);
  const step = () => { const s = RUN.s, k = Math.floor(s / (ON + OFF)), on = s % (ON + OFF) < ON; return {i: k % 5, round: Math.floor(k / 5), on, left: on ? ON - s % (ON + OFF) : ON + OFF - s % (ON + OFF), done: k >= 5 * ROUNDS || k === 5 * ROUNDS - 1 && !on}; };
  function runHTML() {
    const w = workout(), x = step(), next = w[(x.i + 1) % 5];
    return `<div class="kt-run"><span class="dim">Round ${x.round + 1} of ${ROUNDS}</span><b aria-live="polite">${x.on ? esc(w[x.i][0]) : "Rest"}</b><div class="kt-sec" role="timer" aria-live="off">${x.left}</div><p class="dim">${x.on ? esc(w[x.i][1]) : "Next: " + esc(next[0]) + ". " + esc(next[1])}</p><div class="kt-btns"><button class="go" data-kt-pause>${RUN.id ? "Pause" : "Go on"}</button><button class="more" data-kt-stop>Stop</button></div></div>`;
  }
  function moveHTML() {
    const w = workout(), l = Object.entries(st().moves || {}).filter(([, v]) => !v.off).sort((a, b) => b[0].localeCompare(a[0])), done = l[0]?.[0] === ymd(), recent = l.filter(([d]) => away(d) > -30).length;
    return `<section id="ktMove"><span class="kicker">One workout</span><h2>Ten minutes, no equipment</h2>${RUN ? runHTML() : `<ul>${w.map(m => `<li><b>${esc(m[0])}</b><p>${esc(m[1])}</p></li>`).join("")}</ul><p class="dim">${ON} seconds each, ${OFF} seconds of rest, twice through. Stop if something hurts.</p><div class="kt-btns"><button class="go" data-kt-start>Start the timer</button><button class="more" data-kt-did aria-pressed="${done}">${done ? "✓ Done today" : "I did it"}</button></div>`}
      ${l.length ? `<details><summary>Your log: ${recent} in the last 30 days</summary><ul>${l.slice(0, 30).map(([d, v]) => `<li><b>${date(d, full)}</b><p>${esc(v.m)}</p></li>`).join("")}</ul></details>` : ""}<p class="dim" style="margin-top:8px">A different mix every day, put together by Claude from standard bodyweight moves.</p></section>`;
  }
  const paint = () => { const el = $1("#ktMove"); if (el) el.outerHTML = moveHTML(); };
  const halt = () => { clearInterval(RUN?.id); if (RUN) RUN.id = 0; };
  function beat() {
    if (!$1("#ktMove")) { halt(); RUN = null; return; }
    const was = step(); RUN.s = Math.floor((Date.now() - RUN.t0) / 1000); const x = step();
    if (x.done) { halt(); RUN = null; log(true); toast("Done. Ten minutes, in the log."); return; }
    if (x.on !== was.on || x.i !== was.i) paint(); else $1(".kt-sec").textContent = x.left;
  }
  const go = () => { RUN.t0 = Date.now() - RUN.s * 1000; RUN.id = setInterval(beat, 250); };
  function log(on) { put("moves", ymd(), on ? {m: workout().map(m => m[0]).join(", ")} : {off: 1}); paint(); }

  function draw() {
    const l = $1("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Prices and home</span><h1>The Kitchen Table</h1><p class="tag">What things cost, what to watch out for, and what to do this week</p></header>` +
      (K && A ? `<div class="kt"><div>${pricesHTML()}${mineHTML()}${econHTML()}</div><div>${scamHTML()}${gardenHTML()}${troutHTML()}${moveHTML()}</div></div>` : `<div class="empty">Couldn't load this page. Check your connection and try again.</div>`);
  }
  function open() {
    if ($1("#list .kt")?.contains(document.activeElement) || RUN && $1("#ktMove")) return;   // don't redraw under someone using it
    if (!K) $1("#list").innerHTML = `<p class="empty" role="status">Setting the table…</p>`;
    get().then(() => {
      if ($1("#view").value !== "kitchen") return; draw();
      const P = K?.place; if (!COLD && P?.lat) fetch(`https://api.open-meteo.com/v1/forecast?latitude=${P.lat}&longitude=${P.lon}&daily=temperature_2m_min&temperature_unit=fahrenheit&timezone=America%2FNew_York&forecast_days=7`).then(r => r.json()).then(j => { COLD = j.daily.time.map((t, i) => [t, j.daily.temperature_2m_min[i]]).slice(1); const g = $1("#ktGarden"); if (g) g.outerHTML = gardenHTML(); }).catch(() => {});
    });
  }
  const mine = () => { $1("#ktMine").outerHTML = mineHTML(); };
  document.addEventListener("click", e => {
    const q = s => e.target.closest(".kt " + s); let x;
    if (x = q("[data-kt-all]")) { const top = scrollY; ALL[x.dataset.ktAll] = 1; draw(); scrollTo(0, top); }
    else if (x = q("[data-kt-del]")) { const id = x.dataset.ktDel, v = st().basket[id]; ALL.mine = 1; put("basket", id, {off: 1}); mine(); toast("Removed", () => { put("basket", id, v); if ($1("#ktMine")) mine(); }); }
    else if (q("[data-kt-start]")) { RUN = {s: 0}; go(); paint(); $1("[data-kt-pause]").focus({preventScroll: true}); }
    else if (q("[data-kt-pause]")) { RUN.id ? halt() : go(); paint(); $1("[data-kt-pause]").focus({preventScroll: true}); }
    else if (q("[data-kt-stop]")) { halt(); RUN = null; paint(); }
    else if (x = q("[data-kt-did]")) { log(x.getAttribute("aria-pressed") !== "true"); $1("[data-kt-did]").focus({preventScroll: true}); }
  });
  document.addEventListener("change", e => { const s = e.target.closest("[data-kt-add] [name=i]"); if (s) { const o = $1("[data-kt-other]"); o.hidden = !!s.value; if (!s.value) o.querySelector("input").focus(); } });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-kt-add]"); if (!f) return; e.preventDefault();
    const p = parseFloat(f.p.value.replace(/[$,\s]/g, "")), i = f.i.value || f.o.value.trim(); if (!(p > 0 && p < 1e5)) return toast("That price doesn't look right"); if (!i) return toast("What was it?");
    const c = f.c.value; put("basket", Date.now().toString(36), {i, p: Math.round(p * 100) / 100, c, w: f.w.value.trim(), d: ymd()}); mine(); $1("[data-kt-add]").c.value = c; toast(`Saved: ${nameOf(i)}, ${usd(p)}`);
  });
  window.kitchen = {open, _t: {index, opener, workout, half, econ, moved, set: a => A = a}};
})();
