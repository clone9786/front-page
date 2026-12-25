// Front Page: the Writer's desk deadline calendar (Screenwriting board) and Tune's longer lists.
// Loaded only when the Screenwriting board or Tune is opened. Shares the page's globals (DATA, esc, toast...).
"use strict";
document.head.insertAdjacentHTML("beforeend", `<style>
  .desk { margin:0 0 22px; padding:14px 18px; background:var(--panel); border:1px solid var(--line); border-radius:var(--r); }
  .dk { list-style:none; margin:0; padding:0; }
  .dk > li { padding:10px 0; border-top:1px solid var(--line); }
  .dk > li:first-child { border-top:none; }
  .dk-t { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
  .dk-t a { font:600 17px/1.3 var(--serif); color:var(--text); text-decoration:none; }
  .dk-pick { flex:none; font-size:13px; min-height:36px; }
  .dk > li.mine .dk-pick { color:var(--accent); border-color:var(--accent); }
  .dk-k, .dk-l { font-size:13px; color:var(--dim); margin-top:2px; }
  .dk-w { font-size:14px; margin-top:4px; }
  .dk-w .soon { color:var(--accent); font-weight:600; }
  .dk-w .est { font:600 11px var(--sans); text-transform:uppercase; letter-spacing:.12em; color:var(--dim); border:1px solid var(--line); border-radius:999px; padding:1px 6px; margin-right:4px; }
  .dk-f { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
</style>`);
const DESK_KEY = "fpDesk";  // contests you said you're entering: {name: 1}, kept in this browser
const deskMine = () => { try { return JSON.parse(localStorage[DESK_KEY] || "{}"); } catch (e) { return {}; } };
const dayStr = d => d.toLocaleDateString([], {month: "short", day: "numeric"});
const daysTo = iso => Math.round((new Date(iso + "T12:00:00") - new Date(new Date().toDateString() + " 12:00")) / 864e5);
function deskWhen(n) { return n === 0 ? "today" : n === 1 ? "tomorrow" : n < 0 ? "passed" : `in ${n} days`; }
// Every contest with its next date ahead, entering ones first, then by how soon.
function deskRows() {
  const D = DATA.desk, mine = deskMine(); if (!D) return [];
  return D.items.map(it => {
    const next = (it.dates || []).map(([label, date]) => ({label, date, n: daysTo(date)})).filter(x => x.n >= 0);
    return {it, next, mine: !!mine[it.name], opensIn: it.opens ? daysTo(it.opens) : null};
  }).sort((a, b) => (b.mine - a.mine) || ((a.next[0] ? a.next[0].n : 400 + (a.it.est_month || 0)) - (b.next[0] ? b.next[0].n : 400 + (b.it.est_month || 0))));
}
// Stories on the boards that name the contest (its first distinctive words), from the last four days.
function deskNews(it) {
  const key = it.name.replace(/\(.*?\)/g, "").split(/\s+/).filter(w => w.length > 3 && !/^(international|screenwriting|screenwriters|contest|competition|fellowships?|program|entertainment|television|writing|script|film|festival|final)$/i.test(w)).slice(0, 2);
  if (!key.length) return [];
  const re = new RegExp("\\b(" + key.map(w => w.replace(/[^\w]/g, "")).join("|") + ")\\b", "i"), now = Date.now() / 1000;
  return DATA.stories.filter(s => now - s.ts < 4 * 86400 && re.test(s.title) && /screen|script|writ|fellow|contest|competition|lab|program/i.test(s.title)).slice(0, 2);
}
function deskRowHTML(r) {
  const {it, next} = r, first = next[0];
  const when = first ? `<b>${esc(first.label)}</b> · ${esc(dayStr(new Date(first.date + "T12:00:00")))} · <span class="${first.n <= 14 ? "soon" : ""}">${deskWhen(first.n)}</span>`
    : r.opensIn > 0 ? `Opens ${esc(dayStr(new Date(it.opens + "T12:00:00")))}` : `<span class="est">Estimate</span> ${esc(it.est || "")}`;
  const later = next.slice(1).map(x => `${esc(x.label)} ${esc(dayStr(new Date(x.date + "T12:00:00")))}`).join(" · ");
  const opens = first && r.opensIn > 0 ? `Opens ${esc(dayStr(new Date(it.opens + "T12:00:00")))} · ` : "";
  const news = deskNews(it);
  return `<li class="${r.mine ? "mine" : ""}"><div class="dk-t"><a href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.name)} &#8599;</a>
    <button class="btn dk-pick" data-desk="${esc(it.name)}" aria-pressed="${r.mine}">${r.mine ? "&#9733; Entering" : "&#9734; I'm entering"}</button></div>
    <div class="dk-k">${esc(it.kind)} · ${esc(it.for || "")}</div><div class="dk-w">${opens}${when}</div>${later ? `<div class="dk-l">Then ${later}</div>` : ""}
    ${news.length ? `<ul class="gt">${news.map(s => `<li class="story" data-k="${esc(s.key)}"><a href="#" data-act="open">${esc(s.title)}</a></li>`).join("")}</ul>` : ""}</li>`;
}
function deskRender(el) {
  const rows = deskRows(); if (!rows.length) { el.remove(); return; }
  const checked = rows.map(r => r.it.checked).filter(Boolean).sort().pop();
  const open = el.dataset.all === "1", shown = open ? rows : rows.slice(0, 4);
  el.innerHTML = `<section class="desk" aria-label="Writer's desk: deadlines"><div class="games-h"><span class="kicker">Writer's desk · deadlines</span>
    <span class="note">From each official page${checked ? ", checked " + esc(dayStr(new Date(checked + "T12:00:00"))) : ""}. Always confirm there before you enter.</span></div>
    <ol class="dk">${shown.map(deskRowHTML).join("")}</ol>
    <div class="dk-f">${rows.length > shown.length ? `<button class="btn" data-desk-all>All ${rows.length} deadlines</button>` : ""}<button class="btn" data-desk-ics>Add ${Object.keys(deskMine()).length ? "my deadlines" : "these deadlines"} to my calendar</button></div></section>`;
  scriptShelf();
  el.onclick = e => {
    const p = e.target.closest("[data-desk]");
    if (p) { const m = deskMine(), n = p.dataset.desk; if (m[n]) delete m[n]; else m[n] = 1; localStorage[DESK_KEY] = JSON.stringify(m); deskRender(el);
      toast(m[n] ? "Entering " + n + ". The briefing reminds you two weeks before each deadline." : "Not entering " + n, () => { const k = deskMine(); if (k[n]) delete k[n]; else k[n] = 1; localStorage[DESK_KEY] = JSON.stringify(k); deskRender(el); }); return; }
    if (e.target.closest("[data-desk-all]")) { el.dataset.all = "1"; deskRender(el); return; }
    if (e.target.closest("[data-desk-ics]")) deskICS();
  };
}
// This season's screenplays, released free by the studios for awards voters: one closed shelf at the bottom of
// the board. Nothing is fetched until it's opened.
let SCRIPTS = null;
function scriptShelf() {
  if (typeof FP_SHIM === "undefined" || document.getElementById("scripts")) return;
  document.querySelector("#list").insertAdjacentHTML("beforeend", `<details class="subs" id="scripts"><summary><b>Screenplays to read</b> · this season's scripts, released free by the studios</summary><div role="status">Loading…</div></details>`);
  const el = document.getElementById("scripts"), box = el.lastElementChild;
  el.addEventListener("toggle", async () => {
    if (!el.open) return;
    try { SCRIPTS = SCRIPTS || (await (await fetch("data/film.json?v=" + Math.floor(DATA.fetched_at || 0))).json()).scripts.items; } catch (e) { box.textContent = "Couldn't load the scripts. Check your connection and open this again."; return; }
    const show = n => { box.innerHTML = `<ol class="dk">${SCRIPTS.slice(0, n).map(s => `<li><div class="dk-t"><a href="${esc(s.u)}" target="_blank" rel="noopener noreferrer">${esc(s.t)} &#8599;</a></div>${s.h ? `<div class="dk-k">${esc(s.h)}</div>` : ""}</li>`).join("")}</ol>
      ${n < SCRIPTS.length ? `<div class="dk-f"><button class="btn">All ${SCRIPTS.length} scripts</button></div>` : ""}<p class="note">Each opens Deadline's post, with the full script to read there.</p>`; box.querySelector("button.btn")?.addEventListener("click", () => show(999)); };
    show(12);
  });
}
// A calendar file of the deadlines (yours, or all of them if you haven't picked any), with reminders a week
// and a day before. It's made in your browser; nothing is sent anywhere.
function deskICS() {
  const mine = deskMine(), pick = Object.keys(mine).length ? deskRows().filter(r => r.mine) : deskRows();
  const d8 = iso => iso.replace(/-/g, ""), nx = iso => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
  const txt = s => String(s).replace(/[\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const ev = pick.flatMap(r => r.next.map(x => ["BEGIN:VEVENT", `UID:${d8(x.date)}-${r.it.name.replace(/\W+/g, "")}@frontpage`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${d8(x.date)}`, `DTEND;VALUE=DATE:${nx(x.date)}`, `SUMMARY:${txt(r.it.name + ": " + x.label + " deadline")}`,
    `DESCRIPTION:${txt("Confirm the date and enter at " + r.it.url)}`, `URL:${r.it.url}`,
    "BEGIN:VALARM", "TRIGGER:-P7D", "ACTION:DISPLAY", `DESCRIPTION:${txt(r.it.name + " deadline in a week")}`, "END:VALARM",
    "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:${txt(r.it.name + " deadline tomorrow")}`, "END:VALARM", "END:VEVENT"]));
  if (!ev.length) return toast("No dates announced yet for those. Check back when they are.");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Front Page//Writer's desk//EN", "CALSCALE:GREGORIAN", ...ev.flat(), "END:VCALENDAR"].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], {type: "text/calendar"})); a.download = "writing-deadlines.ics";
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(`Calendar file with ${ev.length} deadline${ev.length > 1 ? "s" : ""} saved. Open it to add them.`);
}
// Feeds that fixed themselves: a broken feed switches to a news search for its own site, and back when it works.
function healHTML() {
  const ev = (DATA.heal || []).slice().reverse(), now = (DATA.health || []).filter(h => h.backup);
  if (!ev.length && !now.length) return "";
  const nm = x => esc(x.replace(/^RSS /, ""));
  return `<details class="subs"><summary><b>Feeds that fixed themselves</b> · ${now.length ? now.length + " on a backup now" : "all back on their own feeds"}</summary>
    <p class="kbd" style="display:block">When a feed breaks three updates in a row, Front Page reads that site's stories from a news search instead, keeps trying the feed, and switches back when it works. Nothing for you to do.</p>
    <table class="prefs">${ev.map(e => `<tr><td>${new Date(e.t * 1000).toLocaleDateString([], {month: "short", day: "numeric"})}</td><td>${nm(e.source)} (${esc(e.board)}): ${e.what === "backup" ? "feed broke, switched to a backup search" : "feed works again, back on it"}</td></tr>`).join("")}</table></details>`;
}
function subsHTML() {
  const rows = DATA.subs || []; if (!rows.length) return "";
  const direct = rows.filter(r => r.status === "direct").length;
  return `<details class="subs"><summary><b>Where your subreddits went</b> · ${direct} of ${rows.length} have a direct replacement</summary>
    <p class="kbd" style="display:block">Reddit can't be read without an account any more, so each old sub maps to real people and outlets elsewhere. ⚠ means nothing close exists yet, so its board's other sources stand in.</p>
    <table class="prefs">${rows.map(r => `<tr><td>${r.status === "direct" ? "" : "⚠ "}r/${esc(r.sub)}</td><td>${r.status === "direct"
      ? r.via.map(v => esc(v.source.replace(/^Lemmy topic '[^']*' -> /, "Lemmy ").replace(/^News search /, "News "))).join(", ")
      : `the <a href="#" data-b="${esc(r.board)}">${esc(r.board)}</a> board`}</td></tr>`).join("")}</table></details>`;
}

// Tune: your source boosts and demotions, mutes, and the longer lists below.
function deskPrefs() {
  const ws = Object.entries(STATE.weights).filter(([k]) => k.startsWith("src:")).sort((a, b) => b[1] - a[1]);
  const row = ([k, w]) => { const name = k.slice(4), pct = Math.min(100, Math.round(w / 4 * 100));
    return `<tr><td>${esc(name)}</td><td><span class="bar" style="width:${pct}px;background:${w >= 1 ? "var(--up)" : "var(--down)"}"></span></td><td class="kbd" style="display:table-cell">${levelText(w)}</td><td><button class="x" data-reset="${esc(k)}" title="Back to normal" aria-label="Reset ${esc(name)}">reset</button></td></tr>`; };
  const dom = Object.keys(STATE.weights).filter(k => k.startsWith("dom:")).length;
  document.querySelector(".modal")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div class="modal"><div class="box"><h3 style="margin-top:0">Tune your feed</h3>
    <p>▲ shows you more from that source and a little more on the story's topics; ▼ hides the story and shows less of both. Boosts add up slowly: however many times you upvote, a source gets at most twice its usual turns, and on Today the biggest stories still lead. Your vote also never raises a whole board. Everything here stays in this browser (Sync copies it to your other devices).</p>
    ${ws.length ? `<table class="prefs">${ws.map(row).join("")}</table>` : `<p class="empty">No votes yet. Every source gets an equal turn.</p>`}
    ${ws.length || dom ? `<p><button class="btn" id="resetAll">Reset all source preferences</button></p>` : ""}
    ${window.TP ? TP.tune() : ""}
    ${healHTML()}${subsHTML()}
    <h4>Muted words</h4><p><input id="mWords" aria-label="Muted words" value="${esc(STATE.mutedWords.join(", "))}" placeholder="e.g. crypto, kardashian" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:999px;padding:8px 14px"></p>
    <h4>Muted sources and sites</h4><p><input id="mSrc" aria-label="Muted sources and sites" value="${esc(STATE.mutedSources.join(", "))}" placeholder="e.g. CNBC, foxnews.com" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:999px;padding:8px 14px"></p>
    <p><button class="btn" id="mSave">Save mutes</button> <button class="btn" onclick="this.closest('.modal').remove()">Close</button></p>
    </div></div>`);
  document.querySelectorAll("[data-reset]").forEach(b => b.onclick = async () => {
    const k = b.dataset.reset; delete STATE.weights[k]; await patch([{section:"weights", key:k, value:null}]); renderList(); openPrefs(); });
  const ra = $("#resetAll"); if (ra) ra.onclick = async () => { await setList("weights", Object.fromEntries(Object.entries(STATE.weights).filter(([k]) => k.startsWith("topic:")))); renderList(); openPrefs(); };
  $("#mSave").onclick = async () => {
    const split = v => v.split(",").map(x => x.trim()).filter(Boolean);
    await setList("mutedWords", split($("#mWords").value)); await setList("mutedSources", split($("#mSrc").value));
    document.querySelector(".modal")?.remove(); renderList(); toast("Mutes saved");
  };
}

// PC only: the AI take settings (the hosted copy has its own Settings in static.js). Kept here, off the main page.
async function openSettings() {
  INFO = await api("/api/info");
  if (!INFO.local) { alert("Open Settings on the PC."); return; }
  document.body.insertAdjacentHTML("beforeend", `<div class="modal"><div class="box"><h3 style="margin-top:0">Settings</h3>
    <h4>AI take</h4>
    <p>An optional, clearly labeled summary of the real comments on a story, written by Claude (${esc(INFO.ai_model)}). It never posts or pretends to be a person.</p>
    <ol style="padding-left:18px">
      <li>Go to <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">console.anthropic.com</a>, sign in, add a few dollars of credit, and create an API key.</li>
      <li>Paste it below and press Save. It stays in ai_key.txt on this PC only.</li>
      <li>Press Test. Each AI take costs roughly 5 cents.</li>
    </ol>
    <p><input id="aiKey" type="password" placeholder="${INFO.ai_has_key ? "Saved key " + esc(INFO.ai_key_hint) + " (paste to replace)" : "sk-ant-..."}" style="width:100%;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:7px"></p>
    <p><label><input type="checkbox" id="aiOn" ${INFO.ai_enabled ? "checked" : ""}> Turn on the AI take</label></p>
    <p><button class="btn" id="aiSave">Save</button> <button class="btn" id="aiTest">Test</button> <span id="aiMsg" class="kbd"></span></p>
    <button class="btn" onclick="this.closest('.modal').remove()">Close</button></div></div>`);
  $("#aiSave").onclick = async () => {
    const body = {ai_enabled: $("#aiOn").checked}; const k = $("#aiKey").value.trim(); if (k) body.api_key = k;
    await api("/api/settings", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body)});
    $("#aiMsg").textContent = "Saved."; $("#aiKey").value = ""; INFO = await api("/api/info");
  };
  $("#aiTest").onclick = async () => {
    $("#aiMsg").textContent = "Testing...";
    const r = await api("/api/ai_test", {method:"POST", headers:{"content-type":"application/json"}, body:"{}"});
    $("#aiMsg").textContent = r.ok ? "Works: " + r.text : "Problem: " + r.text;
  };
}

// PC only: links for opening Front Page on a phone (the hosted copy shows Sync here instead).
async function openPhone() {
  const info = await api("/api/info");
  const links = info.phone_links || [];
  const home = links.filter(l => !l.includes("//100.")), ts = links.filter(l => l.includes("//100."));
  const box = links.length ? `<p><b>On the same Wi-Fi:</b> open this link on your phone (text or email it to yourself). It unlocks that phone once; after that, the bookmark or home-screen icon just works.</p>
      ${home.map(l => `<code>${esc(l)}</code>`).join("")}
      ${ts.length ? `<p><b>Anywhere (Tailscale):</b></p>${ts.map(l => `<code>${esc(l)}</code>`).join("")}` : ""}
      <p><b>Make it an app:</b> iPhone: Share, then Add to Home Screen. Android: menu, then Add to Home screen.</p>
      <p><b>First time only:</b> if Windows asks whether to let Python use networks, pick Private networks and Allow.</p>
      ${ts.length ? "" : `<p><b>Away from home:</b> install Tailscale (free) on this PC and your phone, sign in to the same account on both, then restart Front Page. A second link that works anywhere will show up here.</p>`}
      <p class="kbd">The PC has to be on with Front Page running. Only devices that opened a link with the key can get in.</p>`
    : info.phone_enabled === false ? `<p>Phone access is off. Set "phone_access": true in config.json and restart.</p>`
    : `<p>Open this on the PC itself to see the phone link.</p>`;
  document.body.insertAdjacentHTML("beforeend", `<div class="modal"><div class="box"><h3 style="margin-top:0">Use Front Page on your phone</h3>${box}<button class="btn" onclick="this.closest('.modal').remove()">Close</button></div></div>`);
}
