// Around Town, loaded only when its tab is opened: Pittsburgh's events, road closures, transit alerts, air,
// council votes, 311 reports and kitchen inspections. The data is data/town.json, made by town.py from public
// records. Your lines and neighborhood stay in this browser (localStorage.fpTown).
// Shares the page's globals (DATA, esc, toast).
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0");
  const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  const at = s => new Date(s.slice(0, 10) + "T12:00"), dayName = s => s === iso(new Date()) ? "Today" : s === iso(plus(1)) ? "Tomorrow" : at(s).toLocaleDateString("en-US", {weekday: "short", month: "short", day: "numeric"});
  const md = s => at(s).toLocaleDateString("en-US", {month: "short", day: "numeric"});
  const clock = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return (h % 12 || 12) + (m ? ":" + pad(m) : "") + (h < 12 ? " AM" : " PM"); };
  const mine = () => { try { return JSON.parse(localStorage.fpTown || "{}"); } catch (e) { return {}; } };
  const save = v => { try { localStorage.fpTown = JSON.stringify(Object.assign(mine(), v)); } catch (e) { toast("This browser's storage is full"); } };
  const ext = (u, t, c = "") => /^https:\/\//.test(u || "") ? `<a ${c} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;

  document.head.insertAdjacentHTML("beforeend", `<style>
  .tw { display:grid; grid-template-columns:minmax(0, 1.5fr) minmax(0, 1fr); gap:0 44px; } .tw > * { min-width:0; }
  .tw section { padding:22px 0; border-top:1px solid var(--line); } .tw > div > section:first-child { border-top:0; padding-top:6px; }
  .tw h2 { font:700 27px/1.2 var(--serif); margin:6px 0 6px; text-wrap:balance; }
  .tw .dim { color:var(--dim); font-size:14px; line-height:1.5; margin:0 0 10px; } .tw a { color:inherit; text-decoration-color:var(--line); text-underline-offset:3px; } .tw .dim a { color:var(--link); }
  .tw ul { list-style:none; margin:0; padding:0; } .tw li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .tw li:first-child { border-top:0; }
  .tw li b { display:block; font:600 17px/1.3 var(--serif); } .tw li b a { text-decoration:none; } .tw li b a:hover { text-decoration:underline; } .tw li span { color:var(--dim); font-size:14px; line-height:1.45; }
  .tw h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:16px 0 2px; }
  .tw-pick { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .tw-pick button, .tw .more { min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; }
  .tw-pick button[aria-pressed=true] { background:var(--accent); border-color:var(--accent); color:var(--bg); } .tw .more { margin-top:8px; }
  .tw input, .tw select { width:100%; min-height:44px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:16px var(--sans); margin:6px 0; }
  .tw-aq { display:flex; gap:16px; align-items:center; } .tw-aq i { flex:none; display:grid; place-items:center; width:72px; height:72px; border-radius:50%; font:700 27px var(--serif); font-style:normal; background:var(--accent-soft); color:var(--text); border:3px solid var(--aq); } .tw-aq p { margin:0; font-size:16px; line-height:1.5; }
  .tw-line { display:inline-block; min-width:34px; padding:1px 7px; margin:0 4px 4px 0; border-radius:6px; background:var(--accent-soft); color:var(--text) !important; font-weight:700; font-size:13px !important; text-align:center; }
  .tw-city { display:grid; grid-template-columns:1fr auto; gap:6px 14px; font-size:16px; margin:8px 0; } .tw-city span { color:var(--dim); font-size:14px; text-align:right; }
  .tw details { margin-top:4px; } .tw summary { cursor:pointer; color:var(--dim); font-size:14px; padding:10px 0; line-height:20px; } .tw details p { margin:0; font-size:14px; line-height:1.5; color:var(--dim); }
  .tw button:focus-visible, .tw a:focus-visible, .tw summary:focus-visible, .tw input:focus-visible, .tw select:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (max-width:900px) { .tw { display:block; } .tw > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } }
  </style>`);

  let T = null, load = null, WHEN = "today", KIND = "", ST = "", ALL = {};
  const bus = () => loadJS("bus.js", "").catch(() => {});
  const get = () => load || (load = fetch("data/town.json?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => T = j).catch(() => { load = null; return null; }));
  const old = (k, h) => { const s = Date.now() / 1000 - (T[k] || {}).at; return s > h * 3600 ? ` Last updated ${new Date(T[k].at * 1000).toLocaleDateString("en-US", {month: "short", day: "numeric"})}.` : ""; };
  const more = (k, n, max) => n > max && !ALL[k] ? `<button class="more" data-tw-all="${k}">Show all ${n}</button>` : "";
  const cut = (k, a, max) => ALL[k] ? a : a.slice(0, max);

  // The days an event list covers: today, the weekend (Fri to Sun, or what's left of it), or the next two weeks.
  function range(w, d = new Date()) {
    const add = n => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); }, wd = d.getDay();
    return w === "today" ? [add(0), add(0)] : w === "weekend" ? [add(wd === 0 || wd >= 5 ? 0 : 5 - wd), add((7 - wd) % 7)] : [add(1), add(14)];
  }
  function pickEvents(items, w, now = new Date()) {
    const [a, b] = range(w, now), hm = pad(now.getHours()) + ":" + pad(now.getMinutes()), out = [], runs = [];
    for (const e of items) {
      const d = (e.d || []).filter(([x, t]) => x >= a && x <= b && !(x === iso(now) && t && t < hm));
      if (d.length) out.push([d[0], e, d.slice(1)]);
      else if (e.r && e.r[0] <= b && e.r[1] >= a) runs.push(e);
    }
    return [out.sort((x, y) => (x[0].join() < y[0].join() ? -1 : 1)), runs.sort((x, y) => x.r[1] < y.r[1] ? -1 : 1)];
  }
  function eventsHTML() {
    if (!T.events) return "";
    const [all, runsAll] = pickEvents(T.events.items, WHEN), kinds = [...new Set([...all.map(x => x[1].k), ...runsAll.map(e => e.k)])].filter(k => k !== "Other").sort();
    if (KIND && !kinds.includes(KIND)) KIND = "";
    const ok = e => !KIND || e.k === KIND, list = all.filter(x => ok(x[1])), runs = runsAll.filter(ok);
    const meta = e => [e.p, e.free ? "Free" : e.c].filter(Boolean).map(esc).join(" · ");
    let last = "";
    return `<section><span class="kicker">What's on</span><h2>${{today: new Date().getHours() < 15 ? "Today in town" : "Tonight in town", weekend: "This weekend", soon: "The next two weeks"}[WHEN]}</h2>
      <div class="tw-pick" role="group" aria-label="When">${[["today", "Today"], ["weekend", "Weekend"], ["soon", "Next two weeks"]].map(([v, n]) => `<button data-tw-when="${v}" aria-pressed="${v === WHEN}">${n}</button>`).join("")}</div>
      ${kinds.length > 1 ? `<div class="tw-pick" role="group" aria-label="Kind">${kinds.map(k => `<button data-tw-kind="${esc(k)}" aria-pressed="${k === KIND}">${esc(k)}</button>`).join("")}</div>` : ""}
      ${list.length ? `<ul>${cut("ev", list, 12).map(([[d, t], e, also]) => { const h = d !== last && WHEN !== "today" ? `<h3>${dayName(last = d)}</h3>` : ""; return `<li>${h}<b>${ext(e.u, esc(e.t))}</b><span>${[clock(t), meta(e)].filter(Boolean).join(" · ")}${also.length ? ` · also ${also.slice(0, 3).map(x => md(x[0])).join(", ")}${also.length > 3 ? " and more" : ""}` : ""}</span></li>`; }).join("")}</ul>${more("ev", list.length, 12)}` : `<p class="dim">${WHEN === "today" ? "Nothing left on the calendars for today." : "Nothing on the calendars yet."}</p>`}
      ${runs.length ? `<h3>Running now</h3><ul>${cut("run", runs, 5).map(e => `<li><b>${ext(e.u, esc(e.t))}</b><span>${[meta(e), "through " + md(e.r[1])].filter(Boolean).join(" · ")}</span></li>`).join("")}</ul>${more("run", runs.length, 5)}` : ""}
      <p class="dim" style="margin-top:12px">From the ${ext("https://downtownpittsburgh.com/events/", "Downtown Partnership")} and ${ext("https://www.wqed.org/events/", "WQED")} calendars. Check the listing before you go.${old("events", 48)}</p></section>`;
  }

  function airHTML() {
    const a = T.air; if (!a || Date.now() / 1000 - a.at > 6 * 3600) return "";
    const lv = v => v <= 50 ? ["Good", "#2f9e44"] : v <= 100 ? ["Fair", "#d9a400"] : v <= 150 ? ["Rough if you have asthma", "#e8590c"] : v <= 200 ? ["Unhealthy", "#e03131"] : ["Very unhealthy. Stay in if you can", "#9c36b5"];
    const [n, c] = lv(a.aqi), worse = a.peak && a.peak[1] > a.aqi + 15 && lv(a.peak[1])[0] !== n, s = a.smell;
    const said = s && s.said && s.said.length ? s.said.join(" and ") : "";
    return `<section><span class="kicker">How's the air?</span><div class="tw-aq" style="--aq:${c}; margin-top:10px"><i>${a.aqi}</i><p><b>${n}.</b> ${a.aqi > 50 ? `Mostly ${esc(a.why)}. ` : ""}${worse ? `Could reach ${a.peak[1]} around ${clock(a.peak[0].slice(11, 16))}.` : ""}</p></div>
      ${s ? `<p style="font-size:16px; line-height:1.5; margin:12px 0 6px">${s.n ? `${s.n} ${s.n === 1 ? "neighbor has" : "neighbors have"} reported a bad smell since yesterday${said ? `, mostly <b>${esc(said)}</b>` : ""}.${/rotten|industry/.test(said) ? " Around here that's usually steel and coke plants up the Mon Valley, on mornings when cold air holds it near the ground." : ""}` : "Nobody has reported a bad smell since yesterday."}</p>` : ""}
      <p class="dim">Lower is better, and under 50 is good. Air from ${ext("https://open-meteo.com/", "Open-Meteo")} (CAMS model), smells from ${ext("https://smellpgh.org/", "Smell PGH")}.</p></section>`;
  }

  const natural = (a, b) => a.localeCompare(b, "en", {numeric: true});
  function transitHTML() {
    if (!T.transit) return "";
    const it = T.transit.items, lines = mine().lines || [], every = [...new Set([...it.flatMap(a => a.r), ...lines])].sort(natural);
    const hit = lines.length ? it.filter(a => !a.r.length ? a.m === "T" && lines.some(l => /^(RED|BLUE|SLVR|SILVER)/i.test(l)) : a.r.some(r => lines.includes(r))) : it.filter(a => a.m === "T");
    const row = a => `<li><b>${a.u ? ext(a.u, esc(a.h)) : esc(a.h)}</b><span>${a.r.map(r => `<span class="tw-line">${esc(r)}</span>`).join("") || `<span class="tw-line">${a.m === "T" ? "T" : "All"}</span>`}${esc([a.w, a.x].filter(Boolean).join(" · "))}</span></li>`;
    return `<section><span class="kicker">T and bus trouble</span><h2>${lines.length ? hit.length ? `${hit.length} ${hit.length === 1 ? "thing" : "things"} on your lines` : "Your lines are clear" : "Which lines do you ride?"}</h2>
      <p class="dim">${lines.length ? "" : "Tap yours and this only shows trouble on them. "}Lines with a detour or notice right now:</p>
      <div class="tw-pick">${every.map(r => `<button data-tw-line="${esc(r)}" aria-pressed="${lines.includes(r)}">${esc(r)}</button>`).join("")}</div>
      <form class="tw-add"><input aria-label="Add another line" placeholder="Add another line, like 61C or RED" maxlength="6" autocapitalize="characters"></form>
      <ul>${cut("tr", hit, 8).map(row).join("")}</ul>${more("tr", hit.length, 8)}
      <p class="dim">Straight from ${ext("https://www.rideprt.org/", "Pittsburgh Regional Transit")}, checked about every half hour.${old("transit", 3)}</p></section>`;
  }

  function roadRows() {
    const q = ST.trim().toLowerCase(), today = iso(new Date());
    const rs = T.roads.items.filter(r => r[4] >= today && (q ? (r[0] + " " + r[1] + " " + r[2]).toLowerCase().includes(q) : r[6]));
    const by = new Map(); rs.forEach(r => { const k = r[0] + r[5] + r[7] + r[8]; by.has(k) ? by.get(k).push(r) : by.set(k, [r]); });
    const g = [...by.values()].sort((a, b) => b[0][5] - a[0][5] || natural(a[0][0], b[0][0]));
    if (!g.length) return `<p class="dim">${q ? `No permitted closures on “${esc(ST)}” in the next week.` : "No main road closures on the books."}</p>`;
    return `<ul>${cut("rd", g, 7).map(v => { const r = v[0], a = v.map(x => x[3]).sort()[0], b = v.map(x => x[4]).sort().at(-1), full = v[0][5];
      return `<li><b>${esc(r[0])}: ${full ? "closed" : "lane closed"}${r[8] ? " " + esc(r[8]) : ""}</b><span>${v.slice(0, 2).map(x => `${esc(x[1])} to ${esc(x[2])}`).join("; ")}${v.length > 2 ? ` and ${v.length - 2} more ${v.length === 3 ? "block" : "blocks"}` : ""} · ${a > today ? "starts " + md(a) + ", " : ""}until ${md(b)}${r[7] ? " · " + esc(r[7]) : ""}</span></li>`; }).join("")}</ul>${more("rd", g.length, 7)}`;
  }
  function roadsHTML() {
    if (!T.roads && !(T.roadnews || {}).items?.length) return "";
    const n = (T.roadnews || {}).items || [];
    return `<section><span class="kicker">Tunnels, bridges and streets</span><h2>Before you hit it</h2>
      ${n.length ? `<ul>${n.slice(0, 4).map(x => `<li><b>${ext(x.u, esc(x.t))}</b><span>${md(iso(new Date(x.ts * 1000)))}</span></li>`).join("")}</ul>` : ""}
      ${T.roads ? `<h3>City streets</h3><input id="twSt" type="search" aria-label="Look up a street" placeholder="Look up a street" value="${esc(ST)}"><div id="twRoads">${roadRows()}</div><p class="dim">Main roads first. From the city's closure permits, so crews can start late or finish early.${old("roads", 48)}</p>` : ""}</section>`;
  }

  function councilHTML() {
    const c = T.council; if (!c) return "";
    const today = iso(new Date()), up = c.date >= today;
    return `<section><span class="kicker">City Council</span><h2>${up ? "What council is voting on" : "What council took up last"}</h2><p class="dim">${dayName(c.date)}${up && c.time ? ", " + esc(c.time) : ""}. ${ext(c.u, "The full agenda")}</p>
      <ul>${cut("co", c.items, 6).map(i => `<li><b>${esc(i.t)}</b>${i.c && !i.t.includes(i.c) ? `<span>Up to ${esc(i.c)}</span>` : ""}<details><summary>Official wording (${esc(i.n)})</summary><p>${esc(i.full)}</p></details></li>`).join("")}</ul>${more("co", c.items.length, 6)}
      <p class="dim">Shortened by rule from the clerk's agenda, so the official wording is what counts.</p></section>`;
  }

  function reportsHTML() {
    const r = T.reports; if (!r) return "";
    const hood = mine().hood || "", hi = r.hoods.indexOf(hood), rows = hi < 0 ? [] : r.rows.filter(x => x[0] === hi), by = {};
    rows.forEach(x => (by[r.subs[x[1]]] = by[r.subs[x[1]]] || []).push(x));
    const g = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
    const trend = (n, was) => was < 5 && n < 8 ? "" : n >= was * 1.4 ? `up from ${was}` : n <= was * .65 ? `down from ${was}` : "about usual";
    return `<section><span class="kicker">What the neighbors reported</span><h2>${hood ? esc(hood) : "311 this week"}</h2>
      <select id="twHood" aria-label="Your neighborhood"><option value="">Pick your neighborhood</option>${[...new Set([...r.hoods, ...(hood ? [hood] : [])])].sort().map(h => `<option ${h === hood ? "selected" : ""}>${esc(h)}</option>`).join("")}</select>
      ${hood ? g.length ? `<ul>${cut("rp", g, 8).map(([s, v]) => `<li><b>${esc(s)}${v.length > 1 ? ` (${v.length})` : ""}</b><span>${esc([...new Set(v.map(x => x[2]).filter(Boolean))].slice(0, 4).join(", ")) || "No street given"}${v.every(x => x[4]) ? " · dealt with" : ""}</span></li>`).join("")}</ul>${more("rp", g.length, 8)}` : `<p class="dim">Nothing reported there this week.</p>` : ""}
      <h3>Across the city</h3><div class="tw-city">${r.city.slice(0, 7).map(([s, n, was]) => `<div>${esc(s)}</div><span>${n}${trend(n, was) ? ", " + trend(n, was) : ""}</span>`).join("")}</div>
      <p class="dim">The week to ${md(r.to)}, next to a normal week over the past month. From the city's ${ext("https://data.wprdc.org/dataset/pittsburgh-311-data", "311 records")}.</p></section>`;
  }

  function kitchensHTML() {
    const k = T.kitchens; if (!k) return "";
    const gap = (Date.now() - at(k.to)) / 864e5, pct = Math.round(100 * k.ok / k.n), look = ext("https://www.alleghenycounty.us/Services/Health-Department/Food-Safety/Search-Inspection-Reports", "look up any place yourself");
    const list = `<ul>${cut("ki", k.items, 6).map(([n, a, c, d, v, fixed]) => `<li><b>${esc(n)}</b><span>${esc(v[0].toUpperCase() + v.slice(1))} on ${md(d)}${fixed ? `, then passed on ${md(fixed)}` : ""} · ${esc([a, c].filter(Boolean).join(", "))}</span></li>`).join("")}</ul>${more("ki", k.items.length, 6)}`;
    return `<section><span class="kicker">Kitchen report</span><h2>${gap > 60 ? "The county's file is behind" : `${pct}% passed. These didn't`}</h2>
      <p class="dim">${gap > 60 ? `The county's public inspection file stops at ${md(k.to)}, so nothing newer can be shown here. You can ${look}.` : `${k.n.toLocaleString()} restaurant and bar inspections from ${md(k.from)} to ${md(k.to)}. You can ${look}.`}</p>
      ${gap > 60 ? `<details${ALL.ki ? " open" : ""}><summary>The last three months on file: ${pct}% passed, ${k.items.length} were closed or got an alert</summary>${list}</details>` : list}</section>`;
  }

  function draw() {
    const l = $1("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Pittsburgh</span><h1>Around Town</h1><p class="tag">What's on, what's closed and what the city's up to</p></header>` +
      (T ? `<div class="tw"><div>${window.BUS && window.FP_SHIM ? BUS.slot() : ""}${eventsHTML()}${councilHTML()}${reportsHTML()}</div><div>${airHTML()}${transitHTML()}${roadsHTML()}${kitchensHTML()}</div></div>` : `<div class="empty">Couldn't load this page. Check your connection and try again.</div>`);
    if (T && window.BUS && window.FP_SHIM) BUS.start((T.transit || {}).items);
  }
  function open() {
    if (!T) $1("#list").innerHTML = `<p class="empty" role="status">Looking around town…</p>`;
    else if ($1("#list .tw") && $1("#list .tw").contains(document.activeElement)) return;   // don't redraw under someone typing
    Promise.all([get(), bus()]).then(() => $1("#view").value === "town" && draw());
  }
  const line = r => { const l = mine().lines || []; save({lines: l.includes(r) ? l.filter(x => x !== r) : [...l, r]}); draw(); };
  document.addEventListener("click", e => {
    const q = s => e.target.closest?.(s); let x;
    if (x = q("[data-tw-when]")) { WHEN = x.dataset.twWhen; ALL.ev = 0; draw(); $1(`[data-tw-when="${WHEN}"]`).focus({preventScroll: true}); }
    else if (x = q("[data-tw-kind]")) { const k = x.dataset.twKind; KIND = KIND === k ? "" : k; draw(); }
    else if (x = q("[data-tw-line]")) line(x.dataset.twLine);
    else if (x = q("[data-tw-all]")) { ALL[x.dataset.twAll] = 1; x.dataset.twAll === "rd" ? $1("#twRoads").innerHTML = roadRows() : draw(); }
  });
  document.addEventListener("input", e => { if (e.target.id === "twSt") { ST = e.target.value; ALL.rd = 0; $1("#twRoads").innerHTML = roadRows(); } });
  document.addEventListener("change", e => { if (e.target.id === "twHood") { save({hood: e.target.value}); ALL.rp = 0; draw(); } });
  document.addEventListener("submit", e => { if (!e.target.matches?.(".tw-add")) return; e.preventDefault(); const v = e.target.querySelector("input").value.trim().toUpperCase(); if (/^[A-Z0-9]{1,6}$/.test(v) && !(mine().lines || []).includes(v)) line(v); });
  window.town = {open, _t: {range, pickEvents}};
})();
