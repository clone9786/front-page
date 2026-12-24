// Mission Control, loaded only when its tab is opened: tonight's sky over Pittsburgh, rocket launches, deep space
// probes, which AI leads at what, who lost your data, fixes for your devices, and a five-minute Python puzzle.
// Data is data/mission.json (made by mission.py) and puzzles.json. The sky is worked out here.
// Shares the page's globals (DATA, VERSION, esc, toast). Your devices are in localStorage.fpStuff, this browser only.
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0"), DAY = 864e5, MIN = 6e4;
  const ext = (u, t, c = "") => /^https:\/\//.test(u || "") ? `<a ${c} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;
  const clock = t => new Date(t).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"}), day0 = t => new Date(t).setHours(0, 0, 0, 0);
  const near = t => { const n = Math.round((day0(t) - day0(Date.now())) / DAY); return n === 0 ? (new Date(t).getHours() >= 17 ? "Tonight" : "Today") : n === 1 ? "Tomorrow" : new Date(t).toLocaleDateString("en-US", n < 7 ? {weekday: "long"} : {month: "short", day: "numeric"}); };
  const date = s => new Date(s + "T12:00").toLocaleDateString("en-US", {month: "short", day: "numeric"});

  // ---- where things are in the sky. Good to well under a degree, which is plenty for "look south at nine".
  const R = Math.PI / 180, mod = (x, n = 360) => ((x % n) + n) % n, sin = d => Math.sin(d * R), cos = d => Math.cos(d * R);
  const J2000 = Date.UTC(2000, 0, 1, 12), days = t => (t - J2000) / DAY;
  // JPL's approximate elements, 1800 to 2050: a, e, I, L, long. of perihelion, node, and each one's change per century.
  const EL = {
    Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]};
  function helio(name, t) {
    const T = days(t) / 36525, p = EL[name], [a, e, I, L, w, O] = [0, 1, 2, 3, 4, 5].map(i => p[i] + p[i + 6] * T), M = mod(L - w + 180) - 180;
    let E = M; for (let i = 0; i < 8; i++) E -= (E - e / R * sin(E) - M) / (1 - e * cos(E));
    const x = a * (cos(E) - e), y = a * Math.sqrt(1 - e * e) * sin(E), o = w - O;
    return [(cos(o) * cos(O) - sin(o) * sin(O) * cos(I)) * x + (-sin(o) * cos(O) - cos(o) * sin(O) * cos(I)) * y, (cos(o) * sin(O) + sin(o) * cos(O) * cos(I)) * x + (-sin(o) * sin(O) + cos(o) * cos(O) * cos(I)) * y, sin(o) * sin(I) * x + cos(o) * sin(I) * y];
  }
  const TILT = 23.4393, ecl = (lon, lat) => [cos(lon) * cos(lat), sin(lon) * cos(lat), sin(lat)];
  const eq = v => [v[0], v[1] * cos(TILT) - v[2] * sin(TILT), v[1] * sin(TILT) + v[2] * cos(TILT)], norm = v => Math.hypot(...v);
  function moonLL(t) {
    const d = days(t), L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d, D = 297.85 + 12.190749 * d, S = 357.529 + 0.98560028 * d;
    return [L + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(S) - 0.114 * sin(2 * F), 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F)];
  }
  const sunV = t => eq(helio("Earth", t).map(x => -x));
  const where = (body, t) => body === "Sun" ? sunV(t) : body === "Moon" ? eq(ecl(...moonLL(t))) : (() => { const e = helio("Earth", t); return eq(helio(body, t).map((x, i) => x - e[i])); })();
  const gmst = t => mod(280.46061837 + 360.98564736629 * days(t));
  // Height above the horizon and compass direction, for a direction in space (the equinox drift since 2000 is about a third of a degree, so it's added).
  function look(v, t, P, drift = true) {
    const ra = mod(Math.atan2(v[1], v[0]) / R + (drift ? days(t) / 36525 * 1.28 : 0)), dec = Math.asin(v[2] / norm(v)) / R, H = gmst(t) + P.lon - ra;
    const alt = Math.asin(sin(P.lat) * sin(dec) + cos(P.lat) * cos(dec) * cos(H)) / R;
    return {alt, az: mod(Math.atan2(-sin(H) * cos(dec), sin(dec) * cos(P.lat) - cos(dec) * cos(H) * sin(P.lat)) / R)};
  }
  const see = (body, t, P) => { const a = look(where(body, t), t, P); if (body === "Moon") a.alt -= 0.95 * cos(a.alt); return a; };
  const DIR = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], dir = az => DIR[Math.round(az / 45) % 8];
  const high = alt => alt < 20 ? "low" : alt < 50 ? "partway up" : alt < 75 ? "high" : "nearly overhead";
  function moon(t) {
    const d = mod(moonLL(t)[0] - (Math.atan2(...[1, 0].map(i => -helio("Earth", t)[i])) / R)), lit = Math.round((1 - cos(d)) * 50);
    return {lit, name: lit < 3 ? "New Moon" : lit > 97 ? "Full Moon" : Math.abs(lit - 50) < 6 ? (d < 180 ? "First quarter Moon" : "Last quarter Moon") : (d < 180 ? "Growing " : "Shrinking ") + (lit > 50 ? "gibbous Moon" : "crescent Moon"), d};
  }
  // The night that's on now or next: from dusk to dawn, when the Sun is 6 degrees down.
  function night(now, P) {
    const h = new Date(now); if (h.getHours() < 8) h.setDate(h.getDate() - 1); h.setHours(12, 0, 0, 0);
    const steps = Array.from({length: 289}, (_, i) => +h + i * 5 * MIN), dark = steps.filter(t => see("Sun", t, P).alt < -6);
    return dark.length ? {from: dark[0], to: dark[dark.length - 1], steps: dark} : null;
  }
  const NOTE = {Venus: "The brightest thing up there after the Moon.", Jupiter: "Very bright and steady. Binoculars show its four big moons.", Saturn: "A steady, pale gold star. A small telescope shows the rings.", Mars: "The orange one.", Mercury: "Hard to catch, so find a flat horizon."};
  function planets(now, P) {
    const N = night(now, P); if (!N) return [];
    return ["Venus", "Jupiter", "Saturn", "Mars", "Mercury"].map(n => {
      const up = N.steps.filter(t => t >= now - 5 * MIN).map(t => ({t, ...see(n, t, P)})).filter(x => x.alt > (n === "Mercury" ? 5 : 10)); if (up.length < 4) return null;
      const best = up.reduce((a, b) => b.alt > a.alt ? b : a);
      return {n, from: up[0].t, to: up[up.length - 1].t, best, dusk: up[0].t <= N.from + 5 * MIN, dawn: up[up.length - 1].t >= N.to - 5 * MIN};
    }).filter(Boolean);
  }
  // Yearly showers: name, peak month and day (the night going into it), meteors an hour in a perfect sky, a word on it.
  const SHOWERS = [["Quadrantids", 1, 4, 100, "A short, sharp peak, best before dawn."], ["Lyrids", 4, 22, 18, "Modest, with the odd bright one."], ["Eta Aquariids", 5, 6, 50, "Bits of Halley's Comet, low before dawn from here."], ["Perseids", 8, 13, 100, "The warm-weather one. Lie back after midnight."],
    ["Orionids", 10, 21, 20, "Halley's Comet again, fast and faint."], ["Leonids", 11, 17, 15, "Usually quiet, very fast."], ["Geminids", 12, 14, 150, "The best of the year, and good from mid-evening."], ["Ursids", 12, 22, 10, "Small and late, right around the solstice."]];
  function shower(now) {
    const y = new Date(now).getFullYear();
    return [y, y + 1].flatMap(Y => SHOWERS.map(([n, m, d, z, x]) => ({n, z, x, t: +new Date(Y, m - 1, d, 2)}))).filter(s => s.t > now - DAY / 2).sort((a, b) => a.t - b.t)[0];
  }

  // ---- the space station: its orbit, turned forward from the latest tracking data (Kepler plus the Earth's bulge), good to about a minute for a few days
  function orbit(tle) {
    const [a, b] = tle, f = (s, i, j) => parseFloat(s.slice(i, j)), yy = f(a, 18, 20), ep = Date.UTC(2000 + yy, 0, 1) + (f(a, 20, 32) - 1) * DAY;
    const nd = f(a, 33, 43), i = f(b, 8, 16), O = f(b, 17, 25), e = parseFloat("0." + b.slice(26, 33).trim()), w = f(b, 34, 42), M = f(b, 43, 51), n = f(b, 52, 63);
    const mu = 398600.4418, Re = 6378.137, J = 0.00108263, n0 = n * 2 * Math.PI / 86400, a1 = Math.cbrt(mu / n0 ** 2), c2 = cos(i) ** 2, d1 = 0.75 * J * (Re / a1) ** 2 * (3 * c2 - 1) / (1 - e * e) ** 1.5, A = a1 * (1 - d1 / 3);
    const k = 1.5 * J * (Re / (A * (1 - e * e))) ** 2 * n * 360, dO = -k * cos(i), dw = k * (2 - 2.5 * sin(i) ** 2);
    return t => {
      const d = (t - ep) / DAY, m = mod(M + n * 360 * d + nd * 360 * d * d), o = w + dw * d, N = O + dO * d; let E = m; for (let j = 0; j < 5; j++) E = m + e / R * sin(E);
      const u = o + Math.atan2(Math.sqrt(1 - e * e) * sin(E), cos(E) - e) / R, r = A * (1 - e * cos(E));
      return [r * (cos(N) * cos(u) - sin(N) * sin(u) * cos(i)), r * (sin(N) * cos(u) + cos(N) * sin(u) * cos(i)), r * sin(u) * sin(i)];
    };
  }
  function passes(tle, now, P, span = 4) {
    const at = orbit(tle), out = [], flat = 1 / 298.257, C = 1 / Math.sqrt(cos(P.lat) ** 2 + (1 - flat) ** 2 * sin(P.lat) ** 2), S = (1 - flat) ** 2 * C;
    const seen = t => {
      const p = at(t), g = gmst(t) + P.lon, me = [6378.137 * C * cos(P.lat) * cos(g), 6378.137 * C * cos(P.lat) * sin(g), 6378.137 * S * sin(P.lat)], a = look(p.map((x, i) => x - me[i]), t, P, false);
      const s = sunV(t), n = norm(s), dot = p.reduce((q, x, i) => q + x * s[i] / n, 0);   // in sunlight unless it's behind the Earth
      return {t, ...a, lit: dot > 0 || Math.sqrt(norm(p) ** 2 - dot * dot) > 6378};
    };
    for (let t = now; t < now + span * DAY; t += MIN) {
      if (seen(t).alt < 8) continue;
      const run = []; for (let q = t - MIN; q < t + 12 * MIN; q += 1e4) { const x = seen(q); if (x.alt >= 10) run.push(x); }
      t += 14 * MIN;
      const lit = run.filter(x => x.lit); if (lit.length < 9 || see("Sun", lit[0].t, P).alt > -5) continue;
      const top = lit.reduce((a, b) => b.alt > a.alt ? b : a); if (top.alt >= 20) out.push({from: lit[0], late: lit[0].t > run[0].t, top, to: lit[lit.length - 1], fades: run[run.length - 1].t > lit[lit.length - 1].t});
    }
    return out;
  }

  document.head.insertAdjacentHTML("beforeend", `<style>
  .mc { display:grid; grid-template-columns:minmax(0, 1.2fr) minmax(0, 1fr); gap:0 44px; } .mc > * { min-width:0; }
  .mc section { padding:22px 0; border-top:1px solid var(--line); } .mc > div > section:first-child { border-top:0; padding-top:6px; }
  .mc h2 { font:700 27px/1.2 var(--serif); margin:6px 0; text-wrap:balance; } .mc h3 { font:600 12px/1.4 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); margin:20px 0 4px; }
  .mc p { font-size:16px; line-height:1.5; margin:0 0 10px; } .mc .dim { color:var(--dim); font-size:14px; } .mc a { color:inherit; text-decoration-color:currentColor; text-underline-offset:3px; } .mc .dim a { color:var(--link); }
  .mc ul { list-style:none; margin:0; padding:0; } .mc li { padding:11px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; } .mc li:first-child { border-top:0; }
  .mc li b { font:600 17px/1.3 var(--serif); } .mc li span, .mc li p { color:var(--dim); font-size:14px; line-height:1.45; margin:0; } .mc li .do { color:var(--text); margin-top:4px; }
  .mc-count { font:700 34px/1.1 var(--serif); font-variant-numeric:tabular-nums; margin:8px 0 4px; } .mc-km { font-variant-numeric:tabular-nums; color:var(--text) !important; }
  .mc-moon { display:flex; gap:14px; align-items:center; margin:8px 0; } .mc-moon svg { flex:0 0 52px; } .mc-moon p { margin:0; }
  .mc-pick { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .mc-pick button, .mc .more, .mc .go { display:inline-flex; align-items:center; min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:500 14px var(--sans); cursor:pointer; }
  .mc-pick button[aria-pressed=true], .mc .go { background:var(--accent); border-color:var(--accent); color:var(--bg); } .mc .alert { color:var(--text) !important; font-weight:600; }
  .mc pre { background:var(--sunk); border-radius:var(--r); padding:14px; margin:10px 0; font:14px/1.5 ui-monospace, Consolas, monospace; white-space:pre-wrap; overflow-wrap:anywhere; }
  .mc form { display:flex; flex-wrap:wrap; gap:8px; margin:10px 0; } .mc input { flex:1 1 160px; min-width:0; min-height:40px; padding:0 14px; border:1px solid var(--line); border-radius:999px; background:var(--panel); color:var(--text); font:16px var(--sans); }
  .mc button:focus-visible, .mc a:focus-visible, .mc input:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  @media (max-width:900px) { .mc { display:block; } .mc > div + div > section:first-child { border-top:1px solid var(--line); padding-top:22px; } }
  </style>`);

  let M = null, load = null, PZ = null, CLOUD = null, LINE = null, SAY = null, ALL = {}, tick = 0;
  const get = () => load || (load = fetch("data/mission.json?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => M = j).catch(() => { load = null; return null; }));
  const old = p => p && Date.now() / 1000 - p.at > 3 * 86400;

  // ---- tonight's sky
  function moonSVG(m) {
    const r = 24, k = cos(m.d), grow = m.d < 180, rx = Math.abs(k) * r, big = k < 0;   // the lit half, then the curve that eats into it or fills past it
    return `<svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24.5" fill="#2b2d3a" stroke="var(--line)"/><path fill="#f3ead2" d="M26 2A24 24 0 0 ${grow ? 1 : 0} 26 50A${rx.toFixed(1)} 24 0 0 ${big === grow ? 1 : 0} 26 2Z"/></svg>`;
  }
  function skyHTML() {
    const P = M.place, now = Date.now(); if (!P?.lat) return "";
    const N = night(now, P), m = moon(N ? (Math.max(now, N.from) + N.to) / 2 : now), pl = planets(now, P), s = shower(now), sm = moon(s.t);
    const isNow = N && now >= N.from && now <= N.to, when = x => x.dusk && x.dawn ? "Up all night" : x.dusk ? `From dark until about ${clock(x.to)}` : x.from <= now ? `Up now, until about ${clock(x.to)}` : `From about ${clock(x.from)}${x.dawn ? " until dawn" : ` to ${clock(x.to)}`}`;
    const cloud = CLOUD && N ? CLOUD.filter(c => c[0] >= Math.max(now - 36e5, N.from) && c[0] <= Math.max(N.from + 5 * 36e5, now + 3 * 36e5)).map(c => c[1]) : [], avg = cloud.length ? cloud.reduce((a, b) => a + b, 0) / cloud.length : null;
    const pass = M.station && now / 1000 - M.station.at < 6 * 86400 ? passes(M.station.tle, now, P) : [];
    const upM = N && N.steps.filter(t => t >= now).find(t => see("Moon", t, P).alt > 3);
    return `<section id="mcSky"><span class="kicker">Look up</span><h2>${isNow ? "The sky right now" : "Tonight's sky"} over ${esc(P.place)}</h2>
      <p class="dim">${N ? isNow ? `Dark until ${clock(N.to)}.` : `Dark by ${clock(N.from)}.` : ""}${avg === null ? "" : ` ${avg < 25 ? "Clear skies" : avg < 60 ? "Some clouds" : avg < 88 ? "Mostly cloudy" : "Clouded over"} in the forecast${avg < 60 ? ", so it's worth a look" : ""}.`}</p>
      <div class="mc-moon">${moonSVG(m)}<p><b>${m.name}</b>, ${m.lit}% lit.${upM ? upM <= now + 6 * MIN || upM <= N.from ? " It's up when it gets dark." : ` It rises around ${clock(upM)}.` : ""}</p></div>
      ${pl.length ? `<h3>Planets</h3><ul>${pl.map(x => `<li><b>${x.n}</b> <span>${when(x)}. Best around ${clock(x.best.t)}, ${high(x.best.alt)} in the ${dir(x.best.az)}.</span><p>${NOTE[x.n]}</p></li>`).join("")}</ul>` : `<p class="dim">No bright planets tonight.</p>`}
      <h3>The space station</h3>${pass.length ? `<ul>${pass.slice(0, ALL.iss ? 9 : 3).map(x => `<li><b>${near(x.from.t)}, ${clock(x.from.t)}</b><p>${x.late ? "It appears out of Earth's shadow in the" : "Look"} ${dir(x.from.az)}. At its highest it's ${high(x.top.alt)}${x.top.alt > 75 ? "" : ` in the ${dir(x.top.az)}`}, then it ${x.fades ? "fades out as it enters Earth's shadow" : `sets toward the ${dir(x.to.az)}`}. About ${Math.max(1, Math.round((x.to.t - x.from.t) / MIN))} minutes.</p></li>`).join("")}</ul>${pass.length > 3 && !ALL.iss ? `<button class="more" data-mc-all="iss">Show all ${pass.length}</button>` : ""}<p class="dim" style="margin-top:8px">A bright, steady light that doesn't blink. Give or take a minute.</p>` : `<p class="dim">${M.station ? "No good passes in the next four days." : "Couldn't get its orbit just now."}</p>`}
      <h3>Next meteor shower</h3><ul><li><b>${s.n}</b> <span>Peaks in the early hours of ${new Date(s.t).toLocaleDateString("en-US", {weekday: "long", month: "long", day: "numeric"})}. Up to ${s.z} an hour in a perfect sky, far fewer near city lights.</span><p>${s.x} ${sm.lit > 60 ? `The Moon will be ${sm.lit}% lit, which washes out the faint ones.` : "The Moon won't get in the way much."}</p></li></ul></section>`;
  }

  // ---- launches
  function left(t) { const s = Math.max(0, Math.round((t * 1000 - Date.now()) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h ${pad(m)}m` : `${h}:${pad(m)}:${pad(s % 60)}`; }
  function launchHTML() {
    const l = (M.launches?.items || []).filter(x => x.t * 1000 > Date.now() - 36e5); if (!l.length) return "";
    const line = x => `${x.hour ? `${near(x.t * 1000)}${x.sure ? ", " : ", around "}${clock(x.t * 1000)}` : `Around ${new Date(x.t * 1000).toLocaleDateString("en-US", {month: "short", day: "numeric"})}, time not set`}`;
    const links = x => [x.v ? ext(x.v, "Watch live") : "", x.u ? ext(x.u, "Mission page") : ""].filter(Boolean).join(" · "), first = l[0], n = ALL.la ? 10 : 4;
    const wal = x => /wallops/i.test(x.at) ? " This one can be visible from Pittsburgh on a clear night: look low in the southeast a couple of minutes after liftoff." : "";
    const place = x => esc(x.at.replace(", People's Republic of China", ", China").replace(/, ([A-Z]{2}), USA$/, ", $1"));
    return `<section><span class="kicker">Next launch</span><h2>${esc(first.c)}</h2>${first.hour ? `<div class="mc-count" id="mcCount" role="timer" aria-live="off">${left(first.t)}</div>` : ""}<p>${esc(first.r)}, from ${place(first)}. ${line(first)}.</p><p class="dim">${esc(first.x)}${wal(first)} ${links(first)}</p>
      ${l.length > 1 ? `<h3>After that</h3><ul>${l.slice(1, n).map(x => `<li><b>${esc(x.c)}</b> <span>${esc(x.r)}, ${place(x)}</span><p>${line(x)}${links(x) ? " · " + links(x) : ""}</p>${wal(x) ? `<p>${wal(x)}</p>` : ""}</li>`).join("")}</ul>${l.length > n ? `<button class="more" data-mc-all="la">Show ${l.length - n} more</button>` : ""}` : ""}
      <p class="dim" style="margin-top:10px">Launches slip all the time. From ${ext("https://thespacedevs.com/", "The Space Devs")}.</p></section>`;
  }

  // ---- deep space roll call
  const miles = p => (p.km + p.v * (Date.now() / 1000 - M.probes.t)) * 0.621371;
  const light = km => { const s = km / 299792.458, h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return s < 90 ? Math.round(s) + " seconds" : h ? `${h} hour${h > 1 ? "s" : ""}${m ? ` ${m} minutes` : ""}` : m + " minutes"; };
  const DISH = {VGR1: "Voyager 1", VGR2: "Voyager 2", NHPC: "New Horizons", LUCY: "Lucy", EURC: "Europa Clipper", JUIC: "JUICE", PSYC: "Psyche", SPP: "Parker Solar Probe", JWST: "James Webb telescope", MSL: "the Curiosity rover", M20: "the Perseverance rover", MRO: "Mars Reconnaissance Orbiter", MVN: "MAVEN at Mars", TGO: "Trace Gas Orbiter at Mars", LRO: "the Moon orbiter LRO", CHDR: "the Chandra telescope", BEPI: "BepiColombo", HERA: "Hera", SOHO: "SOHO, watching the Sun", ORX: "OSIRIS-APEX", JNO: "Juno at Jupiter"};
  function dsn(xml) {
    const out = {}; let site = "";
    [...xml.documentElement.children].forEach(el => {
      if (el.tagName === "station") site = el.getAttribute("friendlyName");
      else if (el.tagName === "dish") [...el.querySelectorAll("downSignal, upSignal")].forEach(s => { const n = DISH[s.getAttribute("spacecraft")]; if (n && s.getAttribute("active") === "true") out[n] = site; });
    });
    return Object.entries(out);
  }
  function probeHTML() {
    const p = M.probes?.items || []; if (!p.length) return "";
    return `<section id="mcProbes"><span class="kicker">Deep space roll call</span><h2>Where everybody is</h2>${LINE?.length ? `<p class="dim">On the phone with Earth right now: ${LINE.slice(0, 6).map(([n, s]) => `${esc(n)} (${esc(s)})`).join(", ")}.</p>` : ""}
      <ul>${p.slice(0, ALL.pr ? 20 : 5).map((x, i) => `<li><b>${esc(x.n)}</b><p class="mc-km"><span data-mc-km="${i}" style="color:inherit">${Math.round(miles(x)).toLocaleString("en-US")}</span> miles away, ${x.v < 0 ? "and getting closer" : "and pulling away"}</p><p>${esc(x.x)} A radio signal takes ${light(miles(x) / 0.621371)} to get there.</p></li>`).join("")}</ul>${p.length > 5 && !ALL.pr ? `<button class="more" data-mc-all="pr">Show all ${p.length}</button>` : ""}
      <p class="dim" style="margin-top:10px">Distances from ${ext("https://ssd.jpl.nasa.gov/horizons/", "NASA's JPL")}, ticking live. Some shrink for part of the year because Earth is swinging toward them.</p></section>`;
  }

  // ---- AI, hacks, fixes
  function aiHTML() {
    const a = M.ai?.items || []; if (!a.length) return "";
    const open = a.find(x => x.j === "Talking and writing")?.open;
    return `<section><span class="kicker">AI scoreboard</span><h2>Who's best at what</h2><ul>${a.map(x => `<li><b>${esc(x.j)}</b><p class="do">${esc(x.top[0])} <span>(${esc(x.top[1])})</span></p>${x.next ? `<p>${x.close ? "Too close to call with" : "Ahead of"} ${esc(x.next[0])} from ${esc(x.next[1])}</p>` : ""}</li>`).join("")}</ul>
      <p class="dim" style="margin-top:10px">${open ? `The best one anybody can download and run themselves is ${esc(open[0])} from ${esc(open[1])}, No. ${open[2]} for talking and writing. ` : ""}Mostly ranked by people picking the better of two answers without knowing who wrote them, on ${ext("https://lmarena.ai/leaderboard", "LMArena")}, as of ${date(a.reduce((d, x) => x.d > d ? x.d : d, ""))}. This page is built by Claude, which is one of the contestants.</p></section>`;
  }
  const big = n => n >= 1e6 ? (n / 1e6 >= 10 ? Math.round(n / 1e6) : +(n / 1e6).toFixed(1)) + " million" : n >= 1e3 ? Math.round(n / 1e3) + ",000" : String(n);
  function hackHTML() {
    const b = M.breaches?.items || []; if (!b.length) return "";
    const n = ALL.br ? 20 : 4;
    return `<section><span class="kicker">Who got hacked</span><h2>Companies that just lost customer data</h2><ul>${b.slice(0, n).map(x => `<li><b>${ext(x.u, esc(x.n))}</b> <span>${esc(x.site)}, ${date(x.day)}, about ${big(x.k)} people</span><p>Taken: emails${x.took.length ? ", " + x.took.map(esc).join(", ") : ""}.</p><p class="do">If you use it: ${x.do.map(esc).join(" ")}</p></li>`).join("")}</ul>${b.length > n ? `<button class="more" data-mc-all="br">Show all ${b.length}</button>` : ""}
      <p class="dim" style="margin-top:10px">From ${ext("https://haveibeenpwned.com/", "Have I Been Pwned")} (CC BY 4.0), where you can also check your own email address.</p></section>`;
  }
  const mine = () => { try { const v = JSON.parse(localStorage.fpStuff || "null"); if (Array.isArray(v)) return v; } catch (e) {} return ["iphone", "windows", "chrome"]; };
  function fixHTML() {
    const f = M.fixes?.items || []; if (!f.length) return "";
    const have = mine(), l = f.filter(x => have.includes(x.id)).sort((a, b) => !!b.hits - !!a.hits);
    return `<section id="mcFix"><span class="kicker">Update your stuff</span><h2>${l.some(x => x.hits) ? "Worth updating today" : "Nothing urgent"}</h2><div class="mc-pick" role="group" aria-label="Things you own">${f.map(x => `<button data-mc-own="${x.id}" aria-pressed="${have.includes(x.id)}">${esc(x.n)}</button>`).join("")}</div>
      <ul>${l.map(x => `<li><b>${esc(x.n)}</b>${x.v ? ` <span>newest is ${esc(x.v)}${x.vd ? ", out " + date(x.vd) : ""}</span>` : ""}<p class="${x.hits ? "alert" : ""}">${x.hits ? `Attackers are using ${x.hits > 1 ? x.hits + " holes" : "a hole"} in this${x.day ? `. Latest warning ${date(x.day)}` : ""}.` : `No warnings about attacks in the last ${M.fixes.days} days.`}</p>${x.hits ? `<p class="do">${esc(x.how)}</p>` : ""}</li>`).join("") || `<li><span>Tap what you own.</span></li>`}</ul>
      <p class="dim" style="margin-top:10px">Warnings from ${ext("https://www.cisa.gov/known-exploited-vulnerabilities-catalog", "CISA")}, the government's list of holes criminals really use. This can't see your devices, so check that yours has the newest version.</p></section>`;
  }

  // ---- the puzzle
  const same = (a, b) => { const f = s => String(s).trim().replace(/[\u2018\u2019\u201c\u201d]/g, "'").replace(/"/g, "'").replace(/\s+/g, " ").replace(/\s*,\s*/g, ",").toLowerCase(), n = s => f(s).replace(/[,$]/g, ""); return f(a) === f(b) || /^-?\d+$/.test(n(b)) && n(a) === n(b); };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const turn = d => mod(Math.round((Date.UTC(...d.split("-").map((x, i) => i === 1 ? x - 1 : +x)) - Date.UTC(2026, 11, 24)) / DAY), PZ.items.length);
  function puzzleHTML() {
    if (!PZ) return "";
    const p = PZ.items[turn(today())], d = SAY?.day === today() ? SAY : null, code = `<pre><code>${esc(p.c)}</code></pre>`;
    return `<section id="mcPuz"><span class="kicker">Five-minute Python</span><h2>${esc(p.t)}</h2><p>${p.k === "p" ? "What does this print?" : esc(p.q)}</p>${p.k === "p" || d?.done ? code : `<p class="dim">Write a few lines of Python to find it, then type the answer. ${ext("https://www.python.org/shell/", "Python in your browser")}</p>`}
      ${d?.done ? `<p><b>${d.ok ? "That's it." : "The answer"}</b> ${esc(p.a)}</p><p>${esc(p.w)}</p><p class="dim">A new one tomorrow.</p>` : `<form data-mc-try><input name="a" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Your answer" placeholder="Your answer"><button class="go">Check</button><button type="button" class="more" data-mc-show>Show me</button></form>${d ? `<p role="status">Not quite. Have another go.</p>` : ""}`}</section>`;
  }

  function draw() {
    const l = $1("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Sky, space and tech</span><h1>Mission Control</h1><p class="tag">What's overhead, what's launching, and what needs an update</p></header>` +
      (M ? `<div class="mc"><div>${skyHTML()}${probeHTML()}${puzzleHTML()}</div><div>${launchHTML()}${fixHTML()}${hackHTML()}${aiHTML()}</div></div>` : `<div class="empty">Couldn't load this page. Check your connection and try again.</div>`);
    clearInterval(tick); if (!M) return;
    tick = setInterval(() => {
      if (!$1(".mc")) return clearInterval(tick); if (document.hidden) return;
      const c = $1("#mcCount"), n = (M.launches?.items || []).find(x => x.t * 1000 > Date.now() - 36e5); if (c && n) c.textContent = n.t * 1000 > Date.now() ? left(n.t) : "Liftoff time";
      document.querySelectorAll("[data-mc-km]").forEach(el => el.textContent = Math.round(miles(M.probes.items[el.dataset.mcKm])).toLocaleString("en-US"));
    }, 1000);
  }
  const redo = (id, html) => { const el = $1(id); if (el && !el.contains(document.activeElement)) el.outerHTML = html(); };
  function extras() {   // each is a bonus: the page is fine without it
    const P = M.place;
    if (!CLOUD && P?.lat) fetch(`https://api.open-meteo.com/v1/forecast?latitude=${P.lat}&longitude=${P.lon}&hourly=cloud_cover&forecast_days=2&timeformat=unixtime`).then(r => r.json()).then(j => { CLOUD = j.hourly.time.map((t, i) => [t * 1000, j.hourly.cloud_cover[i]]); redo("#mcSky", skyHTML); }).catch(() => {});
    if (!LINE) fetch("https://eyes.nasa.gov/dsn/data/dsn.xml?r=" + Math.floor(Date.now() / 5000)).then(r => r.text()).then(t => { LINE = dsn(new DOMParser().parseFromString(t, "text/xml")); redo("#mcProbes", probeHTML); }).catch(() => {});
  }
  function open() {
    if ($1("#list .mc")?.contains(document.activeElement)) return;   // don't redraw under someone using it
    if (!M) $1("#list").innerHTML = `<p class="empty" role="status">Warming up the antennas…</p>`;
    Promise.all([get(), PZ || fetch("puzzles.json?v=" + VERSION).then(r => r.ok ? r.json() : null).then(j => PZ = j).catch(() => {})]).then(() => { if ($1("#view").value === "mission") { draw(); if (M) extras(); } });
  }
  const answer = s => { SAY = s; $1("#mcPuz").outerHTML = puzzleHTML(); ($1("#mcPuz input") || $1("#mcPuz h2")).focus?.({preventScroll: true}); };
  document.addEventListener("click", e => {
    const q = s => e.target.closest(".mc " + s); let x;
    if (x = q("[data-mc-all]")) { const k = x.dataset.mcAll, top = scrollY; ALL[k] = 1; draw(); scrollTo(0, top); }
    else if (x = q("[data-mc-own]")) { const id = x.dataset.mcOwn, h = mine(); try { localStorage.fpStuff = JSON.stringify(h.includes(id) ? h.filter(y => y !== id) : [...h, id]); } catch (err) { toast("This browser's storage is full"); } $1("#mcFix").outerHTML = fixHTML(); $1(`[data-mc-own="${id}"]`).focus({preventScroll: true}); }
    else if (q("[data-mc-show]")) answer({day: today(), done: 1});
  });
  document.addEventListener("submit", e => { const f = e.target.closest("[data-mc-try]"); if (!f) return; e.preventDefault(); if (!f.a.value.trim()) return; const ok = same(f.a.value, PZ.items[turn(today())].a); answer({day: today(), done: ok, ok}); });
  window.mission = {open, _t: {see, moon, night, planets, shower, orbit, passes, same, light, left, dir, look, where}};
})();
