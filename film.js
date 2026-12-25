// At the Movies, loaded only when its tab is opened: old movies on Pittsburgh's big screens, what's in theaters
// with its gross next to its budget, the awards race, and a taste trainer for movies and shows.
// The data is data/film.json (made by film.py) and flix.json (the trainer's list: titles, years, makers and
// one-word descriptions written for Front Page). Your taste is fpState.flix {m|t: {th, n, seen, t}}, so Sync carries it.
// Shares the page's globals (DATA, VERSION, esc, toast).
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0");
  const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const at = s => new Date(s + "T12:00"), md = s => at(s).toLocaleDateString("en-US", {month: "short", day: "numeric"});
  const dayName = s => s === plus(0) ? "Today" : s === plus(1) ? "Tomorrow" : at(s).toLocaleDateString("en-US", {weekday: "short"}) + " " + at(s).getDate();
  const ext = (u, t, c = "") => /^https:\/\//.test(u || "") ? `<a ${c} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  const cash = n => n >= 1e9 ? "$" + (n / 1e9).toFixed(2).replace(/0$/, "") + " billion" : n >= 1e6 ? "$" + (n / 1e6 >= 20 ? Math.round(n / 1e6) : +(n / 1e6).toFixed(1)) + " million" : "$" + Math.round(n).toLocaleString("en-US");

  document.head.insertAdjacentHTML("beforeend", `<style>
  .fm { display:grid; grid-template-columns:minmax(0, 1.25fr) minmax(0, 1fr); gap:0 44px; } .fm > * { min-width:0; }
  .fm section { padding:22px 0; border-top:1px solid var(--line); } .fm > div > section:first-child { border-top:0; padding-top:6px; } .fm .wide { grid-column:1 / -1; }
  .fm h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .fm h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:18px 0 4px; }
  .fm .dim { color:var(--dim); font-size:14px; line-height:1.5; margin:0 0 10px; } .fm a { color:inherit; text-decoration-color:var(--line); text-underline-offset:3px; } .fm .dim a { color:var(--link); }
  .fm ul { list-style:none; margin:0; padding:0; } .fm li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .fm li:first-child { border-top:0; }
  .fm li b { display:block; font:600 17px/1.3 var(--serif); } .fm li b a { text-decoration:none; } .fm li b a:hover { text-decoration:underline; } .fm li span { color:var(--dim); font-size:14px; line-height:1.45; }
  .fm-pick { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .fm-pick button, .fm-pick a, .fm .more { display:inline-flex; align-items:center; min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; text-decoration:none; }
  .fm-pick button[aria-pressed=true] { background:var(--accent); border-color:var(--accent); color:var(--bg); }
  .fm .tm { display:inline-block; padding:2px 8px; margin:4px 4px 0 0; border-radius:6px; background:var(--accent-soft); color:var(--text) !important; font-weight:600; }
  .fm-bar { position:relative; height:8px; margin:8px 0 4px; border-radius:999px; background:var(--sunk); overflow:hidden; } .fm-bar i { display:block; height:100%; border-radius:999px; background:var(--accent); } .fm-bar u { position:absolute; top:0; bottom:0; left:40%; width:2px; background:var(--text); }
  .fm-duel { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin:14px 0 6px; } .fm-duel > div { min-width:0; text-align:center; }
  .fm-card { display:block; width:100%; padding:0; border:1px solid var(--line); border-radius:var(--r); background:var(--panel); color:var(--text); cursor:pointer; overflow:hidden; font:inherit; transition:transform .15s, border-color .15s; } .fm-card:hover { border-color:var(--accent); transform:translateY(-2px); }
  .fm-card .p { display:grid; place-items:center; aspect-ratio:2/3; background:var(--sunk); padding:0; } .fm-card img { width:100%; height:100%; object-fit:contain; } .fm-card b { display:block; font:600 17px/1.25 var(--serif); padding:10px 10px 2px; } .fm-card span { display:block; color:var(--dim); font-size:13px; padding:0 10px 12px; }
  .fm .dim > .fm-un { display:block; padding:0; } .fm-un { min-height:40px; border:0; background:none; color:var(--dim); font:500 14px var(--sans); cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
  .fm-two { display:grid; grid-template-columns:72px minmax(0, 1fr); gap:14px; align-items:start; } .fm-two img, .fm-two i { width:72px; aspect-ratio:2/3; object-fit:cover; border-radius:6px; background:var(--sunk); display:block; } .fm-two .fm-un { padding:0 14px 0 0; }
  .fm-wrap { overflow-x:auto; margin:12px 0; } .fm table { border-collapse:collapse; font-size:14px; width:100%; } .fm th, .fm td { padding:9px 8px; border-top:1px solid var(--line); text-align:center; } .fm thead th { border-top:0; font:600 12px/1.3 var(--sans); color:var(--dim); vertical-align:bottom; }
  .fm tbody th { position:sticky; left:0; background:var(--bg); text-align:left; font:600 16px/1.25 var(--serif); min-width:140px; max-width:220px; } .fm tbody th a { text-decoration:none; }
  .fm .won, .fm .nom { display:inline-block; width:16px; height:16px; border-radius:50%; border:2px solid var(--accent); vertical-align:middle; } .fm .won { background:var(--accent); } .fm td em { color:var(--dim); font-style:normal; }
  .fm button:focus-visible, .fm a:focus-visible, .fm-wrap:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (max-width:900px) { .fm { display:block; } .fm > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } }
  @media (prefers-reduced-motion: reduce) { .fm-card { transition:none; } }
  </style>`);

  let F = null, X = null, load = null, loadX = null, DAY = "", CAT = "p", KIND = "m", ALL = {}, PAIR = null, WAS = null;
  const POST = {};   // movie -> poster, from Wikipedia
  const get = () => load || (load = fetch("data/film.json?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => F = j).catch(() => { load = null; return null; }));
  const getX = () => loadX || (loadX = fetch("flix.json?v=" + VERSION).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => X = j).catch(() => { loadX = null; return null; }));
  const more = (k, n, max) => n > max && !ALL[k] ? `<button class="more" data-fm-all="${k}">Show all ${n}</button>` : "";

  // ---- the big screen
  const hm = t => { const m = t.match(/(\d+):(\d+) ([ap])/); return (m[1] % 12 + (m[3] === "p" ? 12 : 0)) * 60 + +m[2]; };
  // One day's films at Row House, earliest first, leaving out times that have passed.
  function onDay(items, day, now = new Date()) {
    const cut = day === iso(now) ? now.getHours() * 60 + now.getMinutes() : -1;
    return items.map(f => ({f, times: ((f.d.find(d => d[0] === day) || [])[1] || []).filter(t => hm(t) >= cut)})).filter(x => x.times.length).sort((a, b) => a.f.new - b.f.new || hm(a.times[0]) - hm(b.times[0]));
  }
  function screensHTML() {
    const all = F.screens?.items || [], days = [...new Set(all.flatMap(f => f.d.map(d => d[0])))].filter(d => d >= plus(0) && onDay(all, d).length).sort();
    if (!days.length) return "";
    if (!days.includes(DAY)) DAY = days[0];
    const har = (F.harris || []).filter(e => (e.d || []).some(d => d[0] === DAY) || (e.r && e.r[0] <= DAY && e.r[1] >= DAY));
    return `<section><span class="kicker">Old movies, big screen</span><h2>At Row House Cinemas</h2><p class="dim">Lawrenceville and Hollywood (Dormont). Tap a film for tickets.</p>
      <div class="fm-pick" role="group" aria-label="Day">${days.map(d => `<button data-fm-day="${d}" aria-pressed="${d === DAY}">${dayName(d)}</button>`).join("")}</div>
      <ul>${onDay(all, DAY).map(({f, times}) => `<li><b>${ext(f.u, esc(f.t))}</b><span>${esc(f.h)}${f.new ? " · new release" : f.s.length ? " · " + f.s.map(esc).join(", ") : ""}</span><br>${times.map(t => `<span class="tm">${esc(t.replace(":00", ""))}</span>`).join("")}</li>`).join("")}
      ${har.map(e => `<li><b>${ext(e.u, esc(e.t))}</b><span>${esc(e.p || "Downtown")} · from the Downtown calendar</span></li>`).join("")}</ul></section>`;
  }

  // ---- in theaters, and the money
  const HOUSES = [["Phoenix, Bridgeville", "https://www.phoenixtheatres.com/theatre-tickets/"], ["AMC Waterfront", "https://www.amctheatres.com/movie-theatres/pittsburgh/amc-waterfront-22/showtimes"], ["Cinemark North Hills, McCandless Crossing", "https://www.cinemark.com/theatres/pa-pittsburgh/cinemark-north-hills-and-xd"]];
  // Theaters keep roughly half of every ticket, so a film usually needs about 2.5 times its budget to come out ahead.
  function verdict(f, today = plus(0)) {
    if (!f.b) return "";
    const x = f.g / f.b[1], days = (at(today) - at(f.day)) / 864e5;
    return x >= 2.5 ? "Likely in profit from theaters alone" : x >= 1 ? "Past its budget, short of the usual 2.5 times it takes to profit" : days < 10 ? "Too early to call" : "Still below its budget";
  }
  function moneyHTML() {
    const m = F.money, first = m?.first?.length ? m.first[m.first.length - 1] : null, list = m?.items || [], show = ALL.mo ? list : list.slice(0, 6);
    const cost = f => f.b ? `cost ${f.b[0] < f.b[1] ? cash(f.b[0]).replace(/ (million|billion)$/, (x, u) => cash(f.b[1]).endsWith(u) ? "" : x) + " to " + cash(f.b[1]) : cash(f.b[1])}` : "budget not reported";
    return `<section><span class="kicker">In theaters</span><h2>Showtimes near you</h2>
      <p class="dim">The big theaters don't let other sites list their times, so these open each one's own page.</p>
      <div class="fm-pick">${HOUSES.map(([n, u]) => ext(u, esc(n) + " &#8599;")).join("")}</div>
      ${list.length ? `<h3>What it made, next to what it cost</h3>${first ? `<p class="dim">Number one the weekend ending ${md(first[0])}: <b>${esc(first[1])}</b>, ${cash(first[2])} in North America.</p>` : ""}
      <ul>${show.map(f => `<li><b>${ext(f.u, esc(f.t))}</b><span>${cash(f.g)} worldwide, ${cost(f)}${f.wk ? `. Up ${cash(f.wk)} in the last week` : ""}</span>${f.b ? `<div class="fm-bar" aria-hidden="true"><i style="width:${Math.max(2, Math.min(100, f.g / f.b[1] * 40)).toFixed(0)}%"></i><u></u></div>` : "<br>"}<span>${esc(verdict(f))}${f.b ? " · " : ""}opened ${md(f.day)}</span></li>`).join("")}</ul>${more("mo", list.length, 6)}
      <p class="dim" style="margin-top:10px">The line across each bar marks the budget. A full bar is 2.5 times the budget, the usual rule of thumb for profit. Figures from ${ext("https://en.wikipedia.org/wiki/2026_in_film", "Wikipedia")}, which cites Box Office Mojo and The Numbers.</p>` : ""}
      ${(m?.soon || []).length ? `<h3>Opening soon</h3><ul>${(ALL.so ? m.soon : m.soon.filter(f => f.day > plus(0)).slice(0, 4)).map(f => `<li><b>${ext(f.u, esc(f.t))}</b><span>${dayName(f.day) === "Tomorrow" ? "Tomorrow" : md(f.day)}</span></li>`).join("")}</ul>${more("so", m.soon.length, 4)}` : ""}</section>`;
  }

  // ---- the awards race
  const CATS = [["p", "Picture"], ["s", "Screenplay"], ["d", "Director"]];
  function race(items, shows, cat) {
    const cols = shows.filter(s => items.some(f => f.a[s.n]?.[cat]));
    const sum = f => cols.reduce((n, s) => n + [0, 1, 3][f.a[s.n]?.[cat] || 0], 0);
    return {cols, rows: items.filter(f => sum(f)).sort((a, b) => sum(b) - sum(a) || a.t.localeCompare(b.t))};
  }
  function awardsHTML() {
    const a = F.awards; if (!a) return "";
    const {cols, rows} = race(a.items, a.shows, CAT), show = ALL.aw ? rows : rows.slice(0, 10), next = a.shows.filter(s => s.day >= plus(0)).sort((x, y) => x.day < y.day ? -1 : 1);
    const cell = v => v === 2 ? `<span class="won" role="img" aria-label="Won"></span>` : v ? `<span class="nom" role="img" aria-label="Nominated"></span>` : `<em aria-label="No">·</em>`;
    return `<section class="wide"><span class="kicker">The awards race</span><h2>Who's winning what, for the films of ${a.year}</h2>
      <div class="fm-pick" role="group" aria-label="Category">${CATS.map(([c, n]) => `<button data-fm-cat="${c}" aria-pressed="${c === CAT}">${n}</button>`).join("")}</div>
      ${rows.length ? `<div class="fm-wrap" tabindex="0" role="region" aria-label="Awards table, scrolls sideways"><table><thead><tr><th scope="col" style="text-align:left">Film</th>${cols.map(s => `<th scope="col" title="${esc(s.full)}">${ext(s.u, esc(s.n))}</th>`).join("")}</tr></thead>
        <tbody>${show.map(f => `<tr><th scope="row">${ext(f.u, esc(f.t))}</th>${cols.map(s => `<td>${cell(f.a[s.n]?.[CAT])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${more("aw", rows.length, 10)}` : `<p class="dim">Nothing given out in this category yet.</p>`}
      <p class="dim" style="margin-top:12px"><span class="won"></span> won &nbsp; <span class="nom"></span> nominated.${next.length ? " Next: " + next.slice(0, 4).map(s => `${esc(s.full)} ${md(s.day)}`).join(", ") + "." : ""} From each award's Wikipedia page, so a brand new result can take a day.</p></section>`;
  }

  // ---- your taste
  const TAG = {slow: "slow burns", fast: "fast ones", dark: "dark ones", talky: "great talk", strange: "strange ones", tense: "tension", stylish: "style", warm: "warm ones", sad: "sad ones", character: "character studies", true: "true stories", scifi: "science fiction", twisty: "twists", antihero: "antiheroes", foreign: "foreign ones", funny: "funny ones", family: "families", money: "money", war: "war", western: "westerns",
    epic: "epics", period: "period pieces", romance: "romance", crime: "crime", mystery: "mysteries", satire: "satire", horror: "horror", violent: "violent ones", action: "action", adventure: "adventure", politics: "politics", ensemble: "big casts", pittsburgh: "Pittsburgh", night: "one long night", snow: "snow", music: "music", hollywood: "show business", animated: "animation", wonder: "wonder", faith: "faith and doubt", sports: "sports", nuclear: "nuclear stories", heist: "heists"};
  const RATE = {tag: 0.35, by: 0.5, era: 0.2}, CAP = 2.5;
  const item = r => ({t: r[0], y: r[1], by: r[2], tags: r[3].split(" "), w: r[4], img: r[5], id: r[0] + "|" + r[1]});
  const feats = x => [...x.tags.map(t => "tag:" + t), "by:" + x.by, "era:" + Math.floor(x.y / 10) * 10];
  const rate = (V, x) => { const fs = feats(x), tg = fs.filter(f => f.startsWith("tag:")); return tg.reduce((n, f) => n + (V.th[f] || 0), 0) / Math.sqrt(tg.length) + fs.filter(f => !f.startsWith("tag:")).reduce((n, f) => n + (V.th[f] || 0), 0); };
  // A choice moves only what set the two apart, and moves it more when it was a surprise.
  function learn(V, win, lose) {
    const a = feats(win), b = feats(lose), g = 1 - 1 / (1 + Math.exp(rate(V, lose) - rate(V, win)));
    const step = (f, d) => V.th[f] = +Math.max(-CAP, Math.min(CAP, (V.th[f] || 0) + d * RATE[f.split(":")[0]] * g)).toFixed(3);
    a.filter(f => !b.includes(f)).forEach(f => step(f, 1)); b.filter(f => !a.includes(f)).forEach(f => step(f, -1));
  }
  const st = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  const taste = k => { const v = (st().flix || {})[k] || {}; return {th: v.th || {}, n: v.n || 0, seen: v.seen || {}}; };   // seen: 1 = you know it, 0 = you haven't seen it
  function keep(k, V) { const s = st(); s.flix = s.flix || {}; s.flix[k] = {...V, t: Date.now()}; s.updated = Date.now(); try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); } }
  const list = k => X[k].map(item);
  // Two to compare: never one you haven't seen, fresh ones first, and close enough in score to be a real question.
  function deal(all, V, hold) {
    const ok = all.filter(x => V.seen[x.id] !== 0 && !(hold && x.id === hold.id) && !(WAS || []).includes(x.id)), fresh = ok.filter(x => !(x.id in V.seen)), from = fresh.length > 8 || Math.random() < 0.5 && fresh.length ? fresh : ok;
    const any = a => a[Math.floor(Math.random() * a.length)], one = hold || any(from); if (!one) return null;
    const rest = (from.length > 4 ? from : ok).filter(x => x.id !== one.id).sort(() => Math.random() - 0.5).slice(0, 12).sort((a, b) => Math.abs(rate(V, a) - rate(V, one)) - Math.abs(rate(V, b) - rate(V, one)));
    return rest.length ? [one, rest[0]] : null;
  }
  // What you keep choosing, strongest first. Only what a title really has goes in its reason.
  const liked = (V, x) => x.tags.filter(t => (V.th["tag:" + t] || 0) > 0.12).sort((a, b) => V.th["tag:" + b] - V.th["tag:" + a]).slice(0, 2).map(t => TAG[t] || t);
  const picks = (all, V, n = 5) => all.filter(x => V.seen[x.id] !== 1).map(x => [x, rate(V, x)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  // A double feature: something you know with something you don't, sharing the rarest things, years apart.
  function double(all, V) {
    const many = {}; all.forEach(x => x.tags.forEach(t => many[t] = (many[t] || 0) + 1));
    const top = all.filter(x => V.seen[x.id] === 1).sort((a, b) => rate(V, b) - rate(V, a)).slice(0, 14), add = picks(all, V, 30);
    let best = null;
    for (const a of top) for (const b of add) {
      const both = a.tags.filter(t => b.tags.includes(t)); if (both.length < 2 || a.by === b.by) continue;
      const s = both.reduce((n, t) => n + 1 / Math.sqrt(many[t]), 0) + Math.min(30, Math.abs(a.y - b.y)) / 60 + rate(V, b) * 0.3 + ((a.t.length * 7 + b.t.length * 13 + new Date().getDate() * 5) % 10) / 25;
      if (!best || s > best.s) best = {a, b, s, both: both.sort((p, q) => many[p] - many[q]).slice(0, 2).map(t => TAG[t] || t)};
    }
    return best;
  }
  const url = x => KIND === "m" ? "https://en.wikipedia.org/wiki/" + encodeURIComponent((x.w || x.t).replace(/ /g, "_")) : "https://www.tvmaze.com/shows/" + x.w;
  const pic = x => x.img ? "https://static.tvmaze.com/uploads/images/medium_portrait/" + x.img + ".jpg" : POST[x.w || x.t] || "";
  async function posters(xs) {
    const need = [...new Set(xs.filter(x => !x.img && !((x.w || x.t) in POST)).map(x => x.w || x.t))]; if (!need.length) return;
    need.forEach(t => POST[t] = "");
    try {
      const j = await (await fetch("https://en.wikipedia.org/w/api.php?" + new URLSearchParams({action: "query", format: "json", formatversion: 2, origin: "*", redirects: 1, prop: "pageimages", piprop: "thumbnail", pithumbsize: 330, pilicense: "any", pilimit: 50, titles: need.slice(0, 50).join("|")}), {headers: {"Api-User-Agent": "FrontPage/1"}})).json();
      const to = {}; [...(j.query.normalized || []), ...(j.query.redirects || [])].forEach(r => to[r.from] = r.to);
      const by = Object.fromEntries(j.query.pages.map(p => [p.title, p.thumbnail?.source || ""]));
      need.forEach(t => { let k = t; for (let i = 0; i < 3 && to[k]; i++) k = to[k]; POST[t] = by[k] || ""; });
      document.querySelectorAll(".fm [data-p]").forEach(el => { const s = POST[el.dataset.p]; if (s && !el.firstChild) el.innerHTML = `<img src="${esc(s)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">`; });
    } catch (e) { need.forEach(t => delete POST[t]); }
  }
  const face = (x, tag) => { const s = pic(x); return `<${tag} ${tag === "i" ? "" : 'class="p"'} ${x.img ? "" : `data-p="${esc(x.w || x.t)}"`}>${s ? `<img src="${esc(s)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</${tag}>`; };
  function tasteHTML() {
    if (!X) return `<section id="fmTaste"><span class="kicker">Your taste</span><h2>This or that</h2><p class="dim" role="status">Loading…</p></section>`;
    const V = taste(KIND), all = list(KIND), what = KIND === "m" ? "movie" : "show";
    if (!PAIR || PAIR.k !== KIND) { const p = deal(all, V); PAIR = p && {k: KIND, p}; }
    const card = (x, i) => `<div><button class="fm-card" data-fm-win="${i}" aria-label="${esc(x.t)}, ${x.y}: I like this one more">${face(x, "div")}<b>${esc(x.t)}</b><span>${x.y} · ${esc(x.by)}</span></button><button class="fm-un" data-fm-un="${i}" aria-label="Haven't seen ${esc(x.t)}">Haven't seen it</button></div>`;
    const known = V.n >= 8, dbl = known && double(all, V), sug = known ? picks(all, V, 5).filter(x => !dbl || x.id !== dbl.b.id).slice(0, 4) : [];
    const row = (x, why) => `<li class="fm-two">${face(x, "i")}<div><b>${ext(url(x), esc(x.t))}</b><span>${x.y} · ${esc(x.by)}${why ? "<br>" + why : ""}</span>${V.seen[x.id] === 1 ? "" : `<br><button class="fm-un" data-fm-seen="${esc(x.id)}">I've seen it</button>`}</div></li>`;
    const up = Object.entries(V.th).filter(([f, v]) => f.startsWith("tag:") && v > 0.25).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f]) => TAG[f.slice(4)] || f.slice(4));
    return `<section id="fmTaste"><span class="kicker">Your taste</span><h2>Which do you like more?</h2>
      <div class="fm-pick" role="group" aria-label="Movies or shows"><button data-fm-kind="m" aria-pressed="${KIND === "m"}">Movies</button><button data-fm-kind="t" aria-pressed="${KIND === "t"}">TV shows</button></div>
      ${PAIR ? `<div class="fm-duel">${PAIR.p.map(card).join("")}</div>` : `<p class="dim">You've told me you haven't seen most of these. Your picks are below.</p>`}
      <p class="dim" aria-live="polite">${known ? `${V.n} choices so far.${up.length ? " You lean toward " + up.join(", ") + "." : ""}` : V.n ? `${8 - V.n} more and you'll get a double feature and some picks.` : `Eight choices gets you a double feature and some picks. It only learns from what you tap here.`}${V.n || Object.keys(V.seen).length ? ` <button class="fm-un" data-fm-reset>Start over</button>` : ""}</p>
      ${dbl ? `<h3>${KIND === "m" ? "Tonight's double feature" : "Go from one to the other"}</h3><ul>${row(dbl.a, "You know this one")}${row(dbl.b, `Goes with it: both have ${dbl.both.map(esc).join(" and ")}`)}</ul>` : ""}
      ${sug.length ? `<h3>${KIND === "m" ? "Movies" : "Shows"} you might love</h3><ul>${sug.map(x => { const w = liked(V, x); return row(x, w.length ? "Because you like " + w.map(esc).join(" and ") : ""); }).join("")}</ul>` : ""}
      <p class="dim" style="margin-top:10px">${KIND === "m" ? "188 movies. Posters from Wikipedia." : `105 shows. Pictures from ${ext("https://www.tvmaze.com/", "TVmaze")} (CC BY-SA).`} The one-word descriptions behind your ${what} picks were written by Claude for Front Page.</p></section>`;
  }
  function redo(focus) {
    const el = $1("#fmTaste"); if (!el) return; el.outerHTML = tasteHTML();
    if (focus) $1(focus)?.focus({preventScroll: true});
    if (X && KIND === "m") { const V = taste("m"), all = list("m"), d = V.n >= 8 && double(all, V); posters([...(PAIR?.p || []), ...(d ? [d.a, d.b] : []), ...(V.n >= 8 ? picks(all, V, 5) : []), ...all.sort(() => Math.random() - 0.5).slice(0, 8)]); }
  }

  function draw() {
    const l = $1("#list"); if (!l) return;
    const wide = F && awardsHTML();
    l.innerHTML = `<header class="mast"><span class="kicker">Now showing</span><h1>At the Movies</h1><p class="tag">Old movies on big screens, what made money, who's winning, and what to watch tonight</p></header>` +
      (F ? `<div class="fm"><div>${screensHTML()}${moneyHTML()}</div><div>${tasteHTML()}</div>${wide}</div>` : `<div class="empty">Couldn't load this page. Check your connection and try again.</div>`);
    if (F && !X) getX().then(() => $1("#view").value === "film" && redo()); else if (F) redo();
  }
  function open() {
    if (!F) $1("#list").innerHTML = `<p class="empty" role="status">Dimming the lights…</p>`;
    else if ($1("#list .fm")?.contains(document.activeElement)) return;   // don't redraw under someone using it
    get().then(() => $1("#view").value === "film" && draw());
  }
  document.addEventListener("click", e => {
    const q = s => e.target.closest?.(s); let x;
    if (!q(".fm")) return;
    if (x = q("[data-fm-day]")) { DAY = x.dataset.fmDay; draw(); $1(`[data-fm-day="${DAY}"]`)?.focus({preventScroll: true}); }
    else if (x = q("[data-fm-cat]")) { CAT = x.dataset.fmCat; ALL.aw = 0; $1(".fm .wide").outerHTML = awardsHTML(); $1(`[data-fm-cat="${CAT}"]`).focus({preventScroll: true}); }
    else if (x = q("[data-fm-all]")) { ALL[x.dataset.fmAll] = 1; x.dataset.fmAll === "aw" ? $1(".fm .wide").outerHTML = awardsHTML() : draw(); }
    else if (x = q("[data-fm-kind]")) { KIND = x.dataset.fmKind; PAIR = WAS = null; redo(`[data-fm-kind="${KIND}"]`); }
    else if ((x = q("[data-fm-win]")) && PAIR) {
      const i = +x.dataset.fmWin, V = taste(KIND), [win, lose] = [PAIR.p[i], PAIR.p[1 - i]];
      learn(V, win, lose); V.n++; V.seen[win.id] = V.seen[lose.id] = 1; keep(KIND, V); WAS = PAIR.p.map(p => p.id); PAIR = null; redo(`[data-fm-win="${i}"]`);
    }
    else if ((x = q("[data-fm-un]")) && PAIR) {
      const i = +x.dataset.fmUn, V = taste(KIND), other = PAIR.p[1 - i]; V.seen[PAIR.p[i].id] = 0; keep(KIND, V);
      const p = deal(list(KIND), V, other); PAIR = p && {k: KIND, p: i ? p : [p[1], p[0]]}; redo(`[data-fm-un="${i}"]`);
    }
    else if (x = q("[data-fm-seen]")) { const V = taste(KIND); V.seen[x.dataset.fmSeen] = 1; keep(KIND, V); redo("#fmTaste h3"); }
    else if (q("[data-fm-reset]")) { const k = KIND, old = taste(k); keep(k, {th: {}, n: 0, seen: {}}); PAIR = null; redo(`[data-fm-win="0"]`); toast("Started over", () => { keep(k, old); PAIR = null; redo(); }); }
  });
  window.film = {open, _t: {onDay, verdict, race, learn, rate, deal, picks, double, item, cash}};
})();
