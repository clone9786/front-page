// Conversations: the parts of Front Page about real people talking, loaded only when needed.
//   Today        "Best conversations": the stories where people are actually going back and forth
//                (data/talk.json, picked at build time by talk.py: replies between different people,
//                comments with something to say, how many people and places; never votes, never
//                rage-bait), each with a real top comment and the best reply to it. Above them, "Back to
//                your conversations": threads you've read that have new comments since.
//   Story page   comments posted since you last read this discussion are marked "new", with a line
//                saying how many and a button to jump to the first; ☆ on any comment saves it.
//   Saved        your saved comments, with who said it, where, and the story it was on.
// What you've read is kept in this browser (localStorage.fpTalk: {story key: {t, n}}, 10 days). Saved
// comments live in fpState.ckept so the Sync link carries them (each entry has t; an unsaved comment
// stays as {off:1} so a sync merge knows it was removed). Shares the page's globals.
(function () {
  const css = `
  .tk { margin:26px 0 8px; padding:16px 18px 6px; background:var(--panel); border:1px solid var(--line); border-radius:var(--r); }
  .tk > .kicker { color:var(--accent); }
  .tk .note { color:var(--dim); font-size:13px; margin:4px 0 4px; }
  .tk-back { list-style:none; margin:8px 0 4px; padding:0; }
  .tk-back li { padding:8px 0; border-top:1px solid var(--line); }
  .tk-back a { font:600 17px/1.3 var(--serif); color:var(--text); text-decoration:none; display:block; }
  .tk-back .meta b { color:var(--accent); }
  .tk-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:0 26px; }
  .tk-c { padding:14px 0; border-top:1px solid var(--line); min-width:0; }
  .tk-c h3 { margin:5px 0 10px; font:600 19px/1.25 var(--serif); }
  .tk-c h3 a { color:var(--text); text-decoration:none; }
  .tk-c h3 a:hover { text-decoration:underline; }
  .tk-q { margin:0; padding:0 0 0 14px; border-left:3px solid var(--accent); }
  .tk-q p { margin:0; font-size:16px; line-height:1.5; overflow-wrap:anywhere; }
  .tk-r { margin:10px 0 0 14px; padding:0 0 0 14px; border-left:2px solid var(--line); color:var(--dim); }
  .tk-r p { margin:0; font-size:14px; line-height:1.5; overflow-wrap:anywhere; }
  .tk-who { display:flex; align-items:center; gap:6px; margin-top:6px; font-size:13px; color:var(--faint); }
  .tk-who b { color:var(--dim); font-weight:600; }
  .tk-who a { color:var(--link); }
  .tk-who .av { width:20px; height:20px; border-radius:50%; color:#fff; font:600 11px/20px var(--sans); text-align:center; flex:none; }
  .tk-foot { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; margin-top:10px; font-size:13px; color:var(--faint); }
  .tk-go { margin-left:auto; border:1px solid var(--line); background:none; color:var(--text); border-radius:999px; padding:0 14px; min-height:40px; font:600 14px var(--sans); cursor:pointer; }
  .tk-more { border:none; background:none; color:var(--link); font:600 14px var(--sans); padding:0; min-height:40px; cursor:pointer; }
  .tk button:focus-visible, .tk a:focus-visible, .tk-since button:focus-visible, .tk-sv:focus-visible, .tks button:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .tk-since { display:flex; flex-wrap:wrap; align-items:center; gap:6px 12px; margin:10px 0 4px; padding:8px 14px; border-radius:999px; background:var(--sunk); font-size:14px; }
  .tk-since b { color:var(--accent); }
  .tk-since button { border:none; background:none; color:var(--link); font:600 14px var(--sans); padding:0; min-height:32px; cursor:pointer; }
  .c.cnew > .who b::after { content:"new"; margin-left:6px; padding:1px 7px; border-radius:999px; background:var(--accent); color:var(--bg); font:600 11px/1.5 var(--sans); }
  .c.cnew > .txt { border-left:2px solid var(--accent); padding-left:10px; }
  .tk-sv { border:none; background:none; color:var(--faint); font-size:17px; min-width:40px; min-height:32px; cursor:pointer; padding:0; }
  .tk-sv[aria-pressed="true"] { color:var(--accent); }
  .tks { margin:4px 0 22px; }
  .tks > h2 { font:600 12px/1 var(--sans); letter-spacing:.12em; text-transform:uppercase; color:var(--faint); margin:18px 0 8px; }
  .tks article { padding:14px 0; border-top:1px solid var(--line); }
  .tks .tk-on { display:block; font:600 15px/1.3 var(--serif); color:var(--text); text-decoration:none; margin-bottom:8px; }
  .tks .tk-q p { white-space:pre-line; }
  @media (max-width:900px) {
    .tk { padding:14px 14px 4px; margin:22px 0 6px; }
    .tk-grid { grid-template-columns:1fr; }
    .tk-c h3 { font-size:18px; }
    .tk-c .tk-q p { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:4; overflow:hidden; }
    .tk-c .tk-r p { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; }
  }`;
  document.head.insertAdjacentHTML("beforeend", `<style>${css}</style>`);

  const now = () => Math.floor(Date.now() / 1000);
  const readLS = (k, d) => { try { return JSON.parse(localStorage[k] || "") || d; } catch (e) { return d; } };
  let TALK = null, loading = null, showAll = false;
  const load = () => loading || (loading = fetch("data/talk.json?v=" + (DATA.fetched_at || 0)).then(r => r.ok ? r.json() : null).catch(() => null).then(j => (TALK = j)));

  // ---- what you've read of each conversation
  const SEEN = readLS("fpTalk", {});
  function saveSeen() {
    const cut = now() - 10 * 86400;
    let rows = Object.entries(SEEN).filter(([, v]) => v.t > cut).sort((a, b) => b[1].t - a[1].t).slice(0, 400);
    for (const k of Object.keys(SEEN)) delete SEEN[k];
    Object.assign(SEEN, Object.fromEntries(rows));
    try { localStorage.fpTalk = JSON.stringify(SEEN); } catch (e) {}
  }

  // ---- saved comments (fpState.ckept)
  const st = () => readLS("fpState", {});
  const kept = () => st().ckept || {};
  function putKept(id, val) {
    const s = st(); s.ckept = s.ckept || {};
    s.ckept[id] = Object.assign(val, {t: Date.now()});
    s.updated = Date.now();
    try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); }
  }
  const cid = (u, a, ts) => (u || "") + "#" + a + "|" + (ts || 0);

  const av = a => `<span class="av" style="background:${hue(a)}" aria-hidden="true">${esc((a || "?").replace(/^@/, "")[0].toUpperCase())}</span>`;
  const muted = a => (STATE.mutedAuthors || []).includes(a);
  const places = p => p.length < 2 ? esc(p[0] || "") : esc(p.slice(0, -1).join(", ")) + " and " + esc(p[p.length - 1]);

  // ---- a prediction from the Game Room (play.js, fpState.calls) whose day has come: one quiet line on Today
  function dueCalls() {
    const d = new Date(), t = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const due = Object.values(st().calls || {}).filter(c => !c.off && !c.ans && c.due <= t);
    // and the novel you're in the middle of (read.js, fpState.novel), until today's installment is read
    const nv = Object.values(st().novel || {}).filter(v => !v.off && v.i > 1 && v.i <= v.n).sort((a, b) => b.t - a.t)[0];
    const book = nv && nv.d !== t ? `<p class="tk-since"><span><b>${esc(nv.h)}</b>, installment ${nv.i} of ${nv.n}</span><button data-view="read" onclick="window.RD_GO=1">Read it</button></p>` : "";
    return book + (due.length ? `<p class="tk-since"><span><b>You called it:</b> ${esc(due[0].q)}${due.length > 1 ? ` and ${due.length - 1} more` : ""}</span><button data-view="room">Were you right?</button></p>` : "");
  }

  // ---- Today
  async function today() {
    await load();
    const el = $("#tkt"); if (!el) return;
    const shot = dueCalls();
    if (!TALK) { el.innerHTML = shot; return; }
    const by = new Map(DATA.stories.map(s => [s.key, s]));
    const ok = s => s && !STATE.hidden[s.key] && !(STATE.mutedSources || []).includes(s.source);
    const back = DATA.stories.filter(s => s.pre && SEEN[s.key] && ok(s) && (TALK.n[s.pre] || 0) - SEEN[s.key].n >= 3)
      .map(s => ({s, d: TALK.n[s.pre] - SEEN[s.key].n})).sort((a, b) => b.d - a.d).slice(0, 3);
    // Breadth first: one per section until every section has had a turn, then the rest in order.
    const pool = (TALK.top || []).filter(x => ok(by.get(x.k)) && !muted(x.q.a) && !back.some(b => b.s.key === x.k)), used = new Set(), picks = [];
    for (const x of pool) if (!used.has(groupOf(x.b))) { used.add(groupOf(x.b)); picks.push(x); }
    for (const x of pool) if (!picks.includes(x)) picks.push(x);
    if (!picks.length && !back.length) { el.innerHTML = shot; return; }
    const n = isMobile() ? 3 : 4, shown = showAll ? picks : picks.slice(0, n);
    el.innerHTML = shot + `<section class="tk" aria-labelledby="tk-h"><span class="kicker" id="tk-h">Best conversations</span>
      <p class="note">Where people are going back and forth with each other right now. Picked by the replies between real people, not by votes or size; headlines written to start a fight are left out.</p>
      ${back.length ? `<ul class="tk-back" aria-label="Back to your conversations">${back.map(({s, d}) => `<li class="story" data-k="${esc(s.key)}"><a href="#" data-act="open">${esc(s.title)}</a><span class="meta"><b>${d} new comments</b> since you read it ${ago(SEEN[s.key].t)} ago</span></li>`).join("")}</ul>` : ""}
      <div class="tk-grid">${shown.map(card).join("")}</div>
      ${picks.length > n ? `<button class="tk-more" data-tk-more aria-expanded="${showAll}">${showAll ? "Fewer" : `More conversations (${picks.length - n})`}</button>` : ""}</section>`;
  }
  function card(x) {
    const read = SEEN[x.k];
    return `<article class="tk-c story" data-k="${esc(x.k)}">${kick(x.b)}
      <h3><a href="#" data-act="open">${esc(x.h)}</a></h3>
      <blockquote class="tk-q"><p>&ldquo;${esc(x.q.x)}&rdquo;</p><div class="tk-who">${av(x.q.a)}<b>${esc(x.q.a)}</b>${x.q.u ? ` on <a href="${esc(x.q.u)}" target="_blank" rel="noopener noreferrer">${esc(x.q.s)}</a>` : ""}</div></blockquote>
      ${x.r && !muted(x.r.a) ? `<blockquote class="tk-r"><p>${esc(x.r.x)}</p><div class="tk-who">${av(x.r.a)}<b>${esc(x.r.a)}</b> replied</div></blockquote>` : ""}
      <div class="tk-foot"><span>${x.n} comments${x.p.length > 1 ? " · in " + places(x.p) : ""}${read ? " · you've read it" : ""}</span><button class="tk-go" data-act="open">Read the conversation &rsaquo;</button></div></article>`;
  }

  // ---- story page
  const PREV = {};  // this visit: when you last read each conversation before now
  let CUR = null;
  function detail(d) {
    if (!d || d.error || !d.story || DTAB !== "source") return;
    const k = d.story.key, all = new Map();
    let n = 0;
    const walk = (t, cs) => { for (const c of cs || []) { n++; all.set(c.author + "|" + (c.ts || 0), {c, t}); walk(t, c.replies); } };
    for (const t of d.threads || []) walk(t, t.comments);
    if (!n) return;
    if (!(k in PREV)) { PREV[k] = (SEEN[k] || {}).t || 0; SEEN[k] = {t: now(), n}; saveSeen(); }
    else if (n > (SEEN[k] || {}).n) { SEEN[k].n = n; saveSeen(); }
    CUR = {d, all};
    const since = PREV[k], K = kept();
    let fresh = 0, first = null;
    for (const el of document.querySelectorAll("#detail .c[data-ts]")) {
      const who = el.querySelector(":scope > .who"), a = who && who.querySelector("b");
      if (!a) continue;
      const hit = all.get(a.textContent + "|" + el.dataset.ts);
      if (since && +el.dataset.ts > since) { el.classList.add("cnew"); fresh++; first = first || el; }
      if (hit && !who.querySelector(".tk-sv")) {
        const on = K[cid(hit.t.thread_url, hit.c.author, hit.c.ts)]; const live = on && !on.off;
        who.querySelector(".tog").insertAdjacentHTML("beforebegin", `<button class="tk-sv" data-tk-sv aria-pressed="${!!live}" aria-label="${live ? "Saved comment" : "Save this comment"}" title="Save this comment">${live ? "&#9733;" : "&#9734;"}</button>`);
      }
    }
    const at = document.querySelector("#detail .places") || document.querySelector("#detail .csort");
    if (since && fresh && at && !document.querySelector("#detail .tk-since"))
      at.insertAdjacentHTML("beforebegin", `<div class="tk-since" role="status"><span><b>${fresh} new comment${fresh > 1 ? "s" : ""}</b> since you read this ${ago(since)} ago</span><button data-tk-jump>Jump to the first &rsaquo;</button></div>`);
  }

  // ---- Saved
  function saved() {
    const el = $("#tks"); if (!el) return;
    const rows = Object.entries(kept()).filter(([, v]) => !v.off).sort((a, b) => b[1].t - a[1].t);
    const empty = el.previousElementSibling; if (empty && empty.classList.contains("empty")) empty.hidden = rows.length > 0;
    if (!rows.length) { el.innerHTML = ""; return; }
    const by = new Set(DATA.stories.map(s => s.key));
    el.innerHTML = `<section class="tks" aria-labelledby="tks-h"><h2 id="tks-h">Saved comments</h2>${rows.map(([id, v]) => `<article${by.has(v.k) ? ` class="story" data-k="${esc(v.k)}"` : ""}>
      ${by.has(v.k) ? `<a href="#" class="tk-on" data-act="open">On: ${esc(v.h)}</a>` : `<a class="tk-on" href="${esc(v.u)}" target="_blank" rel="noopener noreferrer">On: ${esc(v.h)}</a>`}
      <blockquote class="tk-q"><p>${esc(v.x)}</p><div class="tk-who">${av(v.a)}<b>${esc(v.a)}</b>${v.u ? ` on <a href="${esc(v.u)}" target="_blank" rel="noopener noreferrer">${esc(v.s)}</a>` : ""}${v.ts ? ` · ${ago(v.ts)} ago` : ""}<button class="tk-sv" data-tk-un="${esc(id)}" aria-pressed="true" aria-label="Unsave this comment" style="margin-left:auto">&#9733;</button></div></blockquote></article>`).join("")}</section>`;
  }

  document.addEventListener("click", e => {
    const t = e.target;
    if (t.closest("[data-tk-more]")) { showAll = !showAll; return today(); }
    if (t.closest("[data-tk-jump]")) { const c = document.querySelector("#detail .c.cnew"); if (c) { c.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); c.setAttribute("tabindex", "-1"); c.focus({preventScroll: true}); } return; }
    const un = t.closest("[data-tk-un]");
    if (un) {
      const id = un.dataset.tkUn, old = kept()[id];
      putKept(id, {off: 1}); saved();
      return toast("Comment unsaved", () => { putKept(id, Object.assign({}, old, {off: undefined})); saved(); });
    }
    const sv = t.closest("[data-tk-sv]");
    if (sv && CUR) {
      const el = sv.closest(".c"), hit = CUR.all.get(el.querySelector(":scope > .who b").textContent + "|" + el.dataset.ts);
      if (!hit) return;
      const s = CUR.d.story, id = cid(hit.t.thread_url, hit.c.author, hit.c.ts), on = kept()[id];
      if (on && !on.off) { putKept(id, {off: 1}); toast("Comment unsaved"); }
      else { putKept(id, {a: hit.c.author, x: (hit.c.text || "").slice(0, 3000), ts: hit.c.ts || 0, s: hit.t.source || "", u: hit.t.thread_url || "", k: s.key, h: s.title}); toast("Comment saved. It's in Saved."); }
      const live = !(kept()[id] || {}).off;
      sv.setAttribute("aria-pressed", live); sv.setAttribute("aria-label", live ? "Saved comment" : "Save this comment"); sv.innerHTML = live ? "&#9733;" : "&#9734;";
    }
  });

  window.TK = {today, detail, saved};
})();
