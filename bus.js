// Your commute, at the top of Around Town (and one line on Today around the times you leave): when to leave for the bus or
// the T, both ways. Timetables are data/bus/<line>.json, made by bus.py. Live arrivals come from the agency's TrueTime feed;
// it doesn't let other sites read it, so they need your own relay (the one Private uses). Without it you get the timetable.
// Your stops and hours stay in this browser (localStorage.fpTown.commute) and travel only in a setup link you copy yourself:
//   {by, late, off: "HH:MM", early, days: [1..5], ways: [{r: line, d: direction to work, k: "walk"|"drive", home, work: minutes, out: [stop, stop], back: [stop, stop]}]}
// Shares the page's globals (esc, toast).
(function () {
  const SPARE = 2, LIVE_FROM = 60;   // minutes to spare at the stop; how close a ride must be before asking for live times
  const pad = n => String(n).padStart(2, "0"), min = t => +t.slice(0, 2) * 60 + +t.slice(3), num = (v, d, hi) => Number.isFinite(+v) && v !== "" && v != null ? Math.min(hi, Math.max(0, Math.round(+v))) : d;
  const clock = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return (h % 12 || 12) + ":" + pad(m % 60); }, ap = m => clock(m) + (((m % 1440) + 1440) % 1440 < 720 ? " AM" : " PM");
  const key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  // The buses run on Pittsburgh time, wherever the phone thinks it is.
  const here = () => new Date(new Date().toLocaleString("en-US", {timeZone: "America/New_York"}));
  const store = () => { try { return JSON.parse(localStorage.fpTown || "{}"); } catch (e) { return {}; } };
  const put = c => { try { localStorage.fpTown = JSON.stringify(Object.assign(store(), {commute: c})); } catch (e) { toast("This browser's storage is full"); } };

  // Anything saved or pasted is made whole and safe here before it's used.
  function clean(c) {
    if (!c || typeof c !== "object") return null;
    const t = (v, d) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d, id = v => typeof v === "string" && /^[\w-]{1,24}$/.test(v) ? v : "", two = v => Array.isArray(v) ? [id(v[0]), id(v[1])] : ["", ""];
    const by = t(c.by, "09:00"), late = t(c.late, by), days = (Array.isArray(c.days) ? c.days : []).filter(n => n >= 0 && n <= 6);
    return {by, late: late < by ? by : late, off: t(c.off, "17:00"), early: num(c.early, 0, 120), days: days.length ? days : [1, 2, 3, 4, 5],
      ways: (Array.isArray(c.ways) ? c.ways : []).slice(0, 5).map(w => ({r: id(w?.r), d: w?.d === "0" ? "0" : "1", k: w?.k === "drive" ? "drive" : "walk", home: num(w?.home, 5, 120), work: num(w?.work, 5, 120), out: two(w?.out), back: two(w?.back)}))};
  }
  const whole = c => !!c && c.ways.length > 0 && c.ways.every(w => w.r && w.out[0] && w.out[1] && w.back[0] && w.back[1]);
  const pack = c => btoa(JSON.stringify(c)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), unpack = s => clean(JSON.parse(atob(s.trim().replace(/^.*#commute=/, "").replace(/-/g, "+").replace(/_/g, "/"))));

  // ---- the timetable
  // Every ride on a day from one stop to another, in minutes after midnight. Trips that began the day before and run past midnight count too.
  function rides(f, days, date, a, b) {
    const at = f.stops.findIndex(s => s[0] === a), to = f.stops.findIndex(s => s[0] === b), out = [];
    if (at < 0 || to < 0) return out;
    const spot = f.pat.map(p => { const i = p[2].indexOf(at), j = i < 0 ? -1 : p[2].indexOf(to, i + 1); return j < 0 ? null : [i, j]; });
    for (const back of [0, 1]) {
      const run = new Set(days[key(add(date, -back))] || []);
      for (const [id, svc, p, q, start] of f.trips) {
        const s = spot[p]; if (!s || !run.has(svc)) continue;
        const dep = start + f.prof[q][s[0]] - back * 1440; if (back && dep < 0) continue;
        out.push({id, i: s[0], j: s[1], a, b, dep, arr: start + f.prof[q][s[1]] - back * 1440});
      }
    }
    return out.sort((x, y) => x.dep - y.dep || x.arr - y.arr);
  }
  // Which trip to show, and for which day: to work until half an hour past your latest, then home, then the next workday.
  function when(c, now, dir) {
    const m = now.getHours() * 60 + now.getMinutes(), work = d => c.days.includes(d.getDay()), till = {out: min(c.late) + 30, back: Math.min(1439, min(c.off) + 240)};
    const on = work(now); dir = dir || (on && m > till.out && m <= till.back ? "back" : "out");
    let d = now; if (!on || m > till[dir]) do d = add(d, 1); while (!work(d));
    return {dir, date: d, today: key(d) === key(now), m};
  }
  // The rides worth showing for one way: leave (when to walk out the door), in (when you're there), and whether that's on time.
  function plan(c, w, list, dir, now) {
    const out = dir === "out", first = out ? w.home : w.work, last = out ? w.work : w.home, by = min(c.by), late = min(c.late), from = min(c.off) - c.early;
    const all = list.filter(r => !r.off).map(r => ({...r, leave: r.dep - first - SPARE, in: r.arr + last})).filter(r => now == null || r.leave >= now - 1);
    if (!out) return {rows: all.filter(r => r.leave >= from), best: 0};
    const rows = all.filter(r => r.in > by - 180).map(r => ({...r, how: r.in <= by ? "ok" : r.in <= late ? "late ok" : "late"}));
    // (a 12:37 AM bus would be on time too, but nobody wants it)
    let best = rows.findLastIndex(r => r.how === "ok"); if (best < 0) best = 0;
    return {rows, best};
  }

  // ---- live arrivals: the feed is a protocol buffer, and this reads just the parts needed: {trip: {off, at: {stop id or "#" + place in line: seconds}}}
  function decode(buf) {
    const u = new Uint8Array(buf), out = {};
    const walk = (p, end, f) => {
      const vi = () => { let v = 0, k = 1, b; do { if (p >= end) throw new Error("cut short"); b = u[p++]; v += (b & 127) * k; k *= 128; } while (b & 128); return v; };
      while (p < end) {
        const t = vi(), n = Math.floor(t / 8), w = t & 7;
        if (w === 0) f(n, vi()); else if (w === 2) { const l = vi(); if (p + l > end) throw new Error("cut short"); f(n, 0, p, p + l); p += l; } else if (w === 1) p += 8; else if (w === 5) p += 4; else throw new Error("not a transit feed");
      }
    };
    const str = (a, b) => new TextDecoder().decode(u.subarray(a, b));
    walk(0, u.length, (n, v, a, b) => n === 2 && b && walk(a, b, (n, v, a, b) => {
      if (n !== 3 || !b) return;
      let id = "", off = 0; const at = {};
      walk(a, b, (n, v, a, b) => {
        if (n === 1 && b) walk(a, b, (n, v, a, b) => { if (n === 1 && b) id = str(a, b); if (n === 4) off = v === 3; });
        if (n === 2 && b) {
          let sid = "", seq = 0, arr = 0, dep = 0; const time = g => (n, v) => { if (n === 2) g(v); };
          walk(a, b, (n, v, a, b) => { if (n === 1) seq = v; if (n === 4 && b) sid = str(a, b); if (n === 2 && b) walk(a, b, time(v => arr = v)); if (n === 3 && b) walk(a, b, time(v => dep = v)); });
          const t = arr || dep; if (t) { if (sid) at[sid] = t; if (seq) at["#" + seq] = t; }
        }
      });
      if (id) out[id] = {off, at};
    }));
    return out;
  }
  // Put live times on the day's rides. day0: midnight in seconds. The T's live feed numbers some stops differently, so the place in line is the fallback.
  function mark(list, live, day0) {
    const of = (l, id, i) => l.at[id] || l.at["#" + (i + 1)];
    return list.map(r => {
      const l = live[r.id]; if (!l) return r;
      if (l.off) return {...r, off: 1};
      const a = of(l, r.a, r.i), b = of(l, r.b, r.j); if (!a) return r;
      const dep = Math.floor((a - day0) / 60), by = dep - r.dep; if (Math.abs(by) > 180) return r;
      return {...r, dep, arr: b ? Math.floor((b - day0) / 60) : r.arr + by, by, live: 1};
    }).sort((x, y) => x.dep - y.dep);
  }

  // ---- reading the files
  let IX = null, F = {}, LIVE = {}, LIVE_AT = 0, LIVE_OK = null, DIR = "", ALL = {}, EDIT = null, ALERTS = [], timer = 0, lineTimer = 0;
  const json = f => fetch(f + "?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  const index = async () => IX = IX || await json("data/bus/index.json");
  const line = async r => F[r] = F[r] || await json("data/bus/" + r.replace(/[^\w-]/g, "_") + ".json");
  const ready = async c => { await index(); await Promise.all([...new Set(c.ways.map(w => w.r))].filter(r => IX.routes[r]).map(line)); };
  const relay = () => { try { return JSON.parse(localStorage.fpPrivate || "{}").relay || ""; } catch (e) { return ""; } };
  async function live(kinds) {
    if (!relay() || Date.now() - LIVE_AT < 45000) return;
    LIVE_AT = Date.now();
    try {
      const got = await Promise.all(kinds.map(async k => {
        const r = await fetch(relay() + (relay().includes("?") ? "&" : "?") + "url=" + encodeURIComponent(`https://truetime.rideprt.org/gtfsrt-${k}/trips`), {signal: AbortSignal.timeout(15000)});
        if (!r.ok) throw new Error("HTTP " + r.status); return decode(await r.arrayBuffer());
      }));
      LIVE = Object.assign({}, ...got); LIVE_OK = Date.now();
    } catch (e) { if (!LIVE_OK || Date.now() - LIVE_OK > 180000) { LIVE = {}; LIVE_OK = 0; } }
  }

  // ---- the card
  const nameOf = r => { const x = IX.routes[r]; return !x ? r : x[2] === "T" ? x[1] || x[0] : x[0]; }, stop = (r, id) => esc((F[r]?.stops.find(s => s[0] === id) || [])[1] || "a stop that's gone");
  const midnight = () => { const n = here(); return Math.floor(Date.now() / 1000) - (n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds()); };
  function work(c, dir) {
    const w = when(c, here(), dir);
    const ways = c.ways.map(way => {
      const f = F[way.r]; if (!f) return {way, gone: 1, rows: []};
      let list = rides(f, IX.days, w.date, ...way[w.dir]); if (w.today) list = mark(list, LIVE, midnight());
      return {way, dead: list.filter(r => r.off && r.dep >= w.m && r.dep < w.m + 120), ...plan(c, way, list, w.dir, w.today ? w.m : null)};
    });
    // The one to lead with: to work, the way that lets you leave latest and still be on time; home, the first to get you there.
    const picks = ways.filter(x => x.rows.length).map(x => ({way: x.way, r: x.rows[x.best]})), rank = {ok: 0, "late ok": 1, late: 2};
    picks.sort((a, b) => w.dir === "out" ? rank[a.r.how] - rank[b.r.how] || (a.r.how === "ok" ? b.r.leave - a.r.leave : a.r.in - b.r.in) : a.r.in - b.r.in);
    return {...w, ways, top: picks[0]};
  }
  const said = r => !r.live ? "" : Math.abs(r.by) < 2 ? "live, on time" : `live, ${Math.abs(r.by)} min ${r.by > 0 ? "late" : "early"}`;
  const head = (p, w) => { const n = p.r.leave - w.m; return (w.today && n <= 1 ? "Leave now" : w.today && n <= 60 ? `Leave in ${n} minutes` : `Leave ${w.dir === "out" ? "by" : "work at"} ${clock(p.r.leave)}`) + ` for the ${nameOf(p.way.r)}`; };
  function rowsHTML(c) {
    const w = work(c, DIR), day = w.today ? w.dir === "out" ? "This morning" : "This evening" : w.date.toLocaleDateString("en-US", {weekday: "long"}) + (w.dir === "out" ? " morning" : " evening"), out = w.dir === "out";
    const known = IX.days[key(w.date)], near = w.today && w.top && w.top.r.dep - w.m <= LIVE_FROM;
    const row = (x, r) => `<li class="${r === x.rows[x.best] ? "best" : ""}"><b><small>Leave</small>${clock(r.leave)}</b><span><strong>${esc(nameOf(x.way.r))} at ${clock(r.dep)}</strong>${r.live ? ` <em class="${Math.abs(r.by) > 1 ? "off" : ""}">${said(r)}</em>` : ""}<br>${out ? "At work" : "Home"} ${clock(r.in)}${out && r.how !== "ok" ? r.how === "late" ? `, ${r.in - min(c.late)} min past your latest` : ", inside your grace time" : ""}</span></li>`;
    const block = (x, i) => {
      const n = x.way.r, k = x.way.k === "drive", ends = x.way[w.dir], from = Math.max(0, x.best - (ALL[i] ? 3 : 0)), show = x.rows.slice(from, out ? x.best + (ALL[i] ? 5 : 3) : ALL[i] ? 8 : 3).filter((r, j) => ALL[i] || !out || r.how !== "late" || j === 0);
      const bad = ALERTS.filter(a => a.r.includes(n)), more = x.rows.length > show.length;
      const legs = out ? [`${x.way.home} min ${k ? "to drive and park" : "walk"}`, "ride", `${x.way.work} min walk`] : [`${x.way.work} min walk`, "ride", `${x.way.home} min ${k ? "to drive home" : "walk"}`];
      return `<div class="bz-way"><h3>${esc(nameOf(n))}${IX.routes[n]?.[2] === "T" ? "" : " bus"}</h3><p class="dim">${stop(n, ends[0])} to ${stop(n, ends[1])}. ${legs.join(", ")}.</p>
        ${x.gone ? `<p class="dim">This line isn't in the timetable any more. Change your stops to pick another.</p>` : show.length ? `<ul class="bz-rows" aria-label="${out ? "When to leave home" : "When to leave work"}">${show.map(r => row(x, r)).join("")}</ul>` : `<p class="dim">${known ? "No more rides for this trip that day." : "The timetable on file doesn't reach that day yet."}</p>`}
        ${x.dead?.length ? `<p class="bz-bad">Canceled: the ${x.dead.map(r => clock(r.dep)).join(" and ")}.</p>` : ""}
        ${bad.length ? `<details><summary>${bad.length} ${bad.length === 1 ? "notice" : "notices"} on this line</summary><p>${bad.slice(0, 5).map(a => esc([a.h, a.w].filter(Boolean).join(" · "))).join("<br>")}</p></details>` : ""}
        ${more || ALL[i] ? `<button class="more" data-bz-all="${i}">${ALL[i] ? "Fewer times" : "More times"}</button>` : ""}</div>`; };
    const src = !relay() ? "From the timetable. For live times on this device, connect your relay in the Private tab." : !w.today ? "From the timetable. Live times show when a ride is close." : near ? LIVE_OK ? "Live times are on where you see them; the rest is the timetable." : LIVE_OK === 0 ? "Live times aren't answering, so this is the timetable." : "From the timetable. Checking for live times…" : "From the timetable. Live times show when a ride is close.";
    return `<h2>${w.top ? esc(head(w.top, w)) : "No rides found"}</h2>
      <p class="dim">${day}${out ? `, to be in by ${clock(min(c.by))}` : `, off at ${clock(min(c.off))}`}. ${IX.odd.includes(key(w.date)) ? "<b>Holiday schedule that day.</b> " : ""}${SPARE} minutes to spare at the stop are built in.</p>
      <div class="tw-pick" role="group" aria-label="Which way">${[["out", "To work"], ["back", "Home"]].map(([v, n]) => `<button data-bz-dir="${v}" aria-pressed="${v === w.dir}">${n}</button>`).join("")}</div>
      <div class="bz-ways">${w.ways.map(block).join("")}</div><p class="dim">${src}</p>`;
  }

  // ---- setting it up
  const flip = d => d === "1" ? "0" : "1";
  const nearest = (f, d, id) => { const s = f.stops.find(x => x[0] === id), k = Math.cos(.706); if (!s) return ""; return (f.dir[d]?.s || []).map(i => f.stops[i]).map(x => [((x[2] - s[2]) ** 2 + ((x[3] - s[3]) * k) ** 2), x[0]]).sort((a, b) => a[0] - b[0])[0]?.[1] || ""; };
  function setupHTML() {
    const c = EDIT, opt = (v, n, on) => `<option value="${esc(v)}" ${v === on ? "selected" : ""}>${esc(n)}</option>`;
    const lines = Object.entries(IX.routes).sort((a, b) => (b[1][2] === "T") - (a[1][2] === "T") || a[1][0].localeCompare(b[1][0], "en", {numeric: true}));
    const way = (w, i) => {
      const f = F[w.r], seq = d => (f?.dir[d]?.s || []).map(n => f.stops[n]), after = (d, id) => { const s = seq(d), at = s.findIndex(x => x[0] === id); return at < 0 ? [] : s.slice(at + 1); };
      const pick = (part, n, label, list) => `<label>${label}<select id="bz${part}${n}${i}" data-bz-set="${i}.${part}.${n}"><option value="">Pick a stop</option>${list.map(s => opt(s[0], s[1], w[part][n])).join("")}</select></label>`;
      return `<fieldset><legend>${i ? "Or this way" : "How you get there"}</legend>
        <label>Line<select id="bzr${i}" data-bz-set="${i}.r"><option value="">Pick a line</option>${lines.map(([r, x]) => opt(r, x[2] === "T" ? x[1] || x[0] : [x[0], x[1]].filter(Boolean).join(" "), w.r)).join("")}</select></label>
        ${f ? `<div class="tw-pick" role="group" aria-label="Which way is work?">${Object.entries(f.dir).map(([d, v]) => `<button type="button" data-bz-way="${i}.${d}" aria-pressed="${w.d === d}">${esc(v.h[0] || "Direction " + d)}</button>`).join("")}</div>
        ${pick("out", 0, "To work: get on at", seq(w.d))}${w.out[0] ? pick("out", 1, "Get off at", after(w.d, w.out[0])) : ""}
        ${w.out[1] ? pick("back", 0, "Home: get on at", seq(flip(w.d))) + pick("back", 1, "Get off at", after(flip(w.d), w.back[0])) : ""}` : ""}
        <div class="tw-pick" role="group" aria-label="From home to the stop">${[["walk", "I walk to it"], ["drive", "I drive and park"]].map(([v, n]) => `<button type="button" data-bz-how="${i}.${v}" aria-pressed="${w.k === v}">${n}</button>`).join("")}</div>
        <div class="bz-two"><label>Minutes from home to the stop${w.k === "drive" ? ", with parking" : ""}<input id="bzhome${i}" type="number" inputmode="numeric" min="0" max="120" value="${w.home}" data-bz-set="${i}.home"></label><label>Minutes from the last stop to work<input id="bzwork${i}" type="number" inputmode="numeric" min="0" max="120" value="${w.work}" data-bz-set="${i}.work"></label></div>
        ${c.ways.length > 1 ? `<button type="button" class="more" data-bz-drop="${i}">Remove this one</button>` : ""}</fieldset>`; };
    return `<h2>Set up your commute</h2><p class="dim">Your stops and hours stay in this browser. They're never sent anywhere or put on the site.</p>
      <form class="bz-form"><div class="bz-two"><label>At work by<input id="bzby" type="time" value="${c.by}" data-bz-set="by"></label><label>Latest that's OK<input id="bzlate" type="time" value="${c.late}" data-bz-set="late"></label>
      <label>Off at<input id="bzoff" type="time" value="${c.off}" data-bz-set="off"></label><label>Can slip out early by (minutes)<input id="bzearly" type="number" inputmode="numeric" min="0" max="120" value="${c.early}" data-bz-set="early"></label></div>
      ${c.ways.map(way).join("")}
      ${c.ways.length < 5 ? `<button type="button" class="more" data-bz="add">Add another way to get there</button>` : ""}
      <div class="tw-pick"><button type="submit" aria-pressed="true">Save</button>${whole(clean(store().commute)) ? `<button type="button" data-bz="cancel">Cancel</button><button type="button" data-bz="copy">Copy setup link</button><button type="button" data-bz="clear">Remove my commute</button>` : `<button type="button" data-bz="cancel">Not now</button>`}</div>
      <details><summary>Have a setup link?</summary><label>Paste it here<input id="bzpaste" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…#commute=…"></label><button type="button" class="more" data-bz="paste">Use it</button></details></form>`;
  }

  const CSS = `<style id="bzcss">
  .bz-ways { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); gap:4px 26px; }
  .tw .bz-rows li { display:grid; grid-template-columns:64px 1fr; gap:10px; align-items:center; padding:10px 0 10px 10px; border-left:3px solid transparent; } .tw .bz-rows li.best { border-left-color:var(--accent); }
  .tw .bz-rows b { font:700 19px/1.3 var(--serif); font-variant-numeric:tabular-nums; } .tw .bz-rows small { display:block; font:500 12px/1.3 var(--sans); color:var(--dim); } .tw .bz-rows strong { color:var(--text); font-weight:600; } .tw .bz-rows em { font-style:normal; font-weight:600; color:var(--text); } .tw .bz-rows em.off { color:var(--warn); }
  .bz-bad { color:var(--err); font-size:14px; margin:6px 0; } .bz-way .dim { margin-bottom:4px; }
  .bz-form label { display:block; font-size:14px; color:var(--dim); margin:8px 0; } .bz-form fieldset { border:1px solid var(--line); border-radius:var(--r); padding:8px 14px 14px; margin:14px 0; min-width:0; } .bz-form legend { font:600 14px var(--sans); padding:0 6px; }
  .bz-line { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:2px 14px; margin:10px 0 14px; padding:8px 18px; border:1px solid var(--line); border-radius:var(--r); background:var(--panel); font-size:16px; line-height:1.4; } .bz-line b { color:var(--accent); }
  .bz-line button { border:0; background:none; color:var(--link); font:600 14px var(--sans); padding:0; min-height:40px; cursor:pointer; }
  .bz-line button:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .bz-two { display:grid; grid-template-columns:1fr 1fr; gap:0 14px; align-items:end; } .tw .bz-form input { min-width:0; box-sizing:border-box; }
  </style>`;
  const style = () => document.querySelector("#bzcss") || document.head.insertAdjacentHTML("beforeend", CSS);
  const box = () => document.querySelector("#bz"), body = () => document.querySelector("#bzBody");
  const NOTE = () => `<details><summary>About these times</summary><p>${esc(IX.notice)}</p></details>`;
  function draw(focus) {
    const el = body(); if (!el) return;
    const c = clean(store().commute);
    if (!IX) el.innerHTML = `<p class="dim">Bus times didn't load. Open this tab again to retry.</p>`;
    else if (EDIT) el.innerHTML = setupHTML() + NOTE();
    else if (!whole(c)) el.innerHTML = `<h2>When to leave for the bus</h2><p class="dim">Pick your line, your stops and your hours, and this tells you when to walk out the door, both ways.</p><button class="more" data-bz="edit">Set up my commute</button>`;
    else {
      const open = [...el.querySelectorAll("details")].map(d => d.open);
      el.innerHTML = `<div id="bzRows">${rowsHTML(c)}</div><button class="more" data-bz="edit">Change stops or hours</button>` + NOTE();
      el.querySelectorAll("details").forEach((d, i) => d.open = !!open[i]);
    }
    if (focus) document.getElementById(focus)?.focus({preventScroll: true});
  }
  // Redraw the times every half minute, asking for live ones only when a ride is close and the page is on screen.
  async function tick() {
    const c = clean(store().commute); if (!whole(c) || !IX || EDIT) return;
    const w = work(c, DIR);
    if (w.today && w.ways.some(x => x.rows.length && x.rows[0].dep - w.m <= LIVE_FROM)) await live([...new Set(c.ways.map(x => IX.routes[x.r]?.[2] === "T" ? "train" : "bus"))]);
    if (!EDIT && body() && !body().contains(document.activeElement)) draw(); else if (!EDIT && document.querySelector("#bzRows h2")) { const at = document.activeElement?.closest?.("[data-bz-dir], [data-bz-all]"), q = at && (at.dataset.bzDir ? `[data-bz-dir="${at.dataset.bzDir}"]` : `[data-bz-all="${at.dataset.bzAll}"]`); draw(); q && body().querySelector(q)?.focus({preventScroll: true}); }
  }
  async function start(alerts) {
    ALERTS = alerts || [];
    style();
    const link = sessionStorage.fpCommute; delete sessionStorage.fpCommute;   // opened from a setup link (static.js)
    if (link) try { const n = unpack(link); if (!whole(n)) throw 0; put(n); toast("Your commute is set up"); } catch (e) { toast("That setup link didn't work"); }
    const c = clean(store().commute);
    try { await (whole(c) ? ready(c) : index()); } catch (e) {}
    draw(); await tick();
    clearInterval(timer); timer = setInterval(() => box() ? document.hidden || tick() : clearInterval(timer), 30000);
  }
  // One line on Today: from two hours before you'd leave until your latest, and around the end of work. Nothing the rest of the day.
  async function today(el) {
    const c = clean(store().commute); if (!el || !whole(c)) return;
    clearTimeout(lineTimer); lineTimer = setTimeout(() => el.isConnected && today(el).catch(() => {}), 60000);
    await ready(c); let w = work(c); if (!w.today || !w.top) return el.replaceChildren();
    const on = () => w.dir === "out" ? w.top.r.leave - w.m <= 120 && w.m <= min(c.late) : w.m >= min(c.off) - 75 && w.m <= min(c.off) + 60; if (!on()) return el.replaceChildren();
    if (w.top.r.dep - w.m <= LIVE_FROM) { await live([...new Set(c.ways.map(x => IX.routes[x.r]?.[2] === "T" ? "train" : "bus"))]); w = work(c); }
    if (!el.isConnected || !w.top) return;
    style(); const r = w.top.r; el.innerHTML = `<p class="bz-line"><span><b>${esc(head(w.top, w))}</b> at ${ap(r.dep)}${r.live ? ` (${said(r)})` : ""}. ${w.dir === "out" ? "In" : "Home"} by ${clock(r.in)}</span><button data-view="town">All times</button></p>`;
  }

  const top = () => { box()?.scrollIntoView(); const h = body()?.querySelector("h2"); if (h) { h.tabIndex = -1; h.style.outline = "0"; h.focus({preventScroll: true}); } };   // the form is long: come back to the card
  const setWay = (i, f) => { f(EDIT.ways[i]); };
  document.addEventListener("click", async e => {
    const q = s => e.target.closest?.(s); let x;
    if (x = q("[data-bz-dir]")) { DIR = x.dataset.bzDir; ALL = {}; draw(); tick(); }
    else if (x = q("[data-bz-all]")) { ALL[x.dataset.bzAll] = !ALL[x.dataset.bzAll]; draw(); }
    else if (x = q("[data-bz-way]")) { const [i, d] = x.dataset.bzWay.split("."); setWay(i, w => { if (w.d !== d) { w.d = d; w.out = ["", ""]; w.back = ["", ""]; } }); draw(); }
    else if (x = q("[data-bz-how]")) { const [i, k] = x.dataset.bzHow.split("."); setWay(i, w => { w.k = k; }); draw(); }
    else if (x = q("[data-bz-drop]")) { EDIT.ways.splice(+x.dataset.bzDrop, 1); draw(); }
    else if (x = q("[data-bz]")) {
      const k = x.dataset.bz, had = store().commute;
      if (k === "edit") { const c = clean(had) || clean({by: "09:00", late: "09:00", off: "17:00", early: 0, ways: [{}]}); if (!c.ways.length) c.ways = clean({ways: [{}]}).ways; EDIT = c; draw(); body()?.querySelector("h2")?.scrollIntoView({block: "nearest"}); }
      if (k === "cancel") { EDIT = null; draw(); top(); }
      if (k === "add") { EDIT.ways.push(clean({ways: [{}]}).ways[0]); draw("bzr" + (EDIT.ways.length - 1)); }
      if (k === "clear") { EDIT = null; put(undefined); draw(); toast("Commute removed", () => { put(had); draw(); }); }
      if (k === "copy") { const l = location.origin + location.pathname + "#commute=" + pack(clean(had)); try { await navigator.clipboard.writeText(l); toast("Copied. Open it once on your other device."); } catch (err) { const i = document.querySelector("#bzpaste"); i.closest("details").open = true; i.value = l; i.select(); toast("Copy it from the box below"); } }
      if (k === "paste") { try { const c = unpack(document.querySelector("#bzpaste").value); if (!whole(c)) throw 0; put(c); EDIT = null; await ready(c); draw(); tick(); toast("Your commute is set up"); } catch (err) { toast("That isn't a working setup link"); } }
    }
  });
  document.addEventListener("change", async e => {
    const p = e.target.dataset?.bzSet; if (!p || !EDIT) return;
    const v = e.target.value, [i, part, n] = p.split(".");
    if (part === undefined) { if (v !== "") EDIT[p] = p === "early" ? num(v, 0, 120) : v; return; }
    const w = EDIT.ways[i];
    if (part === "home" || part === "work") { w[part] = num(v, w[part], 120); return; }
    if (part === "r") { w.r = v; w.out = ["", ""]; w.back = ["", ""]; if (v) { try { const f = await line(v); if (!f.dir[w.d]) w.d = Object.keys(f.dir)[0]; } catch (err) { w.r = ""; toast("Couldn't load that line. Try again."); } } }
    else {
      w[part][n] = v; const f = F[w.r];
      if (part === "out" && n === "0") { w.out[1] = ""; w.back = ["", ""]; }
      if (part === "out" && n === "1") w.back = [nearest(f, flip(w.d), w.out[1]), nearest(f, flip(w.d), w.out[0])];   // across the street is the usual guess; change it if not
      if (part === "back" && n === "0") { const s = (f.dir[flip(w.d)]?.s || []).map(k => f.stops[k][0]); if (s.indexOf(w.back[1]) <= s.indexOf(v)) w.back[1] = ""; }
    }
    draw(e.target.id);
  });
  document.addEventListener("submit", async e => {
    if (!e.target.matches?.(".bz-form")) return; e.preventDefault();
    const c = clean(EDIT); if (!whole(c)) return toast("Pick a line and all four stops for each way first");
    put(c); EDIT = null; DIR = ""; await ready(c).catch(() => {}); draw(); top(); tick(); toast("Saved in this browser");
  });
  window.BUS = {slot: () => `<section id="bz"><span class="kicker">Your commute</span><div id="bzBody"><p class="dim" role="status">Getting the timetable…</p></div></section>`, start, today, _t: {clean, whole, pack, unpack, rides, when, plan, decode, mark, clock, min}};
})();
