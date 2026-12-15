// Background: who and what a story is about, from Wikipedia. Opened stories only, one request each.
// Names come from the headline itself (runs of capitalized words), are looked up in one Wikipedia query,
// and the pages that exist (not disambiguation pages, not the board's own subject) show as folded cards
// under the headline: what the thing is, two sentences, and a link. Real encyclopedia text, quoted and
// credited; nothing written by AI. Loaded only when a story is opened, so it costs the main page nothing.
// Shares the page's globals (esc, DATA, selected).
(function () {
  const API = "https://en.wikipedia.org/w/api.php";
  const HTML = window.CTXH = window.CTXH || {};          // story key -> finished HTML ("" when nothing found)
  const BUSY = {};
  const STOP = new Set(("a an and as at by for from in into is it its of off on onto or out over per than the to up upon via vs with " +
    "after amid before despite during since under until while about against among around behind beyond " +
    "says say said new why how what who whom when where which will can could would should may might must more most " +
    "this that these those here there his her their our your my we you they he she i me us them all any every some no not " +
    "first last next just now today week year years day days watch live breaking report update exclusive opinion analysis review " +
    "is are was were be been being has have had do does did get gets got make makes made take takes took " +
    "january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday").split(" "));
  const SHOUT = new Set(["watch", "live", "breaking", "exclusive", "update", "opinion", "analysis", "review", "video", "photos", "new"]);
  const LINK = new Set(["of", "the", "de", "for", "and", "on", "in", "da", "von", "van", "la", "le", "del"]);
  document.head.appendChild(Object.assign(document.createElement("style"), {textContent: `
  .ctx { margin:14px 0 4px; }
  .ctx .ctx-h { display:flex; align-items:baseline; gap:8px; margin-bottom:6px; }
  .ctx .ctx-h .fine { color:var(--faint); font-size:12px; }
  .ctx details { border-top:1px solid var(--line); }
  .ctx details:last-child { border-bottom:1px solid var(--line); }
  .ctx summary { list-style:none; cursor:pointer; padding:10px 0; min-height:40px; display:flex; gap:10px; align-items:center; font-size:14px; }
  .ctx summary::-webkit-details-marker { display:none; }
  .ctx summary::after { content:"+"; margin-left:auto; color:var(--faint); font-size:18px; line-height:1; }
  .ctx details[open] summary::after { content:"\\2013"; }
  .ctx summary:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .ctx summary b { font-weight:600; color:var(--text); flex:0 1 auto; max-width:62%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .ctx summary span { flex:1 1 0; color:var(--dim); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0; }
  .ctx .ctx-b { display:flex; gap:12px; padding:0 0 12px; font-size:15px; color:var(--text); }
  .ctx .ctx-b img { width:72px; height:72px; object-fit:cover; border-radius:8px; flex:none; background:var(--sunk); }
  .ctx .ctx-b p { margin:0 0 4px; }
  .ctx .ctx-b a { font-size:13px; }
  `}));

  // Candidate names from a headline: runs of capitalized words ("Alex Pretti", "Bank of America").
  // In Title Case Headlines Every Word Is Capitalized, so there only parts of runs of two or more words count.
  function names(title) {
    const words = String(title).replace(/[‘’]/g, "'").replace(/["“”|]/g, " ").split(/\s+/).filter(Boolean);
    const caps = words.filter(w => /^[^a-z]*[A-Z]/.test(w)).length, titleCase = caps / Math.max(1, words.length) > 0.6;
    const runs = []; let run = [];
    const flush = () => { while (run.length && LINK.has(run[run.length - 1].toLowerCase())) run.pop(); if (run.length) runs.push({w: run, at: run.at0}); run = []; };
    words.forEach((raw, i) => {
      const w = raw.replace(/^[^\p{L}\p{N}]+/u, "").replace(/[^\p{L}\p{N}.]+$/u, "").replace(/'s$/, "").replace(/\.$/, "");
      const low = w.toLowerCase();
      const cap = /^\p{Lu}/u.test(w) && /\p{L}/u.test(w) && (/^\p{Lu}{2,}$/u.test(w) ? !SHOUT.has(low) : !STOP.has(low));
      if (cap) { if (!run.length) run.at0 = i; run.push(w); }
      else if (run.length && LINK.has(low) && w === low) run.push(w);
      else flush();
      if (/[:;,!?]$/.test(raw) || /'s$/.test(raw.replace(/[’]/g, "'"))) flush();
    });
    flush();
    const out = [];
    // A quoted title ('Avengers: Doomsday') is tried whole first.
    for (const m of String(title).matchAll(/(?:^|\s)['"‘“]([^'"‘’“”]{3,60})['"’”](?=[\s,.:;!?]|$)/g)) out.push({full: m[1], v: [m[1]]});
    for (const r of runs) {
      const n = r.w.length;
      if (n === 1) { if (!titleCase && r.at !== 0 && r.w[0].length > 2 && !out.some(o => o.full.includes(r.w[0]))) out.push({full: r.w[0], v: [r.w[0]]}); continue; }
      const v = [];  // the whole run first, then shorter parts of it, longest first
      for (let len = n; len >= 2; len--) for (let i = 0; i + len <= n; i++) {
        const part = r.w.slice(i, i + len); if (LINK.has(part[0].toLowerCase()) || LINK.has(part[len - 1].toLowerCase())) continue;
        v.push(part.join(" "));
      }
      out.push({full: r.w.join(" "), v: v.slice(0, 8)});
    }
    return out.slice(0, 6);
  }

  async function lookup(s) {
    const cands = names(s.title); if (!cands.length) return "";
    const titles = [...new Set(cands.flatMap(c => c.v))].slice(0, 40);
    const q = new URLSearchParams({action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1",
      prop: "extracts|pageimages|description|pageprops", exintro: "1", explaintext: "1", exsentences: "2", exlimit: "max",
      piprop: "thumbnail", pithumbsize: "160", ppprop: "disambiguation", titles: titles.join("|")});
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    let j; try { j = await (await fetch(API + "?" + q, {signal: c.signal, headers: {"Api-User-Agent": "FrontPage/" + (window.VERSION_FP || "1") + " (personal news reader)"}})).json(); } finally { clearTimeout(t); }
    const qy = j.query || {}, map = {};
    (qy.normalized || []).forEach(n => map[n.from] = n.to);
    (qy.redirects || []).forEach(r => map[r.from] = r.to);
    const resolve = x => { let y = x, k = 0; while (map[y] && k++ < 3) y = map[y]; return y; };
    const pages = Object.fromEntries((qy.pages || []).filter(p => !p.missing && !p.invalid).map(p => [p.title, p]));
    const boards = (DATA.boards || []).map(b => b.toLowerCase());
    const picked = [], seen = new Set();
    for (const c of cands) {
      for (const v of c.v) {
        const p = pages[resolve(v)];
        if (!p || seen.has(p.title)) continue;
        if (p.pageprops && "disambiguation" in p.pageprops) continue;
        const d = (p.description || "").toLowerCase(), ex = p.extract || "";
        if (/disambiguation|topics referred to|wikimedia|calendar year|surname|given name|^list of/.test(d) || ex.length < 60) continue;
        if (boards.includes(p.title.toLowerCase()) || boards.some(b => p.title.toLowerCase().endsWith(" " + b))) continue;  // the board's own subject
        seen.add(p.title); picked.push(p); break;
      }
      if (picked.length >= 3) break;
    }
    if (!picked.length) return "";
    return `<section class="ctx" aria-label="Background from Wikipedia"><div class="ctx-h"><span class="kicker">Background</span><span class="fine">from Wikipedia · check it's the same one</span></div>` +
      picked.map(p => `<details><summary><b>${esc(p.title)}</b>${p.description ? `<span>${esc(p.description)}</span>` : ""}</summary>
        <div class="ctx-b">${p.thumbnail ? `<img src="${esc(p.thumbnail.source)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
        <div><p>${esc(p.extract)}</p><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}" target="_blank" rel="noopener noreferrer">Read on Wikipedia &#8599;</a></div></div></details>`).join("") + `</section>`;
  }

  window.ctxNames = names;  // for tests
  window.ctxRender = function (s) {
    if (!s || s.key in HTML || BUSY[s.key]) return;
    BUSY[s.key] = 1;
    lookup(s).catch(() => "").then(h => {
      HTML[s.key] = h; delete BUSY[s.key];
      const slot = document.getElementById("ctx");
      if (slot && selected === s.key && h) slot.outerHTML = h;
    });
  };
})();
