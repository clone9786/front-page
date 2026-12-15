// Anime & Manga (anime.js): this week's episodes, a newcomer's guide ("Start here"), manga, and the words
// fans use, all from AniList data built into data/anime.json by anime.py. Loaded only when the Anime & Manga
// board is open, or on Today when you follow a show, so the main page stays light. Shares the page's globals
// ($, esc, toast, renderList). Nothing here is written by AI: synopses are AniList's own; the glossary is ours.
(function () {
  let A = null, LOADING = null, WEEK = false, LAST = null, GENRE = null, MTAB = "trending";
  const TABS = [["start", "Start here"], ["week", "This week"], ["manga", "Manga"], ["words", "Words"]];
  const st = document.createElement("style");
  st.textContent = `
  .ani { margin:6px 0 22px; padding-bottom:22px; border-bottom:1px solid var(--line); }
  .ani-tabs { display:flex; gap:2px; background:var(--sunk); border-radius:999px; padding:3px; width:max-content; max-width:100%; overflow-x:auto; scrollbar-width:none; margin-bottom:14px; }
  .ani-tabs button, .ani-chips button { border:none; background:none; padding:8px 14px; border-radius:999px; font:14px var(--sans); color:var(--dim); cursor:pointer; white-space:nowrap; min-height:36px; }
  .ani-tabs button[aria-selected="true"] { background:var(--panel); color:var(--text); box-shadow:var(--shadow); font-weight:600; }
  .ani-chips { display:flex; gap:6px; overflow-x:auto; scrollbar-width:none; margin:0 0 12px; padding-bottom:2px; }
  .ani-chips button { border:1px solid var(--line); padding:6px 13px; min-height:34px; }
  .ani-chips button[aria-pressed="true"] { border-color:var(--text); color:var(--text); font-weight:600; }
  .ani-lede { font-size:14px; color:var(--dim); margin:0 0 12px; max-width:640px; }
  .ani-row { display:flex; gap:14px; overflow-x:auto; scroll-snap-type:x proximity; scrollbar-width:thin; padding:2px 2px 8px; }
  .ac { flex:0 0 132px; scroll-snap-align:start; position:relative; min-width:0; }
  .ac .cv { display:block; width:100%; aspect-ratio:2/3; border-radius:10px; overflow:hidden; background:var(--sunk); border:none; padding:0; cursor:pointer; }
  .ac img { width:100%; height:100%; object-fit:cover; display:block; }
  .ac.mine .cv { box-shadow:0 0 0 2px var(--accent); }
  .ac .tt { font-family:var(--serif); font-size:14px; line-height:1.25; margin-top:7px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .ac .am { font-size:13px; color:var(--dim); margin-top:3px; }
  .ac .am b { color:var(--accent); font-weight:600; }
  .aw a { font-size:13px; color:var(--link); text-decoration:none; }
  .ac .af { position:absolute; top:6px; right:6px; width:40px; height:40px; border-radius:999px; border:none; cursor:pointer; background:rgba(0,0,0,.55); color:#fff; font-size:18px; line-height:40px; padding:0; }
  .ac .af[aria-pressed="true"] { background:var(--accent); }
  .ani-note { font-size:13px; color:var(--faint); margin-top:10px; }
  .ani-note a { color:var(--link); text-decoration:none; }
  .ani-more { margin-top:8px; }
  .ani-wk h4 { font:600 12px var(--sans); text-transform:uppercase; letter-spacing:.12em; color:var(--faint); margin:18px 0 6px; }
  .ani-wk ul, .ani-today ul { list-style:none; margin:0; padding:0; }
  .ani-wk li { display:flex; gap:10px; align-items:baseline; padding:8px 0; border-top:1px solid var(--line); }
  .ani-wk .tm { flex:0 0 72px; font-size:13px; color:var(--dim); font-variant-numeric:tabular-nums; }
  .ani-wk .nm { flex:1; min-width:0; }
  .ani-wk .nm button { border:none; background:none; padding:0; color:var(--text); font:16px var(--serif); text-align:left; cursor:pointer; }
  .ani-wk .ep { font-size:13px; color:var(--dim); white-space:nowrap; }
  .ani-wk li.mine .nm button { color:var(--accent); }
  .ani-words { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:4px 26px; margin:0; }
  .ani-words div { padding:10px 0; border-top:1px solid var(--line); }
  .ani-words dt { font:600 16px var(--serif); }
  .ani-words dd { margin:3px 0 0; font-size:14px; color:var(--dim); line-height:1.45; }
  .ani-today ul { display:grid; gap:8px; }
  .ani-today li { display:flex; gap:10px; align-items:center; }
  .ani-today .pi { width:36px; height:54px; border-radius:6px; overflow:hidden; background:var(--sunk); flex:none; }
  .ani-today .pi img { width:100%; height:100%; object-fit:cover; display:block; }
  .ani-today .nm { border:none; background:none; padding:0; text-align:left; cursor:pointer; font:16px var(--serif); color:var(--text); }
  .ani-today .am { font-size:13px; color:var(--dim); }
  dialog.ani-dlg { border:none; border-radius:16px; padding:0; width:min(640px, calc(100vw - 32px)); max-height:min(86vh, 760px); background:var(--panel); color:var(--text); box-shadow:0 20px 60px #0006; }
  dialog.ani-dlg::backdrop { background:#0008; }
  .ani-dlg .in { display:grid; grid-template-columns:150px 1fr; gap:18px; padding:22px; }
  .ani-dlg .pic { aspect-ratio:2/3; border-radius:10px; overflow:hidden; background:var(--sunk); }
  .ani-dlg .pic img { width:100%; height:100%; object-fit:cover; display:block; }
  .ani-dlg h2 { font:600 27px/1.2 var(--serif); margin:0; padding-right:36px; }
  .ani-dlg .alt { font-size:13px; color:var(--faint); margin-top:4px; }
  .ani-dlg .facts { font-size:14px; color:var(--dim); margin:10px 0 0; }
  .ani-dlg .cr { font-size:14px; margin:8px 0 0; }
  .ani-dlg .cr span { color:var(--dim); }
  .ani-dlg .about { grid-column:1 / -1; font-size:16px; line-height:1.5; margin:0; }
  .ani-dlg .src { grid-column:1 / -1; font-size:13px; color:var(--faint); margin:-8px 0 0; }
  .ani-like { grid-column:1 / -1; }
  .ani-like h3 { font:600 12px/1 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--faint); margin:4px 0 10px; }
  .ani-like .row { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; }
  .ani-like .lk { display:block; align-self:start; text-align:left; background:none; border:none; padding:0; color:var(--text); font:600 13px/1.3 var(--sans); cursor:pointer; }
  .ani-like .lk .pic { aspect-ratio:2 / 3; border-radius:8px; overflow:hidden; background:var(--sunk); margin-bottom:6px; }
  .ani-like .lk img { width:100%; height:100%; object-fit:cover; display:block; }
  .ani-like .lk:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .ani-dlg .ani-acts { grid-column:1 / -1; display:flex; flex-wrap:wrap; gap:8px; }
  .ani-dlg .ani-acts a.btn { text-decoration:none; }
  .ani-dlg .x { position:absolute; top:12px; right:12px; width:40px; height:40px; border-radius:999px; border:none; background:var(--sunk); color:var(--text); font-size:20px; cursor:pointer; }
  @media (max-width:900px) {
    .ani-row { margin:0 -16px; padding:2px 16px 8px; scroll-padding-inline:16px; } .ac { flex-basis:118px; }
    dialog.ani-dlg { width:100vw; max-width:100vw; margin:auto 0 0; border-radius:16px 16px 0 0; max-height:88vh; padding-bottom:env(safe-area-inset-bottom); }
    .ani-dlg .in { grid-template-columns:96px 1fr; gap:14px; padding:18px 16px; }
    .ani-dlg h2 { font-size:19px; }
  }`;
  document.head.appendChild(st);

  // The words fans use, in plain English. Written for Front Page (not by AI, not from a source).
  const WORDS = [
    ["Season and cour", "Anime premieres in four seasons a year: winter, spring, summer and fall. A cour is about 12 or 13 weekly episodes; most shows run one or two."],
    ["Simulcast", "An episode streamed outside Japan within hours of its Japanese broadcast, usually with subtitles. The times under This week are those broadcasts."],
    ["Sub and dub", "Sub means the Japanese voices with subtitles. Dub means re-voiced in English, which often arrives weeks later. Neither is the wrong way to watch."],
    ["Series composition", "The anime's head writer: plans how the story is split across episodes and usually writes the key scripts. Credited here as “Written by”."],
    ["Source material", "Most anime adapt a manga, a light novel or a game. An “anime original” has no source, so nobody knows the ending."],
    ["Manga, manhwa, manhua", "Comics from Japan, Korea and China. Manga reads right to left, back to front. Manhwa is often a full-color vertical scroll (a webtoon)."],
    ["Light novel", "A short Japanese novel with a few illustrations, often serialized online first. Many fantasy anime start as one."],
    ["Mangaka", "The person who writes and draws a manga, usually with assistants, often on a weekly deadline."],
    ["Serialization and volumes", "Manga runs chapter by chapter in a magazine or app (like Weekly Shōnen Jump), then gets collected into volumes (tankōbon)."],
    ["Shōnen, shōjo, seinen, josei", "Who the magazine was aimed at: teen boys, teen girls, adult men, adult women. Audiences, not genres. Seinen and josei tend to be the more grown-up, literary work."],
    ["Isekai", "“Another world”: someone is transported or reborn into a fantasy world. Hugely popular, and a genre of its own."],
    ["Mecha", "Giant piloted robots. Often less about the robots than about war, politics and the kids who have to fight it."],
    ["Slice of life", "Quiet stories about everyday life: school clubs, work, friendship, food. Low stakes on purpose."],
    ["Filler", "Episodes not in the source, made so a long-running anime doesn't catch up to the manga. Fans keep lists of what you can skip."],
    ["OVA, ONA, film", "An OVA went straight to video, an ONA premiered online. Films often continue a TV series, so check what comes first."],
    ["OP and ED", "The opening and ending theme sequences. Skipping is normal; some are famous music videos in their own right."],
    ["Where to watch legally", "Crunchyroll has the biggest library and most simulcasts. Netflix, Hulu and HIDIVE carry many shows too. Each show here links to where it streams."],
    ["Where to read legally", "MANGA Plus by Shueisha and the Shonen Jump app carry new chapters the day they come out in Japan. Kodansha's K Manga and Webtoon are others."],
  ];

  const mine = () => { try { return JSON.parse(localStorage.fpShows || "{}"); } catch (e) { return {}; } };
  const now = () => Date.now() / 1000;
  const dayName = t => {
    const d = new Date(t * 1000), a = new Date(); a.setHours(0, 0, 0, 0);
    const n = Math.floor((d - a) / 864e5);
    return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : d.toLocaleDateString(undefined, {weekday: "long"});
  };
  const clock = t => new Date(t * 1000).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
  const cover = (src, color) => src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
  const tint = c => c && /^#[0-9a-f]{6}$/i.test(c) ? ` style="background:${c}"` : "";
  const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  const verb = x => x.kind === "manga" ? "Read" : "Watch";
  const watch = (x, n = 1) => (x.watch || []).slice(0, n).map(w => out(w.url, `${verb(x)} on ${esc(w.site)} &#8599;`)).join(" ");
  const when = s => s.t <= now() ? `<b>New</b> · Ep ${s.ep}${s.of ? ` of ${s.of}` : ""}` : `${dayName(s.t).slice(0, 3)} ${clock(s.t)} · Ep ${s.ep}`;
  // Every title the page knows, by id, for the explainer.
  const index = () => {
    const m = {};
    const add = (x, k) => { if (!m[x.id]) m[x.id] = Object.assign({kind: k}, x); };
    (A.shows || []).forEach(x => add(x, "show"));
    Object.values((A.start || {}).anime || {}).flat().forEach(x => add(x, "anime"));
    ((A.start || {}).manga || []).forEach(x => add(x, "manga"));
    (A.manga || []).forEach(x => add(x, "manga"));
    return m;
  };
  const card = (x, sub, follow) => {
    const on = follow && !!mine()[x.id];
    return `<div class="ac${on ? " mine" : ""}"><button class="cv" data-anix="${x.id}" aria-label="About ${esc(x.title)}"${tint(x.color)}>${cover(x.img, x.color)}</button>
      ${follow ? `<button class="af" data-ani="${x.id}" aria-pressed="${on}" aria-label="${on ? "Stop following" : "Follow"} ${esc(x.title)}" title="${on ? "Following" : "Follow this show"}">${on ? "&#9733;" : "&#9734;"}</button>` : ""}
      <div class="tt" title="${esc(x.alt)}">${esc(x.title)}</div><div class="am">${sub}</div></div>`;
  };

  // This week: followed shows first, then what just came out (newest first), then what's coming (soonest first).
  function ordered() {
    const m = mine(), t = now(), shows = A.shows.filter(s => s.t > t - 86400 && s.t < t + 7 * 86400);
    const all = shows.filter(s => s.t <= t).sort((a, b) => b.t - a.t).concat(shows.filter(s => s.t > t).sort((a, b) => a.t - b.t));
    const seen = new Set(), list = [];
    all.filter(s => m[s.id]).concat(all).forEach(s => { if (!seen.has(s.id)) { seen.add(s.id); list.push(s); } });
    return list;
  }
  function weekHTML(keep) {
    const m = mine(), list = keep && LAST ? LAST : (LAST = ordered()), n = Object.keys(m).length;
    let body;
    if (WEEK) {
      const days = {};
      list.slice().sort((a, b) => a.t - b.t).forEach(s => (days[dayName(s.t)] = days[dayName(s.t)] || []).push(s));
      body = `<div class="ani-wk">${Object.entries(days).map(([d, l]) => `<h4>${esc(d)}</h4><ul>${l.map(s => `<li class="${m[s.id] ? "mine" : ""}"><span class="tm">${clock(s.t)}</span>
        <span class="nm"><button data-anix="${s.id}">${m[s.id] ? "&#9733; " : ""}${esc(s.title)}</button> <span class="ep">Ep ${s.ep}</span> <span class="aw">${(s.watch || []).slice(0, 1).map(w => out(w.url, `${esc(w.site)} &#8599;`)).join("")}</span></span></li>`).join("")}</ul>`).join("")}</div>`;
    } else body = `<div class="ani-row">${list.slice(0, 30).map(s => card(s, when(s), true)).join("")}</div>`;
    return `<p class="ani-lede">${n ? `Following ${n}. Their new episodes show on Today.` : "The most-watched shows airing now. Tap a cover to learn what it is, or &#9734; to follow it and see new episodes on Today."}</p>${body}
      <button class="btn ani-more" data-aniweek aria-expanded="${WEEK}">${WEEK ? "Back to covers" : `The whole week, day by day (${list.length})`}</button>
      <p class="ani-note">Times are the Japan broadcast, shown in your time; streaming follows within hours.</p>`;
  }
  function startHTML() {
    const S = (A.start || {}).anime || {}, gs = Object.keys(S);
    if (!gs.length) return `<p class="ani-lede">The guide is being put together. Check back after the next update.</p>`;
    if (!S[GENRE]) GENRE = gs[0];
    return `<p class="ani-lede">New to anime? Start with a finished series: one or two seasons, loved by a lot of people, not a sequel. Pick a mood, then tap a cover for what it's about, who made it and where to watch.</p>
      <div class="ani-chips" role="group" aria-label="Genre">${gs.map(g => `<button data-anig="${esc(g)}" aria-pressed="${g === GENRE}">${esc(g)}</button>`).join("")}</div>
      <div class="ani-row">${S[GENRE].map(x => card(x, `${x.eps ? x.eps + " episodes" : "Series"}${x.year ? " · " + x.year : ""}`)).join("")}</div>
      <p class="ani-note">Best-rated first, among series at least 60,000 AniList members have on their lists.</p>`;
  }
  function mangaHTML() {
    const classics = (A.start || {}).manga || [], trend = A.manga || [];
    if (!classics.length) MTAB = "trending";
    const list = MTAB === "classics" ? classics : trend;
    const sub = x => MTAB === "classics" ? `${x.kr ? "Manhwa" : "Manga"}${x.vols ? ` · ${x.vols} volumes` : ""}` : `${x.kr ? "Manhwa" : "Manga"}${x.ch ? ` · ${x.ch} ch.` : x.done ? "" : " · ongoing"}`;
    return `${classics.length ? `<div class="ani-chips" role="group" aria-label="Which manga"><button data-anim="trending" aria-pressed="${MTAB === "trending"}">Trending this week</button><button data-anim="classics" aria-pressed="${MTAB === "classics"}">Finished classics to start with</button></div>` : ""}
      <div class="ani-row">${list.map(x => card(x, sub(x))).join("")}</div>
      <p class="ani-note">${MTAB === "classics" ? "Complete stories, best-rated first, so you can read to the end." : "What AniList members are reading most right now."} Read legally on MANGA Plus, the Shonen Jump app or a publisher's app.</p>`;
  }
  function wordsHTML() {
    return `<p class="ani-lede">The words you'll run into, in plain English.</p><dl class="ani-words">${WORDS.map(([w, d]) => `<div><dt>${esc(w)}</dt><dd>${esc(d)}</dd></div>`).join("")}</dl>`;
  }
  function tab() { const t = localStorage.fpAniTab || "start"; return TABS.some(x => x[0] === t) ? t : "start"; }
  function boardHTML(keep) {
    const t = tab();
    const body = t === "week" ? weekHTML(keep) : t === "manga" ? mangaHTML() : t === "words" ? wordsHTML() : startHTML();
    return `<section class="ani" aria-label="Anime and manga guide"><div class="ani-tabs" role="tablist" aria-label="Anime and manga">${TABS.map(([k, l]) => `<button role="tab" data-anit="${k}" aria-selected="${k === t}">${l}</button>`).join("")}</div>
      <div role="tabpanel">${body}</div><p class="ani-note">Shows, covers and synopses from ${out("https://anilist.co/", "AniList")}.</p></section>`;
  }
  // Today: only when you follow shows, and only episodes out in the last day or airing in the next one.
  function todayHTML() {
    const m = mine(), t = now();
    const list = A.shows.filter(s => m[s.id] && s.t > t - 86400 && s.t < t + 86400).sort((a, b) => a.t - b.t);
    if (!list.length) return "";
    return `<section class="games ani-today" aria-label="Your shows"><div class="games-h"><span class="kicker">Your shows</span>
      <span class="note">from ${out("https://anilist.co/", "AniList")}</span></div><ul>${list.map(s => `<li><span class="pi"${tint(s.color)}>${cover(s.img)}</span><div>
      <button class="nm" data-anix="${s.id}">${esc(s.title)}</button><div class="am">${s.t <= t ? `Episode ${s.ep} is out` : `Episode ${s.ep} · ${dayName(s.t).toLowerCase()} at ${clock(s.t)}`}${s.watch && s.watch[0] ? " · " : ""}<span class="aw">${watch(s)}</span></div></div></li>`).join("")}</ul></section>`;
  }
  // The explainer: what it is, who made it, where to watch or read, from AniList's own data.
  function explain(id) {
    const x = index()[id]; if (!x) return;
    const manga = x.kind === "manga", next = A.shows.find(s => s.id === x.id), on = !!mine()[x.id];
    const facts = [manga ? (x.kr ? "Manhwa" : "Manga") : "TV series",
      x.eps ? `${x.eps} episodes` : x.of ? `${x.of} episodes` : "", x.vols ? `${x.vols} volumes` : "", x.year || "",
      (x.studio || []).length && !manga ? `Studio ${x.studio.join(" and ")}` : "", x.from && !manga ? `Based on ${/^an? /.test(x.from) ? "" : "a "}${x.from}` : ""].filter(Boolean);
    let d = $("dialog.ani-dlg");
    if (!d) { d = document.createElement("dialog"); d.className = "ani-dlg"; d.setAttribute("aria-labelledby", "ani-dlg-h"); document.body.appendChild(d); d.addEventListener("click", e => { if (e.target === d) d.close(); }); }
    d.innerHTML = `<button class="x" data-anic aria-label="Close">&times;</button><div class="in"><div class="pic"${tint(x.color)}>${cover(x.img)}</div><div>
      <h2 id="ani-dlg-h">${esc(x.title)}</h2>${x.alt && x.alt !== x.title ? `<div class="alt">${esc(x.alt)}</div>` : ""}
      <p class="facts">${facts.map(esc).join(" · ")}${(x.genres || []).length ? `<br>${x.genres.map(esc).join(", ")}` : ""}</p>
      ${(x.credits || []).map(([k, v]) => `<p class="cr"><span>${esc(k)}</span> ${v.map(esc).join(", ")}</p>`).join("")}
      ${next ? `<p class="cr"><span>${next.t <= now() ? "New:" : "Next:"}</span> episode ${next.ep}${next.t <= now() ? " is out" : `, ${dayName(next.t).toLowerCase()} at ${clock(next.t)}`}</p>` : ""}</div>
      ${x.about ? `<p class="about">${esc(x.about)}</p><p class="src">Synopsis from AniList.</p>` : ""}
      ${likeHTML(x)}
      <div class="ani-acts">${(x.watch || []).map(w => `<a class="btn" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${verb(x)} on ${esc(w.site)} &#8599;</a>`).join("")}
        ${next ? `<button class="btn" data-ani="${x.id}" aria-pressed="${on}">${on ? "&#9733; Following" : "&#9734; Follow"}</button>` : ""}
        <button class="btn" data-anis="${esc(x.title)}">Stories on Front Page</button>
        <a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">AniList page &#8599;</a></div></div>`;
    if (!d.open) d.showModal();
  }
  // If you like this, try: AniList members' top recommendations. Ones in the guide open here; others on AniList.
  function likeHTML(x) {
    const l = x.like || []; if (!l.length) return "";
    const known = index();
    return `<div class="ani-like"><h3>If you like this, try</h3><div class="row">${l.map(y => {
      const inner = `<div class="pic"${tint(y.color)}>${cover(y.img)}</div>${esc(y.title)}`;
      return known[y.id] && known[y.id].about ? `<button class="lk" data-anix="${y.id}">${inner}</button>`
        : `<a class="lk" href="${esc(y.url)}" target="_blank" rel="noopener noreferrer">${inner} &#8599;</a>`; }).join("")}</div>
      <p class="src" style="margin-top:8px">Recommended by AniList members.</p></div>`;
  }
  function paint(el, keep) {
    const h = el.dataset.today ? todayHTML() : boardHTML(keep);
    if (!h) { el.remove(); return; }
    el.innerHTML = h;
  }
  const repaint = keep => { const el = $("#ani"); if (el) paint(el, keep); };
  function load() {
    return LOADING || (LOADING = fetch("data/anime.json?v=" + ((DATA.anime || {}).at || 0)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(d => { A = d; }).catch(e => { LOADING = null; throw e; }));
  }
  window.aniRender = el => {
    if (A && (DATA.anime || {}).at === A.at) return paint(el);
    if (A) LOADING = null;  // a newer edition arrived: read the new file
    load().then(() => { if (el.isConnected) paint(el); }).catch(() => el.remove());
  };
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-ani],[data-aniweek],[data-anit],[data-anig],[data-anim],[data-anix],[data-anis],[data-anic]");
    if (!t || !A) return;
    e.preventDefault();
    const ds = t.dataset, d = $("dialog.ani-dlg");
    if (ds.anic !== undefined) return d && d.close();
    if (ds.anit) { localStorage.fpAniTab = ds.anit; return repaint(); }
    if (ds.anig) { GENRE = ds.anig; return repaint(); }
    if (ds.anim) { MTAB = ds.anim; return repaint(); }
    if (ds.aniweek !== undefined) { WEEK = !WEEK; return repaint(true); }
    if (ds.anix) return explain(ds.anix);
    if (ds.anis) { if (d) d.close(); $("#q").value = ds.anis; $("header.top").classList.add("searching"); window.scrollTo(0, 0); return renderList(); }
    const id = ds.ani, x = index()[id], name = x ? x.title : "this show";
    const flip = () => {
      const m = mine(); if (m[id]) delete m[id]; else m[id] = name;
      localStorage.fpShows = JSON.stringify(m);
      repaint(true);
      if (d && d.open) explain(id);
      return !!m[id];
    };
    toast(flip() ? `Following ${name}: new episodes go on Today` : `Stopped following ${name}`, flip);
  });
})();
