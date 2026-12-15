// Pokémon Cards board: three tabs at the top of the board.
//   New sets   the newest sets and each one's most valuable cards (its "chase" cards), with market prices,
//              plus a checklist of every card in a set. Data: data/tcg.json, built by tcg.py.
//   My binder  the cards you own: search any card to add it, quantities, what the binder is worth and how
//              that moved since you added each card, and how far along you are in each set.
//   Wishlist   cards you want, with today's price against the price when you added them.
// Card search, set lists and prices are read in the browser from TCGdex (free and open; prices from
// TCGplayer and Cardmarket). Your binder and wishlist live in this browser (fpState.binder / fpState.wish,
// so the Sync link carries them), with an export and import file. Prices are kept for a day (fpTcgPx).
// Loaded only when the Pokémon Cards board is open, so it costs the main page nothing. Shares the page's globals.
(function () {
  const API = "https://api.tcgdex.net/v2/en", DAY = 864e5;
  let data = null, pick = 0, all = false, loading = null;
  let tab = ["sets", "binder", "wish"].includes(localStorage.fpTcgTab) ? localStorage.fpTcgTab : "sets";
  let cl = null;                     // set id whose checklist is open, or null
  let q = "", results = null, searchErr = "", searchT = 0, searchN = 0;
  const css = `
  .tcg { margin:18px 0 22px; padding-bottom:22px; border-bottom:1px solid var(--line); }
  .tcg-h { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px 14px; margin-bottom:12px; }
  .tcg-h .note { color:var(--faint); font-size:13px; }
  .tcg-tabs { display:flex; gap:18px; border-bottom:1px solid var(--line); margin-bottom:14px; }
  .tcg-tabs button { border:none; background:none; padding:8px 0 10px; font:600 14px var(--sans); color:var(--dim); cursor:pointer; border-bottom:2px solid transparent; margin-bottom:-1px; min-height:40px; }
  .tcg-tabs button.on { color:var(--text); border-bottom-color:var(--accent); }
  .tcg-tabs .ct { color:var(--faint); font-weight:400; font-size:13px; margin-left:4px; }
  .tcg-seg { display:flex; gap:2px; background:var(--sunk); border-radius:999px; padding:3px; margin:0 0 10px; max-width:100%; width:max-content; overflow-x:auto; scrollbar-width:none; }
  .tcg-seg::-webkit-scrollbar { display:none; }
  .tcg-seg button { flex:none; border:none; background:none; padding:6px 14px; border-radius:999px; font:14px var(--sans); color:var(--dim); cursor:pointer; white-space:nowrap; min-height:34px; }
  .tcg-seg button.on { background:var(--panel); color:var(--text); box-shadow:var(--shadow); font-weight:600; }
  .tcg button:focus-visible, .tcg input:focus-visible, .tcg a:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .tcg-set { color:var(--dim); font-size:13px; margin:0 0 14px; display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center; }
  .tcg-row { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:14px; }
  .tcg-row:not(.all) .tc:nth-child(n+7) { display:none; }
  .tcg-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:14px; }
  .tcg-grid.small { grid-template-columns:repeat(auto-fill,minmax(96px,1fr)); gap:10px; }
  .tcg-pill { border:1px solid var(--line); background:var(--panel); color:var(--text); border-radius:999px; padding:7px 16px; font:14px var(--sans); cursor:pointer; min-height:36px; text-decoration:none; display:inline-flex; align-items:center; gap:6px; }
  .tcg-pill.sm { padding:4px 12px; min-height:32px; font-size:13px; }
  .tcg-link { border:none; background:none; color:var(--link); font:13px var(--sans); cursor:pointer; padding:4px 0; text-decoration:none; }
  .tc { display:block; color:var(--text); text-decoration:none; border-radius:var(--r); min-width:0; }
  .tc > a { color:inherit; text-decoration:none; display:block; border-radius:10px; }
  .tc-img { position:relative; aspect-ratio:63/88; background:var(--sunk); border-radius:10px; overflow:hidden; display:flex; align-items:center; justify-content:center; text-align:center; padding:10px; }
  .tc-img span { font:600 14px/1.3 var(--serif); color:var(--dim); }
  .tc-img img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  .tc-img .qty { position:absolute; top:6px; right:6px; z-index:1; background:var(--accent); color:#fff; font:600 12px/1 var(--sans); border-radius:999px; padding:4px 7px; }
  .tc a:hover .tc-img img { transform:translateY(-2px); }
  .tc-n { font:600 16px/1.25 var(--serif); margin:8px 0 2px; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; }
  .tc-m { color:var(--faint); font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .tc-p { font-size:14px; font-weight:600; margin-top:3px; font-variant-numeric:tabular-nums; }
  .tc-p .up, .tcg .up { color:var(--accent); font-weight:400; font-size:13px; }
  .tc-p .dn, .tcg .dn { color:var(--down); font-weight:400; font-size:13px; }
  .tc-acts { display:flex; align-items:center; gap:4px; margin-top:6px; }
  .tc-acts button { border:1px solid var(--line); background:var(--panel); color:var(--text); border-radius:999px; min-width:36px; height:36px; padding:0 10px; font:600 14px var(--sans); cursor:pointer; }
  .tc-acts button.on { color:var(--accent); border-color:var(--accent); }
  .tc-acts .n { min-width:22px; text-align:center; font-variant-numeric:tabular-nums; font-size:14px; }
  .tc-acts .grow { flex:1; }
  .ck { position:relative; display:block; border:none; padding:0; background:none; cursor:pointer; text-align:left; color:var(--text); font:inherit; width:100%; }
  .ck .tc-img { padding:4px; }
  .ck .tc-img span { font-size:12px; }
  .ck:not(.own) .tc-img img { opacity:.35; filter:grayscale(1); }
  .ck.own .tc-img { box-shadow:0 0 0 2px var(--accent); }
  .ck .ckn { font-size:12px; color:var(--faint); margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .ck.own .ckn { color:var(--text); }
  .tcg-bar { height:6px; background:var(--sunk); border-radius:999px; overflow:hidden; flex:1; min-width:80px; max-width:220px; }
  .tcg-bar i { display:block; height:100%; background:var(--accent); border-radius:999px; }
  .tcg-sum { display:flex; flex-wrap:wrap; gap:6px 26px; align-items:baseline; margin:0 0 16px; }
  .tcg-sum b { font:600 27px/1.2 var(--serif); }
  .tcg-sum span { color:var(--dim); font-size:14px; }
  .tcg-q { display:flex; gap:8px; margin:0 0 14px; }
  .tcg-q input { flex:1; min-width:0; border:1px solid var(--line); background:var(--panel); color:var(--text); border-radius:999px; padding:9px 16px; font:16px var(--sans); }
  .tcg-gh { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; margin:22px 0 10px; }
  .tcg-gh h3 { font:600 17px/1.3 var(--serif); margin:0; }
  .tcg-gh .m { color:var(--dim); font-size:13px; }
  .tcg-empty { color:var(--dim); font-size:14px; margin:6px 0 14px; max-width:60ch; }
  .tcg-f { color:var(--faint); font-size:13px; margin-top:16px; }
  .tcg-f a { color:var(--link); text-decoration:none; }
  .tcg-tools { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px; }
  @media (max-width:900px) {
    .tcg-row { display:flex; overflow-x:auto; scroll-snap-type:x mandatory; scroll-padding:0 16px; gap:10px; margin:0 -16px; padding:0 16px 4px; scrollbar-width:none; }
    .tcg-row:not(.all) .tc:nth-child(n+7) { display:block; }
    .tcg-row::-webkit-scrollbar { display:none; }
    .tcg-row .tc { flex:none; width:40vw; max-width:190px; scroll-snap-align:start; }
    .tcg-more-d { display:none; }
    .tcg-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
    .tcg-grid.small { grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; }
    .tc-acts button { min-width:40px; height:40px; }
  }
  @media (prefers-reduced-motion:no-preference) { .tc-img img { transition:transform .15s, opacity .15s; } }`;
  function style() {
    if (document.getElementById("tcg-css")) return;
    const st = document.createElement("style"); st.id = "tcg-css"; st.textContent = css; document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- your binder and wishlist
  // Kept in fpState so the Sync link carries them. Each entry has t (last change); a removed card stays as
  // {q:0} or {on:0} so a sync merge knows it was removed rather than never added.
  const readState = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  const sec = name => readState()[name] || {};
  function put(name, id, val) {
    const s = readState(); s[name] = s[name] || {};
    s[name][id] = Object.assign({}, s[name][id] || {}, val, {t: Date.now()});
    s.updated = Date.now();
    localStorage.fpState = JSON.stringify(s);
  }
  const binder = () => Object.fromEntries(Object.entries(sec("binder")).filter(([, v]) => v.q > 0));
  const wishes = () => Object.fromEntries(Object.entries(sec("wish")).filter(([, v]) => v.on));
  const have = id => (sec("binder")[id] || {}).q || 0;
  const wished = id => !!(sec("wish")[id] || {}).on;

  // ---------------------------------------------------------------- card facts and prices (TCGdex)
  let PX = {}; try { PX = JSON.parse(localStorage.fpTcgPx || "{}"); } catch (e) {}
  let pxSaveT = 0;
  const savePX = () => { clearTimeout(pxSaveT); pxSaveT = setTimeout(() => { try { localStorage.fpTcgPx = JSON.stringify(PX); } catch (e) {} }, 300); };
  const setOf = id => id.slice(0, id.lastIndexOf("-"));
  function seed(c) {  // what a list already tells us about a card, until its full record arrives
    if (!c || !c.id) return;
    const old = PX[c.id] || {at: 0};
    PX[c.id] = Object.assign({}, old, {n: c.n || c.name || old.n, img: c.img != null ? c.img : (c.image != null ? c.image : old.img),
      no: c.no || c.localId || old.no, set: old.set || setOf(c.id)}, c.usd != null && !old.at ? {usd: c.usd, eur: c.eur, chg: c.chg, tp: c.tp} : {});
  }
  function slim(k) {
    const p = k.pricing || {}, tp = p.tcgplayer || {}, cm = p.cardmarket || {};
    let usd = null, pid = null;
    for (const v of Object.values(tp)) if (v && typeof v === "object" && v.marketPrice && (usd == null || v.marketPrice > usd)) { usd = v.marketPrice; pid = v.productId; }
    const s = k.set || {}, cc = s.cardCount || {};
    return {n: k.name, img: k.image || "", no: k.localId, r: k.rarity && k.rarity !== "None" ? k.rarity : "", set: s.id || setOf(k.id), sn: s.name || "",
      so: cc.official || 0, usd: usd == null ? null : Math.round(usd * 100) / 100, eur: cm.trend || cm.avg || null,
      chg: cm.avg7 && cm.avg30 ? Math.round((cm.avg7 / cm.avg30 - 1) * 1000) / 1000 : null, tp: pid, at: Date.now()};
  }
  // A small queue: at most 4 requests to TCGdex at a time, so a big binder doesn't flood it.
  let running = 0; const waiting = [], inflight = {};
  function slot(fn) { return new Promise((ok, no) => { waiting.push([fn, ok, no]); pump(); }); }
  function pump() {
    while (running < 4 && waiting.length) {
      const [fn, ok, no] = waiting.shift(); running++;
      fn().then(ok, no).finally(() => { running--; pump(); });
    }
  }
  async function getJSON(url) {
    const r = await fetch(url); if (!r.ok) throw new Error("the card database answered " + r.status);
    return r.json();
  }
  function price(id, force) {
    const c = PX[id];
    if (c && c.at && !force && Date.now() - c.at < DAY) return Promise.resolve(c);
    return inflight[id] || (inflight[id] = slot(() => getJSON(API + "/cards/" + encodeURIComponent(id)))
      .then(k => { PX[id] = slim(k); savePX(); return PX[id]; })
      .catch(() => PX[id]).finally(() => { delete inflight[id]; }));
  }
  let redrawT = 0;
  const soon = () => { clearTimeout(redrawT); redrawT = setTimeout(draw, 250); };
  function refresh(ids) {  // fetch whatever is missing or a day old, then redraw once
    const stale = ids.filter(id => !PX[id] || !PX[id].at || Date.now() - PX[id].at > DAY);
    stale.forEach(id => price(id).then(soon));
  }
  // Set names and order (newest last), kept a week.
  let SETS = null;
  function sets() {
    if (SETS) return SETS;
    try { const c = JSON.parse(localStorage.fpTcgSets || "null"); if (c && Date.now() - c.at < 7 * DAY) return (SETS = Promise.resolve(c.list)); } catch (e) {}
    return (SETS = getJSON(API + "/sets").then(list => {
      const slimList = list.map(s => [s.id, s.name, (s.cardCount || {}).official || 0]);
      try { localStorage.fpTcgSets = JSON.stringify({at: Date.now(), list: slimList}); } catch (e) {}
      return slimList;
    }).catch(() => { SETS = null; return []; }));
  }
  let SETMAP = {}, SETORD = {};
  sets().then(list => { list.forEach(([id, name, off], i) => { SETMAP[id] = {name, off}; SETORD[id] = i; }); soon(); });
  const setName = id => (SETMAP[id] || {}).name || (PX[Object.keys(PX).find(k => PX[k].set === id)] || {}).sn || id;
  const CL = {};  // set id -> its card list (for checklists)
  function setCards(id) {
    return CL[id] || (CL[id] = getJSON(API + "/sets/" + encodeURIComponent(id)).then(d => {
      CL[id] = {name: d.name, off: (d.cardCount || {}).official || 0, total: (d.cardCount || {}).total || 0, date: d.releaseDate || "",
        cards: (d.cards || []).map(c => ({id: c.id, n: c.name, no: c.localId, img: c.image || ""}))};
      return CL[id];
    }).catch(e => { delete CL[id]; throw e; }));
  }

  // ---------------------------------------------------------------- formatting
  const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const usd = (v, cents) => "$" + v.toLocaleString(undefined, {minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0});
  const money = c => c.usd != null ? usd(c.usd, c.usd < 100) : c.eur != null ? "€" + c.eur.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2}) : "";
  function trend(c) {
    if (c.chg == null || Math.abs(c.chg) < 0.05) return "";
    const pct = Math.round(Math.abs(c.chg) * 100), up = c.chg > 0;
    return ` <span class="${up ? "up" : "dn"}" title="Cardmarket's 7-day average against its 30-day average">${up ? "&#9650;" : "&#9660;"} ${pct}% lately</span>`;
  }
  function since(now, then, goodWhenDown) {  // "▲ 12% since added"
    if (now == null || !then) return "";
    const r = now / then - 1; if (Math.abs(r) < 0.02) return "";
    const up = r > 0, good = goodWhenDown ? !up : up;
    return ` <span class="${good ? "up" : "dn"}">${up ? "&#9650;" : "&#9660;"} ${Math.round(Math.abs(r) * 100)}% since added</span>`;
  }
  function setLine(s) {
    const d = day(s.date), later = d > new Date();
    const when = d.toLocaleDateString(undefined, {month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric"});
    const extra = (s.total || 0) - (s.official || 0);
    return [s.serie && s.serie + " series", (later ? "out " : "released ") + when,
      s.official ? `${s.official} cards${extra > 0 ? ` + ${extra} secret rares` : ""}` : ""].filter(Boolean).join(" · ");
  }
  const numOf = (c, off) => off && /^\d+$/.test(c.no || "") ? `${+c.no}/${off}` : (c.no || "");
  const picture = c => `<div class="tc-img"><span>${esc(c.n || "")}</span>${c.img ? `<img src="${esc(c.img)}/low.webp" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}`;
  function acts(id, mode) {
    const n = have(id), w = wished(id), name = esc((PX[id] || {}).n || "this card");
    if (mode === "wish") return `<div class="tc-acts"><button type="button" data-got="${esc(id)}" aria-label="Got ${name}: move it to your binder">Got it</button><span class="grow"></span>
      <button type="button" data-wish="${esc(id)}" class="on" aria-pressed="true" aria-label="Remove ${name} from your wishlist">&#9829;</button></div>`;
    return `<div class="tc-acts">${n ? `<button type="button" data-sub="${esc(id)}" aria-label="One fewer ${name}">&minus;</button><span class="n" aria-label="You have ${n}">${n}</span>` : ""}
      <button type="button" data-add="${esc(id)}" aria-label="${n ? "One more" : "I have"} ${name}">${n ? "+" : "+ Have"}</button><span class="grow"></span>
      <button type="button" data-wish="${esc(id)}" class="${w ? "on" : ""}" aria-pressed="${w}" aria-label="${w ? "Remove " + name + " from" : "Add " + name + " to"} your wishlist">${w ? "&#9829;" : "&#9825;"}</button></div>`;
  }
  function tile(id, opts = {}) {
    const c = Object.assign({}, PX[id] || {}, opts.card || {});
    const off = c.so || (SETMAP[c.set || setOf(id)] || {}).off || opts.off || 0;
    const meta = [opts.showSet ? setName(c.set || setOf(id)) : "", numOf(c, off), opts.showSet ? "" : c.r].filter(Boolean).join(" · ");
    const n = have(id), entry = opts.mode === "wish" ? sec("wish")[id] : sec("binder")[id];
    const px = money(c);
    const priceLine = px ? esc(px) + (opts.mode === "binder" && n > 1 && c.usd != null ? ` <span class="tc-m" style="display:inline">· ${esc(usd(c.usd * n, c.usd * n < 100))} for ${n}</span>` : "")
      + (opts.mode === "binder" || opts.mode === "wish" ? since(c.usd, entry && entry.p, opts.mode === "wish") : trend(c)) : (c.at ? "No price yet" : "&nbsp;");
    const label = `${c.n || ""}, ${meta}${px ? ", about " + px : ""}${c.tp ? ". Opens TCGplayer." : ""}`;
    const body = `${picture(c)}${n && opts.mode !== "binder" ? `<span class="qty" aria-hidden="true">&times;${n}</span>` : ""}</div>
      <div class="tc-n">${esc(c.n || "")}</div><div class="tc-m">${esc(meta)}</div><div class="tc-p">${priceLine}</div>`;
    return `<div class="tc">${c.tp ? `<a href="https://www.tcgplayer.com/product/${encodeURIComponent(c.tp)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${body}</a>` : `<div role="group" aria-label="${esc(label)}">${body}</div>`}${acts(id, opts.mode)}</div>`;
  }

  // ---------------------------------------------------------------- tabs
  function setsTab() {
    const list = (data && data.sets || []).filter(s => s.chase && s.chase.length);
    if (!list.length) return `<p class="tcg-empty">New sets will show here after the next update.</p>`;
    const s = list[Math.min(pick, list.length - 1)];
    s.chase.forEach(c => seed(c));
    const owned = Object.keys(binder()).filter(id => setOf(id) === s.id).length;
    if (cl === s.id) return checklist(s.id);
    return `<div class="tcg-seg" role="group" aria-label="Set">${list.map((x, i) => `<button type="button" data-tcg="${i}" class="${x === s ? "on" : ""}" aria-pressed="${x === s}">${esc(x.name)}</button>`).join("")}</div>
      <div class="tcg-set"><span>${esc(setLine(s))}</span><button type="button" class="tcg-link" data-cl="${esc(s.id)}">Checklist${owned ? `: you have ${owned}` : ""} &rsaquo;</button></div>
      <div class="tcg-row${all ? " all" : ""}">${s.chase.map(c => tile(c.id, {card: c, off: s.official})).join("")}</div>
      ${s.chase.length > 6 && !all ? `<p class="tcg-more-d"><button type="button" class="tcg-pill" data-more="1">Show all ${s.chase.length}</button></p>` : ""}
      <p class="tcg-f">The most valuable cards in each set, by TCGplayer's market price (what copies recently sold for), not an offer or advice. Prices updated ${ago(data.at)} ago.</p>`;
  }
  function checklist(id) {
    const d = CL[id];
    if (!d || d.then) {
      setCards(id).then(draw, () => { searchErr = "Couldn't load that set's list. Check your connection."; draw(); });
      return `<p><button type="button" class="tcg-link" data-cl="">&lsaquo; Back</button></p><p class="tcg-empty">${searchErr ? esc(searchErr) : "Loading the set's cards…"}</p>`;
    }
    d.cards.forEach(c => { if (!PX[c.id]) seed(c); });
    const b = binder(), own = d.cards.filter(c => b[c.id]).length, offOwn = d.cards.filter(c => b[c.id] && +c.no <= d.off).length;
    const pct = d.cards.length ? Math.round(own / d.cards.length * 100) : 0;
    return `<p><button type="button" class="tcg-link" data-cl="">&lsaquo; Back</button></p>
      <div class="tcg-gh"><h3>${esc(d.name)} checklist</h3><span class="tcg-bar" role="img" aria-label="${pct}% collected"><i style="width:${pct}%"></i></span>
        <span class="m">${own} of ${d.cards.length} cards${d.off && d.off < d.cards.length ? ` · ${offOwn} of the ${d.off} in the main set` : ""}</span></div>
      <p class="tcg-empty">Tap a card to mark it as one you have; tap again to take it off. Cards you have are in color.</p>
      <div class="tcg-grid small">${d.cards.map(c => `<button type="button" class="ck ${b[c.id] ? "own" : ""}" data-tog="${esc(c.id)}" aria-pressed="${!!b[c.id]}" aria-label="${esc(c.n)}, ${esc(numOf(c, d.off))}">
        ${picture(c)}</div><div class="ckn">${esc(numOf(c, d.off))} ${esc(c.n)}</div></button>`).join("")}</div>`;
  }
  function searchBox(ph) {
    return `<form class="tcg-q" role="search" data-search="1"><input id="tcgQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(ph)}" aria-label="Search Pokémon cards by name" value="${esc(q)}"><button type="submit" class="tcg-pill">Search</button></form><div id="tcgRes">${resultsHTML()}</div>`;
  }
  function resultsHTML() {
    if (!q.trim()) return "";
    if (searchErr) return `<p class="tcg-empty">${esc(searchErr)}</p>`;
    if (!results) return `<p class="tcg-empty">Searching…</p>`;
    if (!results.length) return `<p class="tcg-empty">No cards named like “${esc(q)}”. Try just the Pokémon's name, like Charizard.</p>`;
    return `<div class="tcg-gh"><h3>Cards named like “${esc(q)}”</h3><span class="m">${results.length >= 60 ? "first 60, newest sets first" : results.length + " found, newest sets first"}</span><button type="button" class="tcg-link" data-clear="1">Clear</button></div>
      <div class="tcg-grid">${results.map(id => tile(id, {showSet: true})).join("")}</div>`;
  }
  function binderTab() {
    const b = binder(), ids = Object.keys(b);
    if (cl) return checklist(cl);
    refresh(ids);
    let total = 0, cards = 0, gain = 0, base = 0, priced = 0;
    for (const id of ids) {
      const c = PX[id] || {}, n = b[id].q; cards += n;
      if (c.usd != null) { total += c.usd * n; priced++; if (b[id].p) { gain += (c.usd - b[id].p) * n; base += b[id].p * n; } }
    }
    const sum = ids.length ? `<div class="tcg-sum"><div><b>${esc(usd(total, total < 100))}</b> <span>what your binder is worth</span></div>
      <div><span>${cards} card${cards === 1 ? "" : "s"} · ${ids.length} different${priced < ids.length ? ` · ${ids.length - priced} without a price yet` : ""}</span></div>
      ${base && Math.abs(gain) >= 1 ? `<div><span class="${gain > 0 ? "up" : "dn"}" style="font-size:14px">${gain > 0 ? "&#9650; up" : "&#9660; down"} ${esc(usd(Math.abs(gain), Math.abs(gain) < 100))}</span> <span>since you added them</span></div>` : ""}</div>` : "";
    const head = searchBox(ids.length ? "Add a card: search by name" : "Search for a card you have, like Pikachu");
    if (q.trim()) return sum + head;
    if (!ids.length) return head + `<p class="tcg-empty">Your binder is empty. Search for a card above and tap <b>+ Have</b>, or open <b>New sets</b> and use a set's checklist to mark everything you pulled. It's kept in this browser, and your Sync link carries it to your other devices.</p>`;
    // Group by set, newest set first; inside a set, most valuable first.
    const groups = {};
    ids.forEach(id => { const s = (PX[id] || {}).set || setOf(id); (groups[s] = groups[s] || []).push(id); });
    const order = Object.keys(groups).sort((a, z) => (SETORD[z] ?? -1) - (SETORD[a] ?? -1));
    const value = id => ((PX[id] || {}).usd || 0) * b[id].q;
    return sum + head + order.map(s => {
      const list = groups[s].sort((a, z) => value(z) - value(a)), off = (SETMAP[s] || {}).off || (PX[list[0]] || {}).so || 0;
      const v = list.reduce((t, id) => t + value(id), 0), pct = off ? Math.min(100, Math.round(list.filter(id => +(PX[id] || {}).no <= off).length / off * 100)) : 0;
      return `<div class="tcg-gh"><h3>${esc(setName(s))}</h3>${off ? `<span class="tcg-bar" role="img" aria-label="${pct}% of the main set"><i style="width:${pct}%"></i></span>` : ""}
        <span class="m">${list.length} different${off ? ` · ${pct}% of the set` : ""}${v ? " · " + esc(usd(v, v < 100)) : ""}</span><button type="button" class="tcg-link" data-cl="${esc(s)}">Checklist &rsaquo;</button></div>
        <div class="tcg-grid">${list.map(id => tile(id, {mode: "binder"})).join("")}</div>`;
    }).join("") + `<div class="tcg-tools"><button type="button" class="tcg-pill sm" data-export="1">Save a copy (spreadsheet file)</button><button type="button" class="tcg-pill sm" data-import="1">Add from a file</button><button type="button" class="tcg-pill sm" data-reprice="1">Update prices now</button></div>
      <p class="tcg-f">Worth is TCGplayer's market price for each card (its most valuable printing), times how many you have; it's a guide, not an offer. Prices refresh once a day. Your binder stays in this browser; the Sync link copies it to your other devices.</p>`;
  }
  function wishTab() {
    const w = wishes(), ids = Object.keys(w);
    refresh(ids);
    if (!ids.length) return `<p class="tcg-empty">Your wishlist is empty. Tap &#9825; on any card, in New sets, a checklist or a search, and it lands here with today's price, so you can see when it gets cheaper.</p>` + searchBox("Find a card you want");
    const ch = id => { const c = PX[id] || {}; return c.usd != null && w[id].p ? c.usd / w[id].p - 1 : 0; };
    ids.sort((a, z) => ch(a) - ch(z));  // biggest drops first
    const cost = ids.reduce((t, id) => t + ((PX[id] || {}).usd || 0), 0), drops = ids.filter(id => ch(id) <= -0.05).length;
    return `<div class="tcg-sum"><div><b>${esc(usd(cost, cost < 100))}</b> <span>to get one of each</span></div>
      <div><span>${ids.length} card${ids.length === 1 ? "" : "s"}${drops ? ` · <span class="up" style="font-size:14px">${drops} cheaper than when you added ${drops === 1 ? "it" : "them"}</span>` : ""}</span></div></div>
      ${searchBox("Find a card you want")}${q.trim() ? "" : `<div class="tcg-grid">${ids.map(id => tile(id, {mode: "wish", showSet: true})).join("")}</div>
      <p class="tcg-f">Sorted with the biggest price drops first. ▼ means it's cheaper now than when you added it. Prices refresh once a day.</p>`}`;
  }
  function html() {
    const nb = Object.keys(binder()).length, nw = Object.keys(wishes()).length;
    const t = (id, label, n) => `<button type="button" role="tab" data-tab="${id}" class="${tab === id ? "on" : ""}" aria-selected="${tab === id}">${label}${n ? `<span class="ct">${n}</span>` : ""}</button>`;
    return `<section class="tcg" aria-label="Pokémon cards: new sets, your binder and wishlist">
      <div class="tcg-tabs" role="tablist">${t("sets", "New sets")}${t("binder", "My binder", nb)}${t("wish", "Wishlist", nw)}</div>
      <div role="tabpanel">${tab === "binder" ? binderTab() : tab === "wish" ? wishTab() : setsTab()}</div>
      <p class="tcg-f">Card data and prices from <a href="https://tcgdex.dev" target="_blank" rel="noopener noreferrer">TCGdex</a> (TCGplayer and Cardmarket).</p></section>`;
  }

  // ---------------------------------------------------------------- actions
  function add(id, n) {
    const e = sec("binder")[id] || {}, before = e.q || 0, after = Math.max(0, before + n);
    const val = {q: after};
    if (!before && after) { val.a = Date.now(); val.p = (PX[id] || {}).usd ?? null; }
    put("binder", id, val);
    if (!before && after) price(id).then(c => { const e2 = sec("binder")[id]; if (e2 && e2.q && e2.p == null && c && c.usd != null) put("binder", id, {p: c.usd}); soon(); });
    return before;
  }
  const nameOf = id => (PX[id] || {}).n || "Card";
  function act(t) {
    const d = t.dataset;
    if (d.tab) { tab = d.tab; localStorage.fpTcgTab = tab; cl = null; q = ""; results = null; return draw(); }
    if (d.tcg) { pick = +d.tcg; all = false; draw(); const on = document.querySelector("#tcg .tcg-seg .on"); if (on) on.scrollIntoView({block: "nearest", inline: "nearest"}); return; }
    if (d.more) { all = true; return draw(); }
    if (d.cl != null) { cl = d.cl || null; searchErr = ""; draw(); const el = document.getElementById("tcg"); if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView(); return; }
    if (d.clear) { q = ""; results = null; return draw(); }
    if (d.add) { const id = d.add, b = add(id, 1); if (!b) toast(`${nameOf(id)} added to your binder`, () => { put("binder", id, {q: 0}); draw(); }); return draw(); }
    if (d.sub) { const id = d.sub, b = add(id, -1); if (b === 1) toast(`${nameOf(id)} taken out of your binder`, () => { put("binder", id, {q: 1}); draw(); }); return draw(); }
    if (d.tog) {
      const id = d.tog, b = have(id);
      if (b) { put("binder", id, {q: 0}); toast(`${nameOf(id)} unmarked`, () => { put("binder", id, {q: b}); draw(); }); }
      else { seed((CL[setOf(id)] && CL[setOf(id)].cards || []).find(c => c.id === id)); add(id, 1); }
      return draw();
    }
    if (d.wish) {
      const id = d.wish, on = wished(id);
      put("wish", id, on ? {on: 0} : {on: 1, a: Date.now(), p: (PX[id] || {}).usd ?? null});
      if (!on) price(id).then(c => { const e = sec("wish")[id]; if (e && e.on && e.p == null && c && c.usd != null) put("wish", id, {p: c.usd}); soon(); });
      toast(on ? `${nameOf(id)} off your wishlist` : `${nameOf(id)} on your wishlist`, () => { put("wish", id, {on: on ? 1 : 0}); draw(); });
      return draw();
    }
    if (d.got) { const id = d.got; add(id, 1); put("wish", id, {on: 0}); toast(`${nameOf(id)} moved to your binder`, () => { put("binder", id, {q: Math.max(0, have(id) - 1)}); put("wish", id, {on: 1}); draw(); }); return draw(); }
    if (d.export) return exportFile();
    if (d.import) return importFile();
    if (d.reprice) { Object.keys(binder()).concat(Object.keys(wishes())).forEach(id => price(id, true).then(soon)); toast("Updating prices…"); }
  }
  async function search(text) {
    q = text; results = null; searchErr = "";
    const n = ++searchN, res = document.getElementById("tcgRes");
    if (res) res.innerHTML = resultsHTML();
    if (!q.trim()) { if (res) draw(); return; }
    try {
      const list = await getJSON(API + "/cards?name=" + encodeURIComponent(q.trim()) + "&pagination:itemsPerPage=250");
      if (n !== searchN) return;
      await sets();
      list.forEach(c => seed(c));
      // Newest sets first, TCG Pocket (the phone game) last.
      const rank = c => { const s = setOf(c.id); return (/^[A-Z]/.test(s) ? -1e4 : 0) + (SETORD[s] ?? -5000); };
      results = list.sort((a, z) => rank(z) - rank(a)).slice(0, 60).map(c => c.id);
      results.slice(0, 18).forEach(id => price(id).then(() => { if (n === searchN) soonResults(); }));
    } catch (e) { if (n === searchN) searchErr = "Couldn't search right now (" + e.message + "). Try again in a minute."; }
    if (n === searchN) { const r2 = document.getElementById("tcgRes"); if (r2) r2.innerHTML = resultsHTML(); else draw(); }
  }
  let resT = 0;
  function soonResults() { clearTimeout(resT); resT = setTimeout(() => { const r = document.getElementById("tcgRes"); if (r) r.innerHTML = resultsHTML(); }, 250); }

  // A spreadsheet file (CSV) anyone can open; the first column is TCGdex's card id, so it can come back in.
  function exportFile() {
    const b = binder(), rows = [["card_id", "name", "set", "number", "quantity", "price_usd", "price_when_added_usd"]];
    for (const [id, e] of Object.entries(b)) { const c = PX[id] || {}; rows.push([id, c.n || "", setName(c.set || setOf(id)), c.no || "", e.q, c.usd ?? "", e.p ?? ""]); }
    const csv = rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], {type: "text/csv"}));
    a.download = "pokemon-binder.csv"; a.click();
    toast(`Saved ${rows.length - 1} cards to pokemon-binder.csv`);
  }
  function importFile() {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,text/csv,text/plain";
    inp.onchange = async () => {
      const text = await inp.files[0].text(); let n = 0;
      for (const line of text.split(/\r?\n/).slice(1)) {
        const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g) || [], id = (cells[0] || "").replace(/,$/, "").replace(/^"|"$/g, "").trim();
        const qty = parseInt((cells[4] || "1").replace(/[",]/g, ""), 10) || 1;
        if (!/^[\w.]+-[\w.]+$/.test(id)) continue;
        put("binder", id, {q: Math.max(have(id), qty), a: (sec("binder")[id] || {}).a || Date.now()}); n++;
      }
      toast(n ? `Added ${n} cards from the file` : "No cards found in that file (it needs a card_id column first)"); draw();
    };
    inp.click();
  }

  function draw() {
    const el = document.getElementById("tcg"); if (!el) return;
    const keep = document.activeElement && document.activeElement.id === "tcgQ";
    el.innerHTML = html();
    if (keep) { const i = document.getElementById("tcgQ"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    if (el.dataset.wired) return;
    el.dataset.wired = "1";
    el.addEventListener("click", e => {
      const t = e.target.closest("[data-tab],[data-tcg],[data-more],[data-cl],[data-clear],[data-add],[data-sub],[data-tog],[data-wish],[data-got],[data-export],[data-import],[data-reprice]");
      if (t && el.contains(t)) { e.preventDefault(); e.stopPropagation(); act(t); }
    });
    el.addEventListener("submit", e => { e.preventDefault(); const i = document.getElementById("tcgQ"); if (i) { i.blur(); search(i.value); } });
    el.addEventListener("input", e => {
      if (e.target.id !== "tcgQ") return;
      clearTimeout(searchT); const v = e.target.value;
      searchT = setTimeout(() => { if (v.trim().length >= 3 || !v.trim()) search(v); }, 450);
    });
    el.addEventListener("keydown", e => { if (e.target.id === "tcgQ") e.stopPropagation(); });  // typing a name never triggers the page's j/k/s keys
  }
  window.tcgRender = function () {
    style();
    if (data) return draw();
    draw();  // the binder and wishlist don't need the build's data
    loading = loading || fetch("data/tcg.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null)
      .then(d => { data = d; loading = null; });
    loading.then(draw);
  };
})();
