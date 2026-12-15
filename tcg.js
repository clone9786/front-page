// Pokémon Cards board: the newest sets and each one's most valuable cards (its "chase" cards), with market
// prices. Data is data/tcg.json, built by tcg.py from TCGdex (free, open; prices from TCGplayer and Cardmarket).
// Loaded only when the Pokémon Cards board is open, so it costs the main page nothing. Shares the page's globals.
(function () {
  let data = null, pick = 0, all = false, loading = null;
  const css = `
  .tcg { margin:18px 0 22px; padding-bottom:22px; border-bottom:1px solid var(--line); }
  .tcg-h { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline; gap:4px 14px; margin-bottom:10px; }
  .tcg-h .note { color:var(--faint); font-size:13px; }
  .tcg-seg { display:flex; gap:2px; background:var(--sunk); border-radius:999px; padding:3px; margin:0 0 10px; max-width:100%; width:max-content; overflow-x:auto; scrollbar-width:none; }
  .tcg-seg::-webkit-scrollbar { display:none; }
  .tcg-seg button { flex:none; border:none; background:none; padding:6px 14px; border-radius:999px; font:14px var(--sans); color:var(--dim); cursor:pointer; white-space:nowrap; min-height:34px; }
  .tcg-seg button.on { background:var(--panel); color:var(--text); box-shadow:var(--shadow); font-weight:600; }
  .tcg-seg button:focus-visible, .tcg-more:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .tcg-set { color:var(--dim); font-size:13px; margin:0 0 14px; }
  .tcg-row { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:14px; }
  .tcg-row:not(.all) .tc:nth-child(n+7) { display:none; }
  .tcg-more { margin-top:14px; border:1px solid var(--line); background:var(--panel); color:var(--text); border-radius:999px; padding:7px 16px; font:14px var(--sans); cursor:pointer; min-height:36px; }
  .tc { display:block; color:var(--text); text-decoration:none; border-radius:var(--r); }
  .tc:focus-visible { outline:2px solid var(--link); outline-offset:3px; }
  .tc-img { position:relative; aspect-ratio:63/88; background:var(--sunk); border-radius:10px; overflow:hidden; display:flex; align-items:center; justify-content:center; text-align:center; padding:10px; }
  .tc-img span { font:600 14px/1.3 var(--serif); color:var(--dim); }
  .tc-img img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  .tc:hover .tc-img img { transform:translateY(-2px); }
  .tc-n { font:600 16px/1.25 var(--serif); margin:8px 0 2px; }
  .tc-m { color:var(--faint); font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .tc-p { font-size:14px; font-weight:600; margin-top:3px; font-variant-numeric:tabular-nums; }
  .tc-p .up { color:var(--accent); font-weight:400; font-size:13px; }
  .tc-p .dn { color:var(--down); font-weight:400; font-size:13px; }
  .tcg-f { color:var(--faint); font-size:13px; margin-top:14px; }
  .tcg-f a { color:var(--link); text-decoration:none; }
  @media (max-width:900px) {
    .tcg-row { display:flex; overflow-x:auto; scroll-snap-type:x mandatory; scroll-padding:0 16px; gap:10px; margin:0 -16px; padding:0 16px 4px; scrollbar-width:none; }
    .tcg-row:not(.all) .tc:nth-child(n+7) { display:block; }
    .tcg-more { display:none; }
    .tcg-row::-webkit-scrollbar { display:none; }
    .tc { flex:none; width:40vw; max-width:190px; scroll-snap-align:start; }
  }
  @media (prefers-reduced-motion:no-preference) { .tc-img img { transition:transform .15s; } }`;
  function style() {
    if (document.getElementById("tcg-css")) return;
    const st = document.createElement("style"); st.id = "tcg-css"; st.textContent = css; document.head.appendChild(st);
  }
  const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const money = (c) => c.usd != null ? "$" + c.usd.toLocaleString(undefined, {minimumFractionDigits: c.usd < 100 ? 2 : 0, maximumFractionDigits: c.usd < 100 ? 2 : 0})
    : c.eur != null ? "€" + c.eur.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : "";
  function trend(c) {
    if (c.chg == null || Math.abs(c.chg) < 0.05) return "";
    const pct = Math.round(Math.abs(c.chg) * 100), up = c.chg > 0;
    return ` <span class="${up ? "up" : "dn"}" title="Cardmarket's 7-day average against its 30-day average">${up ? "&#9650;" : "&#9660;"} ${pct}% lately</span>`;
  }
  function setLine(s) {
    const d = day(s.date), soon = d > new Date();
    const when = d.toLocaleDateString(undefined, {month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric"});
    const extra = (s.total || 0) - (s.official || 0);
    return [s.serie && s.serie + " series", (soon ? "out " : "released ") + when,
      s.official ? `${s.official} cards${extra > 0 ? ` + ${extra} secret rares` : ""}` : ""].filter(Boolean).join(" · ");
  }
  function cardHTML(c, s) {
    const rar = c.r && c.r !== "None" ? c.r : "";
    const no = s.official && /^\d+$/.test(c.no) ? `${+c.no}/${s.official}` : c.no;
    const label = `${c.n}, ${no}${rar ? ", " + rar : ""}, about ${money(c)}${c.tp ? " on TCGplayer. Opens TCGplayer." : ""}`;
    const inner = `<div class="tc-img"><span>${esc(c.n)}</span>${c.img ? `<img src="${esc(c.img)}/low.webp" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}</div>
      <div class="tc-n">${esc(c.n)}</div><div class="tc-m">${esc([no, rar].filter(Boolean).join(" · "))}</div><div class="tc-p">${esc(money(c))}${trend(c)}</div>`;
    return c.tp ? `<a class="tc" href="https://www.tcgplayer.com/product/${encodeURIComponent(c.tp)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${inner}</a>`
      : `<div class="tc" role="group" aria-label="${esc(label)}">${inner}</div>`;
  }
  function html() {
    const sets = (data && data.sets || []).filter(s => s.chase && s.chase.length);
    if (!sets.length) return "";
    const s = sets[Math.min(pick, sets.length - 1)];
    return `<section class="tcg" aria-label="Newest Pokémon card sets and their most valuable cards">
      <div class="tcg-h"><span class="kicker">Newest sets · top pulls</span><span class="note">Market prices · updated ${ago(data.at)} ago</span></div>
      <div class="tcg-seg" role="group" aria-label="Set">${sets.map((x, i) => `<button type="button" data-tcg="${i}" class="${x === s ? "on" : ""}" aria-pressed="${x === s}">${esc(x.name)}</button>`).join("")}</div>
      <p class="tcg-set">${esc(setLine(s))}</p>
      <div class="tcg-row${all ? " all" : ""}">${s.chase.map(c => cardHTML(c, s)).join("")}</div>
      ${s.chase.length > 6 && !all ? `<button type="button" class="tcg-more">Show all ${s.chase.length}</button>` : ""}
      <p class="tcg-f">The most valuable cards in each set, by TCGplayer's market price (what copies recently sold for), not an offer or advice. Card data and prices from <a href="https://tcgdex.dev" target="_blank" rel="noopener noreferrer">TCGdex</a>.</p></section>`;
  }
  function draw() {
    const el = document.getElementById("tcg"); if (!el) return;
    el.innerHTML = html();
    const more = el.querySelector(".tcg-more"); if (more) more.onclick = () => { all = true; draw(); };
    el.querySelectorAll("[data-tcg]").forEach(b => b.onclick = () => {
      pick = +b.dataset.tcg; draw();
      const on = document.querySelector("#tcg .tcg-seg .on"); if (on) on.scrollIntoView({block: "nearest", inline: "nearest"});
    });
  }
  window.tcgRender = function () {
    style();
    if (data) return draw();
    loading = loading || fetch("data/tcg.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null)
      .then(d => { data = d; loading = null; });
    loading.then(draw);
  };
})();
