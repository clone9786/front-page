// The Reading Room, loaded only when its tab is opened:
//   a novel in ten-minute installments (public domain, Project Gutenberg; data/n/<book>/<n>.json)
//   one artwork a day, in the museum's own words (Cleveland Museum of Art, with Wikipedia on the artist)
//   the Sunday long read (Longreads' editors), the big question (written by Claude, and says so), a poem
// Where you are in a book is fpState.novel {book: {i, t, d}} (i = next installment, d = the day you last
// finished one), so the Sync link carries it. No streaks, no nagging; reading ahead is always allowed.
// data/read.json is made by reading.py. Shares the page's globals (DATA, esc, toast).
(function () {
  const $1 = s => document.querySelector(s), pad = n => String(n).padStart(2, "0");
  const day = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const st = () => { try { return JSON.parse(localStorage.fpState || "{}"); } catch (e) { return {}; } };
  const ext = (u, t, c) => /^https:\/\//.test(u || "") ? `<a ${c ? `class="${c}"` : ""} href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : "";
  const SEP = "https://plato.stanford.edu/entries/";

  // [question, the setup, the best case one way, the best case the other way, where to read more]
  const QUESTIONS = [
    ["If you could plug into a machine that gave you a perfect life, would you?", "You'd forget you ever plugged in. Every success and every friendship would feel completely real.", ["Plug in", "Everything you value reaches you as experience anyway. If the machine's life feels richer from the inside, the only thing you lose is a fact you'll never notice is missing."], ["Stay out", "We don't only want to feel loved, we want to be loved. If you'd be sad to learn your marriage was a simulation, then something besides feeling matters to you."], "hedonism/"],
    ["Replace every plank of a ship, one at a time. Is it still the same ship?", "Now suppose somebody kept the old planks and rebuilt them next door. There are two ships and one name.", ["It's the repaired one", "Things survive gradual change. Your own cells turn over, and nobody thinks you were swapped for a stranger. What counts is the unbroken history."], ["It's the rebuilt one", "If a museum had both, it would want the wood that actually sailed. An object is the stuff it's made of, and that stuff is next door."], "identity-time/"],
    ["Could you have done otherwise?", "Think of the last thing you regret. Rewind the universe to that exact moment, with every atom in place, and press play.", ["No, and that matters", "The same causes give the same result. If you couldn't have acted differently, then blaming you is like blaming the weather, however natural it feels."], ["Yes, in the way that counts", "Free doesn't mean uncaused. You acted on your own reasons, with nobody forcing you, and you'd have acted differently if your reasons had been different. That's the freedom worth having."], "freewill/"],
    ["A teleporter scans you, destroys you, and builds an exact copy on Mars. Did you travel or die?", "The copy remembers stepping in. It has your scar, your jokes, and your plans for Tuesday.", ["You traveled", "What makes you you is the chain of memory and character, and that chain is intact. Asking for the same atoms as well is superstition about matter."], ["You died", "If the machine had failed to destroy the original, there would be two people, and you'd plainly be the one still standing on Earth. Destroying you on schedule doesn't change that."], "personal-identity/"],
    ["Is it wrong to be glad about a lucky outcome of a bad decision?", "Two people drive home drunk. One arrives safely. The other hits a child who ran into the road.", ["They're equally guilty", "They made the same choice with the same care. The rest was the child's location, and nobody is a worse person because of where someone else was standing."], ["The outcome counts", "We don't actually live as if it didn't. The second driver should feel something the first shouldn't. Taking responsibility means owning what you did, not only what you meant."], "moral-luck/"],
    ["Is death bad for the person who dies?", "Epicurus said that where death is, you are not, so it can't hurt you.", ["No", "To be harmed you have to be there. You weren't troubled by the centuries before you were born, and the ones after are the same silence."], ["Yes", "It harms you by taking away. The good years you would have had are a real loss, just as a stolen inheritance is a loss even if you never hear about it."], "death/"],
    ["If you had to design a society without knowing who you'd be in it, what would you choose?", "You might wake up rich or poor, healthy or sick, brilliant or not.", ["Protect the worst-off", "You're betting your only life. A sane person makes sure the bottom is livable before worrying about how high the top goes."], ["Allow the gaps", "You might also wake up as someone with gifts and drive. Fair rules, fairly followed, can end in unequal shares, and undoing them means interfering with free choices forever."], "original-position/"],
    ["A scientist knows every physical fact about color but has never seen any. When she first sees red, does she learn something?", "She's lived in a black-and-white room and studied the brain through a black-and-white screen.", ["Yes", "Now she knows what red looks like. She already had all the physical facts, so there must be facts about the mind that physics leaves out."], ["No new fact", "She gains a skill, not a fact: she can now recognize and imagine red. Knowing how to ride a bike isn't a secret piece of information about bikes."], "qualia-knowledge/"],
    ["Does a perfect imitation of understanding count as understanding?", "A man in a room answers questions in Chinese by following a rulebook. From outside, he sounds fluent. He doesn't know a word.", ["No", "He's shuffling shapes. However good the answers get, nothing in that room knows what a single one of them means, and a faster rulebook won't fix it."], ["Maybe it does", "You're looking at the wrong part. No neuron in your head understands English either. The whole system might, and good behavior is the only evidence we ever have about anyone."], "chinese-room/"],
    ["Do we owe anything to people who don't exist yet?", "The choices that shape the far future also change who gets born in it.", ["Yes", "Hurting someone in a hundred years is still hurting someone. Being far away in time is no better an excuse than being far away in miles."], ["It's stranger than that", "Choose differently and different people are born. The ones who inherit a damaged world wouldn't exist without the damage. It's hard to say which person you wronged."], "nonidentity-problem/"],
    ["Is there such a thing as good taste?", "Someone sincerely prefers the gas-station landscape to the Rembrandt.", ["Yes", "Some people see more, because they've looked longer and compared more. They tend to agree over centuries, and you trust them when you ask what to watch."], ["No", "Pleasure can't be mistaken. The \"experts\" agree because they went to the same schools, and what survives is often what powerful people chose to keep."], "aesthetic-judgment/"],
    ["Would it be all right to break a law you think is unjust?", "You've tried voting, petitions and letters. Nothing moved.", ["Sometimes you must", "Laws have been monstrous before. Breaking one openly and accepting the penalty is a way of respecting law while refusing a wrong."], ["Be very careful", "Everyone is sure they're right. If each of us obeys only the laws we approve of, the weak lose first, because law is what protects them from the certain."], "civil-disobedience/"],
    ["How do you know you're not dreaming, or in a simulation?", "Anything you point to as proof would show up in the dream too.", ["You don't", "A test you'd pass either way isn't a test. Honesty means admitting that your most basic belief rests on nothing you can check."], ["You do", "The word \"simulation\" gets its meaning from the ordinary world. And I'm more certain that I have hands than I am of any clever premise in the argument against them."], "skepticism-content-externalism/"],
    ["If a good god exists, why is there so much suffering?", "Not only cruelty, which people cause, but also earthquakes, and illness in small children.", ["It counts against one", "A loving parent with unlimited power wouldn't allow it. \"There's a hidden reason\" could excuse anything at all, so it explains nothing."], ["It doesn't settle it", "Courage, forgiveness and free choice need a world where things can go wrong. And if such a being existed, we'd expect some of its reasons to be beyond us."], "evil/"],
    ["Does a life need to matter to the universe to matter?", "In a billion years nobody will remember any of this.", ["The scale is the point", "We want our lives to add up to something that lasts. If everything is erased, then our seriousness about it all is at least a little absurd."], ["Wrong scale", "If nothing we do now will matter in a billion years, then that fact doesn't matter now either. A good dinner isn't ruined because it ends."], "life-meaning/"],
    ["Is it wrong to eat animals?", "Leave health and habit out of it. Only the animal and you.", ["Yes", "If suffering is bad, it's bad whoever feels it. \"They aren't as smart as us\" is an argument we'd be horrified to hear about people."], ["Not in itself", "Morality grew up between creatures who can make promises and keep them. We owe animals kindness and a decent life, but not the same rights we owe each other."], "moral-animal/"]];

  document.head.insertAdjacentHTML("beforeend", `<style>
  .rd { max-width:720px; margin:0 auto; }
  .rd section { padding:26px 0; border-top:1px solid var(--line); }
  .rd section:first-child { border-top:0; padding-top:4px; }
  .rd h2 { font:700 27px/1.2 var(--serif); margin:8px 0 6px; text-wrap:balance; overflow-wrap:anywhere; }
  .rd h3 { font:600 17px/1.3 var(--serif); margin:18px 0 4px; }
  .rd .dim { color:var(--dim); font-size:14px; margin:0 0 12px; }
  .rd p { font-size:16px; line-height:1.6; margin:0 0 12px; overflow-wrap:anywhere; }
  .rd a { color:var(--link); }
  .rd .go { display:inline-flex; align-items:center; min-height:44px; padding:0 22px; border:0; border-radius:999px; background:var(--accent); color:var(--bg); font:600 16px var(--sans); cursor:pointer; text-decoration:none; }
  .rd .btn { min-height:44px; }
  .rd .rd-row { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:14px 0 0; }
  .rd h2 a { color:inherit; text-decoration:underline; text-decoration-color:var(--line); text-underline-offset:4px; }
  .rd button:focus-visible, .rd a:focus-visible, .rd summary:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .rd-bar { height:6px; border-radius:999px; background:var(--sunk); overflow:hidden; margin:12px 0 6px; } .rd-bar i { display:block; height:100%; background:var(--accent); }
  .rd-shelf { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:12px; margin-top:14px; }
  .rd-book { text-align:left; display:flex; flex-direction:column; gap:6px; min-height:190px; padding:16px 14px 14px 20px; border:0; border-radius:4px 10px 10px 4px; color:#fdf3e4; cursor:pointer; box-shadow:inset 8px 0 0 #0003, var(--shadow); font:13px/1.45 var(--sans); }
  .rd-book b { font:700 19px/1.2 var(--serif); } .rd-book small { font-size:12px; opacity:.9; } .rd-book em { margin-top:auto; font-style:normal; font-weight:600; font-size:13px; }
  .rd-art img { display:block; width:100%; max-height:78vh; object-fit:contain; background:var(--sunk); border-radius:var(--r); margin-bottom:14px; cursor:zoom-in; }
  .rd-art .look { padding:14px 16px; border-radius:var(--r); background:var(--accent-soft); margin:14px 0; } .rd-art .look p:last-child { margin:0; }
  .rd-two { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin:14px 0; } .rd-two div { padding:14px 16px; border:1px solid var(--line); border-radius:var(--r); background:var(--panel); } .rd-two b { display:block; font:600 17px/1.3 var(--serif); margin-bottom:6px; } .rd-two p { margin:0; }
  .rd-poem { font:17px/1.7 var(--serif); white-space:pre-wrap; margin:12px 0; padding-left:1.5em; text-indent:-1.5em; } .rd-poem span { display:block; min-height:1.7em; }
  .rd-page { max-width:640px; margin:0 auto; }
  .rd-page .txt p { font-family:var(--serif); font-size:var(--rd-fs, 19px); line-height:1.65; margin:0 0 1em; white-space:pre-line; hyphens:auto; }
  .rd-page .txt p.sep { text-align:center; font-weight:600; margin:2em 0 1.2em; }
  .rd-top { display:flex; align-items:center; gap:8px; margin:2px 0 22px; } .rd-top .btn { min-width:44px; } .rd-top span { margin-left:auto; }
  .rd-end { margin:34px 0 10px; padding:22px; text-align:center; border-radius:var(--r); background:var(--accent-soft); } .rd-end .rd-row { justify-content:center; } .rd-end p { margin:0; font-size:17px; }
  @media (max-width:900px) { .rd-shelf { grid-template-columns:1fr 1fr; gap:10px; } .rd-book b { font-size:17px; } .rd-two { grid-template-columns:1fr; } .rd h2 { font-size:27px; } }
  </style>`);

  const COVERS = ["#5b1a1a", "#1f3a4d", "#3b4a1f", "#4a2c5e", "#6b3d10", "#1d4a42", "#7a2338", "#2f3560", "#51401c", "#5c2f2f", "#33424a", "#0f3d57"];
  let R = null, load = null, SHELF = false, PAGE = null;
  const get = () => load || (load = fetch("data/read.json?v=" + Math.floor(DATA.fetched_at || 0)).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => R = j).catch(() => { load = null; return null; }));
  const NV = () => st().novel || {};
  // The book you're in: the one you touched last.
  function current() {
    const e = Object.entries(NV()).filter(([, v]) => !v.off).sort((a, b) => b[1].t - a[1].t)[0];
    const b = e && (R?.books || []).find(x => String(x.id) === e[0]);
    return b ? {b, ...e[1]} : null;
  }
  function put(id, v) {
    const s = st(); s.novel = s.novel || {};
    s.novel[id] = Object.assign({}, s.novel[id], v, {t: Date.now()}); s.updated = Date.now();
    try { localStorage.fpState = JSON.stringify(s); } catch (e) { toast("This browser's storage is full"); }
  }
  const mins = n => n === 1 ? "one sitting" : `${n} ten-minute sittings`;

  function novelHTML() {
    const books = R.books || [], c = current();
    if (!books.length) return `<section><span class="kicker">The novel</span><h2>The shelf is being stocked</h2><p class="dim">The books arrive with the next update of the site.</p></section>`;
    const done = c && c.i > c.b.n, today = c && c.d === day();
    const cur = !c ? "" : `<h2>${esc(c.b.title)}</h2><p class="dim">${esc(c.b.by)}, ${c.b.year}</p>
      <div class="rd-bar" role="img" aria-label="${Math.min(c.i - 1, c.b.n)} of ${c.b.n} read"><i style="width:${100 * Math.min(c.i - 1, c.b.n) / c.b.n}%"></i></div>
      <p class="dim">${done ? "Finished." : `${c.i - 1} of ${c.b.n} read.${today ? " Today's is done." : ""}`}</p>
      <div class="rd-row">${done ? "" : `<button class="go" data-rd-open="${c.b.id}" data-i="${c.i}">${today ? "Read the next one now" : c.i === 1 ? "Start reading" : "Read today's installment"}</button>`}<button class="btn" data-rd="shelf" aria-expanded="${SHELF}">${SHELF ? "Hide the shelf" : done ? "Pick another" : "Change book"}</button></div>`;
    return `<section><span class="kicker">The novel</span>${cur || `<h2>A great book, ten minutes a day</h2><p class="dim">Pick one. It's cut into short installments, and it keeps your place.</p>`}
      ${!c || SHELF ? `<div class="rd-shelf">${books.map((b, k) => { const v = NV()[b.id]; return `<button class="rd-book" style="background:${COVERS[k % COVERS.length]}" data-rd-pick="${b.id}"><b>${esc(b.title)}</b><small>${esc(b.by)}, ${b.year}</small><span>${esc(b.why)}</span><em>${v && v.i > 1 ? v.i > b.n ? "Finished" : `${v.i - 1} of ${b.n} read` : mins(b.n)}</em></button>`; }).join("")}</div>` : ""}</section>`;
  }

  // What to look for: a plain way in, by kind of work. Written by Claude; everything else here is the museum's or Wikipedia's.
  const LOOK = {Impressionism: "Stand back until it turns into a place, then get close until it falls apart into strokes. Find the shadows and see how few of them are gray or black.", "Post-Impressionism": "Look at the brushwork as its own subject. Which way do the strokes run, and does the color describe the thing, or a feeling about it?",
    Cubism: "Don't hunt for the picture right away. Find one edge you recognize and follow it, and notice that you're being shown several sides of the same thing at once.", Baroque: "Find where the light comes from, then see what it's pointing at. Everything outside it is there to push you back to that spot.",
    Renaissance: "Trace the shapes the bodies make together, often a triangle. Then check who is looking at whom, and who is looking at you.", Surrealism: "List what's perfectly ordinary in it first. The strangeness usually comes from one or two things that are in the wrong place.",
    Realism: "Look at the hands and the clothes. This kind of picture tells you who someone is by what they wear out.", Expressionism: "Name the feeling before you name the objects. Then ask which color or crooked line gave it to you.",
    Sculpture: "Imagine walking around it. Where is the weight resting? Look for the thinnest part, because that's where the artist took the biggest risk.", Print: "Look for the line. Everything here, dark or light, was built out of marks that can't be erased.", Drawing: "Find where the hand pressed hard and where it barely touched the page. The parts left unfinished are choices too.", Photograph: "Check the edges of the frame. Someone chose what to cut off, and what they left just inside.",
    Painting: "Let your eye land wherever it wants, and notice where that was. Then work out what sent it there: the brightest spot, a face, or a line leading in.", "": "Give it a slow half minute before you read on. Decide what the most important thing in it is, then see if the museum agrees."};
  function artHTML() {
    const a = R.art; if (!a) return "";
    const look = LOOK[a.style.replace(/ (\(arts\)|art)$/, "")] || LOOK[a.type] || LOOK[""], pic = u => /^https:\/\//.test(u || "") ? esc(u) : "";
    return `<section class="rd-art"><span class="kicker">Today's artwork</span><h2>${esc(a.title)}</h2><p class="dim">${esc([a.artist, a.date].filter(Boolean).join(", "))}${a.from ? `<br>${esc(a.from)}` : ""}</p>
      <a href="${pic(a.big)}" target="_blank" rel="noopener noreferrer" aria-label="See it larger"><img src="${pic(a.img)}" alt="${esc(a.title)}${a.artist ? ", by " + esc(a.artist) : ""}" loading="lazy" referrerpolicy="no-referrer"></a>
      <div class="look"><p><b>Before you read</b></p><p>${esc(look)}</p></div>
      <h3>What you're looking at</h3>${a.x.split("\n").filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("")}${a.fact ? `<p><b>Did you know?</b> ${esc(a.fact)}</p>` : ""}
      ${a.moment ? `<h3>The moment: ${esc(a.moment.t.replace(/ \(.*\)/, ""))}</h3><p>${esc(a.moment.x)} ${ext(a.moment.u, "Wikipedia")}</p>` : ""}
      ${a.who ? `<h3>The artist: ${esc(a.who.t)}</h3><p>${esc(a.who.x)} ${ext(a.who.u, "Wikipedia")}</p>` : a.about ? `<h3>The artist</h3><p>${esc(a.about)}</p>` : ""}
      <p class="dim">${esc([a.medium, a.size].filter(Boolean).join(" · "))}. “Before you read” by Claude. The rest of the story is from the ${ext(a.url, "Cleveland Museum of Art")}${/\d/.test(a.on) ? ", where it hangs now" : ""}.</p></section>`;
  }
  function longHTML() {
    const l = R.long; if (!l) return "";
    return `<section><span class="kicker">The Sunday long read</span><h2>${ext(l.url, esc(l.title)) || esc(l.title)}</h2>${l.by ? `<p class="dim">${esc(l.by)}</p>` : ""}<p>${esc(l.x)}</p><p class="dim">Picked by the editors at Longreads. One a week, and the next one is Sunday.</p></section>`;
  }
  const week = () => Math.floor((Date.now() / 864e5 + 3) / 7);
  function questionHTML(n) {
    const [q, setup, a, b, link] = QUESTIONS[((n % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length];
    return `<section id="rdq"><span class="kicker">The big question</span><h2>${esc(q)}</h2><p>${esc(setup)}</p>
      <div class="rd-two">${[a, b].map(([h, x]) => `<div><b>${esc(h)}</b><p>${esc(x)}</p></div>`).join("")}</div>
      <p class="dim">A new one every Monday. Both sides written by Claude for Front Page. The real argument, with the philosophers who made it: ${ext(SEP + link, "Stanford Encyclopedia of Philosophy")}.</p></section>`;
  }
  function poemHTML() {
    const p = R.poem; if (!p) return "";
    return `<section><span class="kicker">A poem</span><h2>${esc(p.title)}</h2><p class="dim">${esc(p.by)}</p><div class="rd-poem">${p.lines.map(l => `<span>${esc(l)}</span>`).join("")}</div></section>`;
  }
  function home() {
    PAGE = null; const l = $1("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Slow things</span><h1>Reading Room</h1><p class="tag">A novel, a picture, a question, a poem</p></header>` +
      (R ? `<div class="rd">${novelHTML()}${artHTML()}${longHTML()}${questionHTML(week())}${poemHTML()}</div>` : `<div class="empty">Couldn't load the Reading Room. Check your connection and try again.</div>`);
  }

  // _word_ in Gutenberg's texts is italics.
  const ital = s => esc(s).replace(/(^|[^\w])_([^_]+)_(?!\w)/g, "$1<em>$2</em>");
  async function page(id, i) {
    const b = (R.books || []).find(x => x.id === +id); if (!b) return home();
    const mine = PAGE = {id: b.id, i};
    $1("#list").innerHTML = `<p class="empty" role="status">Opening ${esc(b.title)}…</p>`; window.scrollTo(0, 0);
    let p = null; try { const r = await fetch(`data/n/${b.id}/${i}.json`); if (r.ok) p = await r.json(); } catch (e) {}
    if (PAGE !== mine || $1("#view").value !== "read") return;
    if (!p) { $1("#list").innerHTML = `<div class="rd"><div class="empty">Couldn't open this installment. Check your connection and try again.</div><button class="btn" data-rd="home">Back</button></div>`; return; }
    const fs = Math.max(15, Math.min(25, +localStorage.fpArt || 19)), c = NV()[b.id] || {i: 1};
    $1("#list").innerHTML = `<article class="rd rd-page" style="--rd-fs:${fs}px"><div class="rd-top"><button class="btn" data-rd="home" aria-label="Back to the Reading Room">&#8592;</button><button class="btn" data-rd-fs="-1" aria-label="Smaller text">A&#8722;</button><button class="btn" data-rd-fs="1" aria-label="Larger text">A+</button><span class="dim" style="margin-bottom:0">${i} of ${b.n}</span></div>
      <span class="kicker">${esc(b.title)}</span><h2 tabindex="-1">${esc(p.t)}</h2><div class="txt">${p.p.map(x => x.startsWith("\u2042 ") ? `<p class="sep">${ital(x.slice(2))}</p>` : `<p>${ital(x)}</p>`).join("")}</div>
      <div class="rd-end"><p>${i >= b.n ? `The end. That was all of ${esc(b.title)}.` : "That's this installment."}</p><div class="rd-row"><button class="go" data-rd-done="${i}">${i >= b.n ? "Close the book" : i < c.i ? "Back to the Reading Room" : "Done for today"}</button>${i < b.n ? `<button class="btn" data-rd-next="${i + 1}">Keep going</button>` : ""}</div>${i > 1 ? `<p class="dim" style="margin-top:14px"><button class="btn" data-rd-open="${b.id}" data-i="${i - 1}">Reread the last one</button></p>` : ""}</div>
      <p class="dim">Public domain. Text from ${ext("https://www.gutenberg.org/ebooks/" + b.id, "Project Gutenberg")}.</p></article>`;
    $1("#list h2").focus({preventScroll: true});
  }
  function finish(i) { const c = NV()[PAGE.id] || {i: 1}; if (i >= c.i) put(PAGE.id, {i: i + 1, d: day(), n: (R.books.find(b => b.id === PAGE.id) || {}).n, h: (R.books.find(b => b.id === PAGE.id) || {}).title, off: 0}); }

  function open() {
    if (PAGE && $1("#list .rd-page")) return;   // a refresh while you're reading leaves the page alone
    if (PAGE) return page(PAGE.id, PAGE.i);
    if (!R) $1("#list").innerHTML = `<p class="empty" role="status">Opening the Reading Room…</p>`;
    get().then(() => { if (window.RD_GO && R) { window.RD_GO = 0; const c = current(); if (c && c.i <= c.b.n) return page(c.b.id, c.i); } home(); });
  }
  document.addEventListener("click", e => { if (e.target.closest?.('[data-view="read"]')) PAGE = null; }, true);
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : e.target.parentElement, q = s => t.closest(s);
    let x;
    if (x = q("[data-rd]")) { if (x.dataset.rd === "shelf") { SHELF = !SHELF; return home(); } home(); return window.scrollTo(0, 0); }
    if (x = q("[data-rd-pick]")) { const id = +x.dataset.rdPick, v = NV()[id]; SHELF = false; put(id, v && v.i <= (R.books.find(b => b.id === id) || {}).n ? {off: 0} : {i: 1, d: "", off: 0}); const c = current(); return page(id, c.i); }
    if (x = q("[data-rd-open]")) return page(+x.dataset.rdOpen, +x.dataset.i);
    if (x = q("[data-rd-done]")) { finish(+x.dataset.rdDone); home(); return window.scrollTo(0, 0); }
    if (x = q("[data-rd-next]")) { finish(+x.dataset.rdNext - 1); return page(PAGE.id, +x.dataset.rdNext); }
    if (x = q("[data-rd-fs]")) { localStorage.fpArt = Math.max(15, Math.min(25, (+localStorage.fpArt || 19) + 2 * x.dataset.rdFs)); $1(".rd-page").style.setProperty("--rd-fs", localStorage.fpArt + "px"); }
  });
  window.read = {open, _t: {QUESTIONS, ital}};
})();
