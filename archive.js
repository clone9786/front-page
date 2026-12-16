// Search older stories: every headline from the last 30 days, kept by the build in one small file per day
// (data/a/<day>.json, listed newest first in DATA.arch). Nothing is fetched until you ask: the first search
// reads the days newest first, a few at a time, showing matches as they come; later searches this visit
// reuse what was read. Results link to the story itself. Loaded only on a search. Shares the page's globals.
(function () {
  const DAYS = {};           // day -> parsed file
  let ON = false;            // you asked once this visit: later searches include older stories by themselves
  let RUN = 0;
  document.head.appendChild(Object.assign(document.createElement("style"), {textContent: `
  .arch { margin:22px 0 8px; border-top:1px solid var(--line); padding-top:14px; }
  .arch-h { font-size:12px; text-transform:uppercase; letter-spacing:.12em; color:var(--dim); margin:0 0 8px; display:flex; gap:10px; align-items:baseline; flex-wrap:wrap; }
  .arch-h span { text-transform:none; letter-spacing:0; color:var(--faint); font-size:13px; }
  .arch-d { font-size:12px; color:var(--faint); text-transform:uppercase; letter-spacing:.12em; margin:16px 0 4px; }
  .arch-r { padding:8px 0; border-bottom:1px solid var(--line); }
  .arch-r a.t { font-family:var(--serif); font-size:17px; line-height:1.3; color:var(--text); text-decoration:none; display:block; }
  .arch-r a.t:hover, .arch-r a.t:focus-visible { text-decoration:underline; }
  .arch-r .meta { font-size:13px; color:var(--dim); margin-top:3px; }
  .arch-go { margin-top:4px; }
  `}));
  const low = t => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const words = q => q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (title, src, bd, ws) => { const t = (title + " " + src + " " + bd).toLowerCase(); return ws.every(w => t.includes(w)); };
  const dayName = d => new Date(d + "T12:00:00Z").toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"});
  const time = ts => new Date(ts * 1000).toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"});
  async function day(d) {
    if (DAYS[d]) return DAYS[d];
    const r = await fetch("data/a/" + d + ".json?t=" + Math.floor(DATA.fetched_at || 0));
    if (!r.ok) throw new Error("HTTP " + r.status);
    return DAYS[d] = await r.json();
  }
  function rows(q) {
    // Skip what's already above (same link or same headline) and the same headline from a second source.
    const ws = words(q), have = new Set(DATA.stories.flatMap(s => [s.url, low(s.title)])), out = [];
    for (const [d] of DATA.arch || []) {
      const f = DAYS[d]; if (!f) continue;
      for (const r of f.r) if (!have.has(r[2]) && !have.has(low(r[1])) && hit(r[1], f.s[r[3]], f.b[r[4]], ws) && have.add(low(r[1]))) out.push({d, ts: r[0], title: r[1], url: r[2], src: f.s[r[3]], bd: f.b[r[4]]});
    }
    return out;
  }
  function draw(el, q, done, total) {
    const list = rows(q).slice(0, 150);
    let last = "", body = "";
    for (const r of list) {
      if (r.d !== last) { body += `<div class="arch-d">${esc(dayName(r.d))}</div>`; last = r.d; }
      body += `<div class="arch-r"><a class="t" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><div class="meta">${esc(r.src)} · ${esc(r.bd)} · ${esc(time(r.ts))}</div></div>`;
    }
    const status = done < total ? `searching… ${done} of ${total} days` : `${list.length ? list.length + (list.length === 150 ? "+" : "") : "no"} older ${list.length === 1 ? "match" : "matches"} in the last ${total} days`;
    el.innerHTML = `<div class="arch"><p class="arch-h">Older stories <span role="status">${status}</span></p>${body}</div>`;
  }
  async function search(el, q) {
    const run = ++RUN, all = (DATA.arch || []).map(x => x[0]);
    let done = all.filter(d => DAYS[d]).length;
    draw(el, q, done, all.length);
    const todo = all.filter(d => !DAYS[d]);
    for (let i = 0; i < todo.length; i += 4) {           // four days at a time, newest first
      await Promise.all(todo.slice(i, i + 4).map(d => day(d).catch(() => (DAYS[d] = {s: [], b: [], r: []}))));
      done = all.filter(d => DAYS[d]).length;
      if (run !== RUN || !el.isConnected) return;
      draw(el, q, done, all.length);
    }
  }
  // The slot under search results: a button the first time, the results after that.
  window.archRender = (el, q) => {
    if (!DATA.arch || !DATA.arch.length || !q) return el.remove();
    if (ON) return search(el, q);
    const n = DATA.arch.reduce((a, x) => a + x[1], 0);
    el.innerHTML = `<div class="arch"><p class="arch-h">Older stories <span>${n.toLocaleString()} headlines from the last ${DATA.arch.length} days</span></p><button class="btn arch-go">Search older stories too</button></div>`;
    el.querySelector(".arch-go").onclick = () => { ON = true; search(el, q); };
  };
  window.ARCH = {rows, DAYS};
})();
