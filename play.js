// The Game Room: six things to play, loaded only when the tab is opened.
//   Real or Onion      real odd-news headlines against The Onion's own, from the site's 30-day archive
//   The news quiz      eight blanks from the week's real headlines; a new quiz every Friday
//   Put it in order    five things that happened on today's date (Wikipedia's "On this day")
//   Where on Earth     three places a day: Wikipedia's photo, your pin on the map (world.json)
//   Call your shot     your own predictions, checked on the day (fpState.calls, so the Sync link carries them)
//   The random door    a hand-picked list of strange, good corners of the web
// Every headline, event and photo is real and links to where it came from. Nobody else's scores are shown,
// there are no streaks and nothing nags. Results stay in this browser (localStorage.fpRoom, 14 days).
// Shares the page's globals (DATA, esc, toast, renderList, isMobile).
(function () {
  const DAY = 864e5, pad = n => String(n).padStart(2, "0");
  const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const TODAY = () => iso(new Date());
  const read = (k, d) => { try { return JSON.parse(localStorage[k] || "") || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch (e) { toast("This browser's storage is full"); } };
  const ext = (u, t) => /^https:\/\//.test(u || "") ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t;

  // The same shuffle all day (or all week): seeded by the date, so leaving and coming back never re-deals.
  function rng(seed) {
    let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- the archive: [{ts, title, url, source, board}], newest first
  const DAYS = {};
  async function headlines(days) {
    const idx = (DATA.arch || []).slice(0, days);
    if (!idx.length) return (DATA.stories || []).map(s => ({ts: s.ts, title: s.title, url: s.url, source: s.source, board: s.boards[0]}));
    const all = await Promise.all(idx.map(([d]) => DAYS[d] = DAYS[d] || fetch(`data/a/${d}.json?t=${Math.floor(DATA.fetched_at || 0)}`).then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(j => j.r.map(([ts, title, url, s, b]) => ({ts, title, url, source: j.s[s], board: j.b[b]}))).catch(() => { DAYS[d] = null; return []; })));
    return all.flat();
  }

  // ---- results
  function done(game, id, text, more) {
    const R = read("fpRoom", {}); R[game] = Object.assign({id, text, t: Date.now()}, more);
    write("fpRoom", R);
  }
  const result = (game, id) => { const r = read("fpRoom", {})[game]; return r && r.id === id ? r : null; };

  // ================= Real or Onion =================
  const isOnion = h => /^the onion$/i.test(h.source || ""), isOdd = h => /^upi\b/i.test(h.source || "") || /^odd news$/i.test(h.source || "");
  function onionDeal(rows, seed) {
    const good = h => { const n = h.title.split(/\s+/).length; return n >= 5 && n <= 26 && !/onion|horoscope|^(watch|video|photos?)\b/i.test(h.title); };
    const uniq = l => [...new Map(l.map(h => [h.title.toLowerCase(), h])).values()].sort((a, b) => a.title < b.title ? -1 : 1);
    const r = rng("onion" + seed), fake = shuffle(uniq(rows.filter(h => isOnion(h) && good(h))), r), real = shuffle(uniq(rows.filter(h => isOdd(h) && good(h))), r);
    if (fake.length < 4 || real.length < 4) return null;
    // Between four and six are The Onion's, so counting doesn't give the last ones away.
    let k = 4 + Math.floor(r() * 3); k = Math.max(10 - real.length, Math.min(k, fake.length));
    return shuffle([...fake.slice(0, k).map(h => ({...h, fake: true})), ...real.slice(0, 10 - k)], r);
  }

  // ================= The news quiz =================
  const NOTNAME = /^(The|A|An|In|On|At|And|But|For|With|How|Why|What|Who|When|Where|After|Before|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|New|Live|Watch|Opinion|Exclusive|Analysis|Breaking|Mr|Mrs|Ms|Dr|President|Former|Prime|Minister|Senator|Judge|King|Queen|Pope|CEO|US|UK|U\.S)$/;
  const THING = /\b(House|Senate|Congress|Court|Bank|Street|University|College|States?|Party|City|County|Council|Kingdom|Korea|Africa|Asia|America|Europe|Zealand|Arabia|Union|Nations|Department|Office|Reserve|Fed|Agency|Corps|Force|Army|Navy|Airlines?|Airport|Group|Motors|Entertainment|Media|News|Times|Post|League|Cup|Bowl|Games|Act|Bill|Day|East|West|North|South|Coast|Island|Islands|River|Sea|Ocean|Strip|Beach|Park|Hills?|Lake|Mount|Valley|Bay|Discovery|Pictures|Studios|AI|Inc|Museum|Center|Centre|Square|Hall|Church|Hospital|School|York|Angeles|Francisco|Vegas|Orleans|Jersey|Mexico|Hampshire|Carolina|Dakota|Virginia|Kong|Lanka|Rica|Rico|Salvador|Leone)\b/;
  // Names in a sentence-case headline: runs of capitalized words that aren't its first word. Title Case headlines
  // capitalize everything, so they're skipped.
  function namesIn(title) {
    const w = title.replace(/[\u2018\u2019]/g, "'").split(/\s+/), caps = w.filter(x => /^[^a-z]*[A-Z]/.test(x)).length;
    if (w.length < 6 || caps / w.length > 0.55) return [];
    const out = []; let run = [], start = true;
    const flush = () => { if (run.length) out.push(run.join(" ")); run = []; };
    for (const x of w) {
      const core = x.replace(/^["'(\u201c]+/, "").replace(/[)"'\u201d,.:;!?]+$/, "").replace(/'s$/, "");
      if (!start && /^\p{Lu}[\p{L}'-]+$/u.test(core) && !NOTNAME.test(core)) { run.push(core); if (core !== x.replace(/^["'(\u201c]+/, "")) flush(); }
      else flush();
      start = /[:;!?.\u2014]["'\u201d]?$/.test(x) && !/^\p{Lu}\.$/u.test(x);
    }
    flush();
    return out.filter(n => n.length > 3);
  }
  const kindOf = n => THING.test(n) ? "thing" : n.split(" ").length === 1 ? "one" : "person";
  const NUM = /(?<![\w.,])(\$?)(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(%| percent| million| billion| trillion)/;
  function fakeNumbers(m, r) {
    const raw = m[2].replace(/,/g, ""), v = +raw, dec = (raw.split(".")[1] || "").length;
    const fmt = x => m[1] + (/,/.test(m[2]) ? Math.round(x).toLocaleString("en-US") : x.toFixed(dec)) + m[3];
    const out = new Set(); for (const k of shuffle([0.4, 0.6, 1.5, 1.9, 2.6, 3.3], r)) { const t = fmt(v * k); if (t !== fmt(v) && +t.replace(/[^\d.]/g, "") > 0 && !(/%|percent/.test(m[3]) && v <= 100 && v * k > 100)) out.add(t); if (out.size === 3) break; }
    return out.size === 3 ? [...out] : null;
  }
  function quizDeal(rows, seed) {
    const r = rng("quiz" + seed), news = [...new Map(rows.filter(h => h.board === (DATA.newsroom || "News")).map(h => [h.title.toLowerCase(), h])).values()].sort((a, b) => a.title < b.title ? -1 : 1);
    const by = {};
    for (const h of news) for (const n of new Set(namesIn(h.title))) (by[n] = by[n] || []).push(h);
    const names = Object.keys(by), reach = n => new Set(news.filter(h => h.title.includes(n)).map(h => h.source)).size;
    const cand = names.map(n => ({n, k: kindOf(n), reach: reach(n)})).filter(c => c.reach >= 2);
    const qs = [], used = [], shares = (a, b) => a.split(" ").some(x => x.length > 2 && b.includes(x));
    const pool = shuffle(cand, r).sort((a, b) => Math.min(b.reach, 6) - Math.min(a.reach, 6));
    for (const c of pool) {
      if (qs.length >= 6) break;
      if (used.some(u => shares(u, c.n))) continue;
      const h = by[c.n].slice().sort((a, b) => Math.abs(a.title.length - 75) - Math.abs(b.title.length - 75))[0];
      if (used.some(u => h.title.includes(u))) continue;
      const wrong = [];
      for (const w of shuffle(cand.filter(x => x.k === c.k), r)) if (wrong.length < 3 && !h.title.includes(w.n) && !shares(w.n, c.n) && !shares(c.n, w.n) && !wrong.some(x => shares(x, w.n))) wrong.push(w.n);
      if (wrong.length < 3) continue;
      used.push(c.n); qs.push({h, a: c.n, text: h.title.split(c.n).join("_____"), o: shuffle([c.n, ...wrong], r)});
    }
    let nums = 0;
    for (const h of shuffle(news, r)) {
      if (nums >= 2) break;
      const m = h.title.match(NUM); if (!m || qs.some(q => q.h === h)) continue;
      const w = fakeNumbers(m, r); if (!w) continue;
      nums++; qs.push({h, a: m[0], text: h.title.replace(m[0], () => "_____"), o: shuffle([m[0], ...w], r)});
    }
    return qs.length >= 5 ? shuffle(qs, r).slice(0, 8) : null;
  }
  // A quiz covers the seven days up to its Friday and stays up until the next one.
  function quizWeek(now) {
    const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 2) % 7);
    return iso(d);
  }

  // ================= Put it in order =================
  const yearText = y => y < 0 ? -y + " BC" : String(y);
  function orderDeal(events, seed) {
    const r = rng("order" + seed), ok = events.filter(e => Number.isFinite(e.year) && e.text && e.text.length > 35 && e.text.length < 230 && !/\b1\d{3}\b|\b20\d\d\b/.test(e.text));
    const out = [];
    for (const e of shuffle(ok, r)) if (out.length < 5 && out.every(x => Math.abs(x.y - e.year) >= 12)) out.push({y: e.year, x: e.text.replace(/\s*\((?:[^()]*\b)?pictured\)/gi, "").trim(), u: e.pages?.[0]?.content_urls?.desktop?.page});
    return out.length === 5 ? out : null;
  }

  // ================= Where on Earth =================
  // [Wikipedia article, what to call it, latitude, longitude]
  const PLACES = [["Machu Picchu","Machu Picchu, Peru",-13.16,-72.55],["Petra","Petra, Jordan",30.33,35.44],["Uluru","Uluru, Australia",-25.34,131.04],["Mont-Saint-Michel","Mont-Saint-Michel, France",48.64,-1.51],
    ["Neuschwanstein Castle","Neuschwanstein Castle, Germany",47.56,10.75],["Angkor Wat","Angkor Wat, Cambodia",13.41,103.87],["Mount Fuji","Mount Fuji, Japan",35.36,138.73],["Table Mountain","Table Mountain, South Africa",-33.96,18.40],
    ["Lake Bled","Lake Bled, Slovenia",46.36,14.09],["Hallstatt","Hallstatt, Austria",47.56,13.65],["Santorini","Santorini, Greece",36.40,25.46],["Cappadocia","Cappadocia, Turkey",38.66,34.84],["Meteora","Meteora, Greece",39.72,21.63],
    ["Giant's Causeway","Giant's Causeway, Northern Ireland",55.24,-6.51],["Stonehenge","Stonehenge, England",51.18,-1.83],["Geirangerfjord","Geirangerfjord, Norway",62.10,7.09],["Skógafoss","Skógafoss, Iceland",63.53,-19.51],["Moraine Lake","Moraine Lake, Canada",51.32,-116.18],
    ["Monument Valley","Monument Valley, United States",36.98,-110.10],["Chichen Itza","Chichen Itza, Mexico",20.68,-88.57],["Tikal","Tikal, Guatemala",17.22,-89.62],["Easter Island","Easter Island, Chile",-27.12,-109.35],["Iguazu Falls","Iguazu Falls, Argentina and Brazil",-25.69,-54.44],
    ["Salar de Uyuni","Salar de Uyuni, Bolivia",-20.13,-67.49],["Fitz Roy","Mount Fitz Roy, Patagonia",-49.27,-73.04],["Victoria Falls","Victoria Falls, Zambia and Zimbabwe",-17.92,25.86],["Mount Kilimanjaro","Mount Kilimanjaro, Tanzania",-3.07,37.35],["Avenue of the Baobabs","Avenue of the Baobabs, Madagascar",-20.25,44.42],
    ["Great Mosque of Djenné","Great Mosque of Djenné, Mali",13.91,-4.56],["Aït Benhaddou","Aït Benhaddou, Morocco",31.05,-7.13],["Abu Simbel","Abu Simbel, Egypt",22.34,31.63],["Church of Saint George, Lalibela","Church of Saint George, Ethiopia",12.03,39.04],["Taj Mahal","Taj Mahal, India",27.17,78.04],
    ["Hampi","Hampi, India",15.34,76.46],["Sigiriya","Sigiriya, Sri Lanka",7.96,80.76],["Paro Taktsang","Tiger's Nest monastery, Bhutan",27.49,89.36],["Potala Palace","Potala Palace, Tibet",29.66,91.12],["Bagan","Bagan, Myanmar",21.17,94.86],["Hạ Long Bay","Ha Long Bay, Vietnam",20.90,107.20],
    ["Zhangjiajie National Forest Park","Zhangjiajie, China",29.32,110.43],["Borobudur","Borobudur, Indonesia",-7.61,110.20],["Banaue Rice Terraces","Banaue Rice Terraces, Philippines",16.93,121.06],["Itsukushima Shrine","Itsukushima Shrine, Japan",34.30,132.32],["Himeji Castle","Himeji Castle, Japan",34.84,134.69],
    ["Milford Sound","Milford Sound, New Zealand",-44.64,167.90],["Twelve Apostles (Victoria)","Twelve Apostles, Australia",-38.67,143.10],["Sydney Opera House","Sydney Opera House, Australia",-33.86,151.21],["Registan","Registan, Uzbekistan",39.65,66.98],["Saint Basil's Cathedral","Saint Basil's Cathedral, Russia",55.75,37.62],
    ["Bran Castle","Bran Castle, Romania",45.51,25.37],["Dubrovnik","Dubrovnik, Croatia",42.64,18.11],["Kotor","Kotor, Montenegro",42.42,18.77],["Predjama Castle","Predjama Castle, Slovenia",45.82,14.13],["Matera","Matera, Italy",40.67,16.60],["Manarola","Manarola, Italy",44.11,9.73],["Matterhorn","The Matterhorn, Switzerland and Italy",45.98,7.66],
    ["Alhambra","The Alhambra, Spain",37.18,-3.59],["Pena Palace","Pena Palace, Portugal",38.79,-9.39],["Eilean Donan","Eilean Donan, Scotland",57.27,-5.52],["Skellig Michael","Skellig Michael, Ireland",51.77,-10.54],["Kinderdijk","Kinderdijk windmills, Netherlands",51.88,4.64],["Kirkjufell","Kirkjufell, Iceland",64.93,-23.31],
    ["Grand Prismatic Spring","Grand Prismatic Spring, United States",44.53,-110.84],["Mesa Verde National Park","Mesa Verde, United States",37.18,-108.49],["Fallingwater","Fallingwater, Pennsylvania",39.91,-79.47],["Peggy's Cove, Nova Scotia","Peggy's Cove, Canada",44.49,-63.92],["Sossusvlei","Sossusvlei, Namibia",-24.73,15.29],
    ["Socotra","Socotra, Yemen",12.51,53.92],["Göbekli Tepe","Göbekli Tepe, Turkey",37.22,38.92],["Sheikh Zayed Grand Mosque","Sheikh Zayed Grand Mosque, United Arab Emirates",24.41,54.47],["Guanajuato (city)","Guanajuato, Mexico",21.02,-101.26],["Valparaíso","Valparaíso, Chile",-33.05,-71.62]];
  function miles(a, b, c, d) {
    const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
  }
  // Three a day, walking a fixed shuffle, so nothing repeats for about three and a half weeks.
  function placesFor(day) {
    const n = Math.round(Date.parse(day + "T12:00:00Z") / DAY), l = shuffle(PLACES, rng("places")), k = Math.floor(l.length / 3);
    return l.slice((n % k) * 3, (n % k) * 3 + 3);
  }

  // ================= The random door =================
  const DOORS = [["https://neal.fun/deep-sea/","Scroll down to the bottom of the ocean and see who lives at each depth."],["https://neal.fun/","A one-man arcade of small, clever web toys."],["https://radio.garden/","Spin a globe and tune in to a radio station anywhere on it."],["https://www.window-swap.com/","Look out of a stranger's window, somewhere in the world."],
    ["https://earth.nullschool.net/","The planet's winds and ocean currents, moving right now."],["https://www.spacejam.com/1996/","The original 1996 Space Jam website, untouched."],["https://info.cern.ch/","The first website ever made."],["https://ciechanow.ski/mechanical-watch/","How a mechanical watch works, with parts you can turn."],
    ["https://pudding.cool/","Essays you can play with, about music, language and people."],["https://publicdomainreview.org/","Strange and beautiful things from the public domain."],["https://www.futilitycloset.com/","Thousands of small curiosities from history."],["https://patatap.com/","Press any key. It's an instrument and a light show."],
    ["https://quickdraw.withgoogle.com/","Doodle something and a computer tries to guess it."],["https://ncase.me/trust/","A small game about why people trust each other, or don't."],["https://ncase.me/polygons/","Shapes that explain how neighborhoods divide."],["https://www.thetruesize.com/","Drag countries around to see how big they really are."],
    ["https://stars.chromeexperiments.com/","Fly through 100,000 nearby stars."],["https://eyes.nasa.gov/","NASA's spacecraft and planets, in 3D, in real time."],["https://stellarium-web.org/","Tonight's sky, in your browser."],["https://apod.nasa.gov/apod/astropix.html","NASA's astronomy picture of the day, still wonderfully plain."],
    ["https://www.davidrumsey.com/","An enormous collection of old maps."],["https://explore.org/livecams","Live cameras on bears, eagles, reefs and puppies."],["https://mynoise.net/","A workshop of soundscapes you can tune yourself."],["https://poolside.fm/","A summer that never ended, with its own radio station."],
    ["https://musicforprogramming.net/","Long, wordless mixes for getting things done."],["https://everynoise.com/","A map of thousands of music genres. Click one to hear it."],["https://sandspiel.club/","A box of falling sand, water, fire and seeds."],["https://thisissand.com/","Pour colored sand into landscapes."],
    ["https://www.zoomquilt.org/","A painting you fall into forever."],["https://pointerpointer.com/","Put your cursor anywhere. Someone is pointing at it."],["https://www.koalastothemax.com/","Pop the circles until you find the picture."],["https://hackertyper.net/","Mash the keyboard and look like a movie hacker."],
    ["https://wiby.me/","A search engine for the old, handmade web."],["http://textfiles.com/","Text files from the bulletin boards of the 1980s."],["https://solar.lowtechmagazine.com/","A magazine that runs on a solar panel and goes offline when it's cloudy."],["https://archive.org/details/softwarelibrary_msdos_games","Thousands of old PC games that play in your browser."],
    ["https://archive.org/details/prelinger","Forgotten ads, school films and home movies."],["https://www.atlasobscura.com/random","A random strange place in the real world."],["https://littlealchemy2.com/","Combine earth, air, fire and water into everything else."],["https://www.foldnfly.com/","A database of paper airplanes, with folding instructions."],
    ["https://99percentinvisible.org/","The design hiding in ordinary things."],["https://humanbenchmark.com/","Test your reflexes, memory and hearing."],["https://bongo.cat/","A cat with bongos. You play the bongos."],["https://www.incredibox.com/","Dress up a row of beatboxers to build a song."],["https://www.lightningmaps.org/","Lightning strikes around the world, as they happen."],
    ["https://www.marinetraffic.com/","Every big ship on the ocean, right now."],["https://mapcrunch.com/","Get dropped at a random spot on Earth's roads."],["https://www.oldmapsonline.org/","Find an old map of anywhere, Pittsburgh included."],["https://what-if.xkcd.com/","Absurd questions, answered with real physics."],["https://htwins.net/scale2/","From the smallest thing there is to the largest."]];

  // ================= drawing =================
  document.head.insertAdjacentHTML("beforeend", `<style>
  .gr-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px; }
  .gr-card { display:flex; flex-direction:column; align-items:flex-start; gap:6px; text-align:left; min-height:148px; padding:18px; background:var(--panel); border:1px solid var(--line); border-radius:var(--r); color:var(--text); font:14px/1.5 var(--sans); cursor:pointer; }
  .gr-card:hover { border-color:var(--accent); }
  .gr-card .ic { width:34px; height:34px; color:var(--accent); }
  .gr-card b { font:600 19px/1.25 var(--serif); }
  .gr-card span { color:var(--dim); }
  .gr-card .st { margin-top:auto; font-size:13px; font-weight:600; color:var(--accent); }
  .gr-top { display:flex; align-items:center; gap:10px; margin:2px 0 18px; }
  .gr-top h1 { margin:0; font:700 27px/1.2 var(--serif); }
  .gr-top .n { margin-left:auto; color:var(--dim); font-size:14px; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .gr { max-width:720px; margin:0 auto; }
  .gr p.how { color:var(--dim); margin:0 0 18px; }
  .gr .q { font:600 27px/1.3 var(--serif); margin:14px 0 22px; text-wrap:balance; overflow-wrap:anywhere; }
  .gr .opts { display:grid; gap:10px; }
  .gr .opts.two { grid-template-columns:1fr 1fr; }
  .gr .opt { min-height:52px; padding:10px 18px; border:1px solid var(--line); border-radius:var(--r); background:var(--panel); color:var(--text); font:600 16px/1.35 var(--sans); text-align:left; cursor:pointer; }
  .gr .opts.two .opt { text-align:center; }
  .gr .opt:not(:disabled):hover { border-color:var(--accent); }
  .gr .opt:disabled { cursor:default; opacity:1; }
  .gr .opt.yes { border:2px solid var(--gr-yes); } .gr .opt.no { border:2px solid var(--gr-no); }
  .gr .opt.yes::after { content:"\\2713"; float:right; color:var(--gr-yes); } .gr .opt.no::after { content:"\\2717"; float:right; color:var(--gr-no); }
  .gr .say { margin:16px 0; padding:14px 16px; border-radius:var(--r); background:var(--sunk); }
  .gr .say b.yes { color:var(--gr-yes); } .gr .say b.no { color:var(--gr-no); }
  .gr .say a, .gr .rev a { color:var(--link); }
  html { --gr-yes:#166534; --gr-no:#b42318; }
  @media (prefers-color-scheme: dark) { html { --gr-yes:#4ade80; --gr-no:#fca5a5; } }
  .gr .go { min-height:44px; padding:0 22px; border:0; border-radius:999px; background:var(--accent); color:var(--bg); font:600 16px var(--sans); cursor:pointer; }
  .gr .go:disabled { opacity:.45; cursor:default; }
  .gr .btn { min-height:44px; }
  .gr .row { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:18px 0; }
  .gr .big { font:700 34px/1.2 var(--serif); margin:10px 0 4px; }
  .gr .rev { list-style:none; margin:18px 0; padding:0; }
  .gr .rev li { display:grid; grid-template-columns:22px minmax(0, 1fr); gap:10px; padding:12px 0; border-top:1px solid var(--line); overflow-wrap:anywhere; }
  .gr .rev .m { font-weight:700; } .gr .rev small { display:block; color:var(--dim); font-size:13px; }
  .gr-ord .opt { display:grid; grid-template-columns:30px minmax(0, 1fr); gap:12px; align-items:center; width:100%; font-weight:400; }
  .gr-ord .num { width:30px; height:30px; border-radius:50%; border:1px solid var(--line); display:grid; place-items:center; font-weight:700; }
  .gr-ord .opt[aria-pressed=true] .num { background:var(--accent); border-color:var(--accent); color:var(--bg); }
  .gr-pic { display:block; width:100%; max-height:46vh; object-fit:contain; background:var(--sunk); border-radius:var(--r); min-height:180px; }
  .gr-map { position:relative; margin:14px 0; border:1px solid var(--line); border-radius:var(--r); background:var(--sunk); overflow:hidden; }
  .gr-map .scr { overflow:auto; height:min(46vh, 380px); overscroll-behavior:contain; -webkit-overflow-scrolling:touch; }
  .gr-map svg { display:block; cursor:crosshair; }
  .gr-map svg:focus-visible, .gr button:focus-visible, .gr input:focus-visible, .gr-card:focus-visible { outline:2px solid var(--link); outline-offset:2px; }
  .gr-map .land { fill:color-mix(in srgb, var(--dim) 34%, var(--panel)); } .gr-map .ln { fill:none; stroke:var(--panel); stroke-width:1; vector-effect:non-scaling-stroke; }
  .gr-map .z { position:absolute; right:10px; bottom:10px; display:flex; gap:6px; }
  .gr-map .z button { width:44px; height:44px; border:1px solid var(--line); border-radius:50%; background:var(--panel); color:var(--text); font-size:20px; cursor:pointer; }
  .gr-f { display:grid; gap:8px; margin:0 0 26px; padding:18px; background:var(--panel); border:1px solid var(--line); border-radius:var(--r); }
  .gr-f label { font-weight:600; font-size:14px; }
  .gr-f input[type=text], .gr-f input[type=date] { width:100%; box-sizing:border-box; min-height:44px; padding:8px 12px; border:1px solid var(--line); border-radius:8px; background:var(--bg); color:var(--text); font:16px var(--sans); }
  .gr-f input[type=range] { width:100%; min-height:40px; accent-color:var(--accent); }
  .gr h2 { font:600 19px/1.3 var(--serif); margin:26px 0 6px; }
  @media (max-width:900px) { .gr-grid { grid-template-columns:1fr; gap:10px; } .gr-card { min-height:0; display:grid; grid-template-columns:34px minmax(0, 1fr); column-gap:14px; padding:14px 16px; } .gr-card .ic { grid-row:1 / span 3; } .gr-card .st { margin:0; } .gr .q { font-size:19px; margin:10px 0 18px; } .gr-top h1 { font-size:19px; } }
  </style>`);
  const svg = p => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const GAMES = [
    ["onion", "Real or Onion?", "Ten headlines. Some really happened, some are from The Onion.", svg(`<path d="M12 3c0 4-8 5-8 11a8 7 0 0 0 16 0c0-6-8-7-8-11Z"/><path d="M12 8c-3 3-3 9 0 13M12 8c3 3 3 9 0 13"/>`)],
    ["quiz", "The news quiz", "Fill the blanks in the week's real headlines. A new one every Friday.", svg(`<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4v4H7zM14 9h3M14 13h3M7 16.5h10"/>`)],
    ["order", "Put it in order", "Five things that happened on this date. Which came first?", svg(`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>`)],
    ["earth", "Where on Earth?", "Three photos, one map. Drop a pin and see how close you got.", svg(`<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/>`)],
    ["calls", "Call your shot", "Write down what you think will happen. It asks you on the day.", svg(`<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>`)],
    ["door", "The random door", "One button. A strange, good corner of the web behind it.", svg(`<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><path d="M14.5 12h.01"/>`)]];
  let GAME = null, G = {}, TOKEN = 0;
  const put = h => { const l = document.querySelector("#list"); if (l && document.querySelector("#view").value === "room") l.innerHTML = `<div class="gr">${h}</div>`; };
  const head = (title, n) => `<div class="gr-top"><button class="btn" data-gr="home" aria-label="Back to the Game Room">&#8592;</button><h1 tabindex="-1">${title}</h1>${n ? `<span class="n">${n}</span>` : ""}</div>`;
  const wait = title => put(head(title) + `<p class="empty" role="status">Dealing…</p>`);
  const sorry = (title, why) => put(head(title) + `<div class="empty">${why}</div>`);
  const focus = s => { const e = document.querySelector("#list " + s); if (e) e.focus({preventScroll: true}); };

  function status(id) {
    if (id === "onion" || id === "order" || id === "earth") return result(id, TODAY())?.text || "";
    if (id === "quiz") return result("quiz", quizWeek(Date.now()))?.text || "";
    if (id === "calls") { const c = callList(), due = c.filter(isDue).length, open = c.filter(x => !x.ans).length; return due ? `${due} ready to check` : open ? `${open} waiting` : ""; }
    return "";
  }
  function home() {
    GAME = null;
    const l = document.querySelector("#list"); if (!l) return;
    l.innerHTML = `<header class="mast"><span class="kicker">Something to do</span><h1>Game Room</h1><p class="tag">New deals every day. Nobody's keeping score but you.</p></header>
      <div class="gr gr-grid" style="max-width:none">${GAMES.map(([id, t, d, ic]) => { const s = status(id); return `<button class="gr-card" data-gr="${id}">${ic}<b>${t}</b><span>${d}</span>${s ? `<span class="st">${esc(s)}</span>` : ""}</button>`; }).join("")}</div>`;
  }

  // ---- shared: a run of multiple-choice questions ({q, o, a, note})
  function run(game, id, title, qs, how, two) { G = {game, id, title, qs, how, two, i: 0, got: [], pick: null}; ask(); }
  function ask() {
    const q = G.qs[G.i], p = G.pick;
    put(head(G.title, `${G.i + 1} of ${G.qs.length}`) + (G.i ? "" : `<p class="how">${G.how}</p>`) + `<p class="q">${esc(q.q)}</p>
      <div class="opts ${G.two ? "two" : ""}">${q.o.map((o, i) => `<button class="opt ${p === null ? "" : o === q.a ? "yes" : i === p ? "no" : ""}" data-gr-o="${i}" ${p === null ? "" : "disabled"}>${esc(o)}</button>`).join("")}</div>
      <div role="status">${p === null ? "" : `<div class="say"><b class="${q.o[p] === q.a ? "yes" : "no"}">${q.o[p] === q.a ? "Right." : `No. It was ${esc(q.a)}.`}</b> ${q.note}</div>`}</div>
      ${p === null ? "" : `<button class="go" data-gr="next">${G.i + 1 < G.qs.length ? "Next" : "See how you did"}</button>`}`);
    focus(p === null ? "h1" : ".go");
  }
  function answer(i) { if (G.pick !== null) return; G.pick = i; const q = G.qs[G.i]; G.got.push(q.o[i] === q.a); ask(); }
  function finish() {
    const n = G.got.filter(Boolean).length, text = `${n} of ${G.qs.length} right`;
    done(G.game, G.id, text, {got: G.got});
    recap(G.title, text, G.qs.map((q, i) => ({ok: G.got[i], h: q.full || q.q, small: q.note})), G.game === "quiz" ? "The next quiz comes out Friday." : "New headlines tomorrow.");
  }
  function recap(title, text, rows, foot) {
    put(head(title) + `<p class="big">${esc(text)}</p><p class="how">${foot}</p><ul class="rev">${rows.map(r => `<li><span class="m" style="color:var(--gr-${r.ok ? "yes" : "no"})">${r.ok ? "&#10003;" : "&#10007;"}<span class="sr" style="position:absolute;clip-path:inset(50%)">${r.ok ? "Right" : "Wrong"}</span></span><div>${esc(r.h)}<small>${r.small}</small></div></li>`).join("")}</ul><button class="btn" data-gr="home">Back to the Game Room</button>`);
    focus("h1"); window.scrollTo(0, 0);
  }

  const START = {
    async onion(tok) {
      const deal = onionDeal(await headlines(30), TODAY()); if (tok !== TOKEN) return;
      if (!deal) return sorry("Real or Onion?", "Not enough headlines yet. This game deals from the last 30 days of real odd news and The Onion, and the pile is still filling up. Try again tomorrow.");
      const qs = deal.map(h => ({q: h.title, o: ["It happened", "The Onion"], a: h.fake ? "The Onion" : "It happened", note: h.fake ? `${ext(h.url, "Read it on The Onion")}` : `Reported by ${ext(h.url, esc(h.source))}.`}));
      const r = result("onion", TODAY());
      if (r) return recap("Real or Onion?", r.text, qs.map((q, i) => ({ok: r.got[i], h: q.q, small: q.note})), "New headlines tomorrow.");
      run("onion", TODAY(), "Real or Onion?", qs, "Did it really happen, or did The Onion make it up?", true);
    },
    async quiz(tok) {
      const wk = quizWeek(Date.now()), end = Date.parse(wk + "T00:00:00") / 1000, days = Math.ceil((Date.now() / 1000 - end) / 86400) + 8;
      const rows = (await headlines(days)).filter(h => h.ts < end && h.ts > end - 7 * 86400); if (tok !== TOKEN) return;
      const deal = quizDeal(rows, wk);
      if (!deal) return sorry("The news quiz", "There aren't enough headlines saved from that week to make a fair quiz. The next one comes out Friday.");
      const qs = deal.map(q => ({q: q.text, o: q.o, a: q.a, full: q.h.title, note: `${ext(q.h.url, "Read the story")} from ${esc(q.h.source)}.`}));
      const r = result("quiz", wk);
      if (r && r.got.length === qs.length) return recap("The news quiz", r.text, qs.map((q, i) => ({ok: r.got[i], h: q.full, small: q.note})), "The next quiz comes out Friday.");
      run("quiz", wk, "The news quiz", qs, `From the week ending ${new Date(wk + "T12:00:00").toLocaleDateString(undefined, {month: "long", day: "numeric"})}. Every one is a real headline with a piece missing.`);
    },
    async order(tok) {
      const d = new Date(), url = `https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
      let ev = null; try { const r = await fetch(url); ev = r.ok ? (await r.json()).events : null; } catch (e) {}
      if (tok !== TOKEN) return;
      const deal = ev && orderDeal(ev, TODAY());
      if (!deal) return sorry("Put it in order", "Couldn't get today's events from Wikipedia. Check your connection and try again.");
      G = {game: "order", deal, day: d.toLocaleDateString(undefined, {month: "long", day: "numeric"}), sel: []};
      const r = result("order", TODAY()); if (r) { G.sel = r.sel; return orderEnd(); }
      orderDraw();
    },
    async earth(tok) {
      const day = TODAY(), pl = placesFor(day), r = result("earth", day);
      const api = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1", prop: "pageimages|extracts", piprop: "thumbnail", pithumbsize: "960", exintro: "1", explaintext: "1", exsentences: "2", exlimit: "3", titles: pl.map(p => p[0]).join("|")});
      let info = null, map = null;
      try { [info, map] = await Promise.all([fetch(api).then(x => x.json()), fetch("world.json").then(x => x.json())]); } catch (e) {}
      if (tok !== TOKEN) return;
      const q = info?.query; if (!q || !map) return sorry("Where on Earth?", "Couldn't load today's photos from Wikipedia. Check your connection and try again.");
      const to = {}; [...(q.normalized || []), ...(q.redirects || [])].forEach(x => to[x.from] = x.to);
      const page = t => { for (let i = 0; i < 4 && to[t]; i++) t = to[t]; return (q.pages || []).find(p => p.title === t) || {}; };
      const items = pl.map(([t, n, la, lo]) => { const p = page(t); return {t, n, la, lo, img: p.thumbnail?.source, x: p.extract || ""}; });
      G = {game: "earth", map, items: items.filter(x => x.img), i: 0, d: [], pin: null, shown: false, z: 1};
      if (!G.items.length) return sorry("Where on Earth?", "Wikipedia had no free photos for today's places. New ones tomorrow.");
      if (r) return recap("Where on Earth?", r.text, r.rows, "Three new places tomorrow.");
      earthDraw();
    },
    calls() { callsDraw(); },
    door() { doorDraw(); }
  };

  // ---- order
  function orderDraw() {
    put(head("Put it in order", `${G.sel.length} of 5`) + `<p class="how">All five happened on ${esc(G.day)}, in different years. Tap them from the earliest to the latest. Tap again to take one back.</p>
      <div class="opts gr-ord">${G.deal.map((e, i) => { const k = G.sel.indexOf(i); return `<button class="opt" data-gr-e="${i}" aria-pressed="${k >= 0}"><span class="num">${k >= 0 ? k + 1 : ""}</span><span>${esc(e.x)}</span></button>`; }).join("")}</div>
      <div class="row"><button class="go" data-gr="check" ${G.sel.length < 5 ? "disabled" : ""}>Check</button>${G.sel.length ? `<button class="btn" data-gr="clear">Start over</button>` : ""}</div>`);
  }
  function orderEnd() {
    const right = G.deal.map((e, i) => i).sort((a, b) => G.deal[a].y - G.deal[b].y), n = right.filter((e, i) => G.sel[i] === e).length, text = n === 5 ? "All five in order" : `${n} of 5 in the right spot`;
    done("order", TODAY(), text, {sel: G.sel});
    recap("Put it in order", text, right.map((e, i) => ({ok: G.sel[i] === e, h: `${yearText(G.deal[e].y)}: ${G.deal[e].x}`, small: G.sel[i] === e ? ext(G.deal[e].u, "Wikipedia") : `You had it ${["first", "second", "third", "fourth", "last"][G.sel.indexOf(e)]}. ${ext(G.deal[e].u, "Wikipedia")}`})), "Five new ones tomorrow. Events from Wikipedia.");
  }

  // ---- earth: the map shows 84° N to 58° S; x = lon + 180, y = 90 - lat
  const TOP = 6, H = 142;
  function earthDraw() {
    const it = G.items[G.i], last = G.d[G.d.length - 1];
    put(head("Where on Earth?", `${G.i + 1} of ${G.items.length}`) + `<img class="gr-pic" src="${esc(it.img)}" alt="${G.shown ? esc(it.n) : "Photo of the place to find"}">
      ${G.shown ? `<div class="say" role="status"><b>${esc(it.n)}</b><br>You were ${last < 1 ? "right on it" : Math.round(last).toLocaleString() + (Math.round(last) === 1 ? " mile" : " miles") + " away"}. ${esc(it.x)} ${ext("https://en.wikipedia.org/wiki/" + encodeURIComponent(it.t.replace(/ /g, "_")), "Photo and text: Wikipedia")}</div>` : ""}
      <div class="gr-map"><div class="scr"></div><div class="z"><button data-gr="out" aria-label="Zoom out">&#8722;</button><button data-gr="in" aria-label="Zoom in">+</button></div></div>
      <div class="row">${G.shown ? `<button class="go" data-gr="enext">${G.i + 1 < G.items.length ? "Next place" : "See how you did"}</button>` : `<button class="go" data-gr="guess" ${G.pin ? "" : "disabled"}>Guess here</button><span class="how" style="margin:0;color:var(--dim)">${G.pin ? "" : "Tap the map to drop your pin."}</span>`}</div>`);
    const s = document.querySelector(".gr-map .scr"); if (!s) return;
    s.innerHTML = `<svg viewBox="0 ${TOP} 360 ${H}" tabindex="0" role="application" aria-label="World map. Tap, or use the arrow keys, to place your pin."><path class="land" d="${esc(G.map.land)}"/><path class="ln" d="${esc(G.map.lines)}"/><g class="pins"></g></svg>`;
    zoom(G.z, G.shown ? [it.la, it.lo] : G.pin || G.mid || [25, 0]); pins();
  }
  function pins() {
    const g = document.querySelector(".gr-map .pins"); if (!g) return;
    const w = document.querySelector(".gr-map svg").getBoundingClientRect().width || 360, r = 7 * 360 / w, it = G.items[G.i];
    const dot = ([la, lo], c) => `<circle cx="${lo + 180}" cy="${90 - la}" r="${r}" fill="${c}" stroke="var(--panel)" stroke-width="${r / 3.5}"/>`;
    g.innerHTML = (G.shown && G.pin ? `<line x1="${G.pin[1] + 180}" y1="${90 - G.pin[0]}" x2="${it.lo + 180}" y2="${90 - it.la}" stroke="var(--text)" stroke-width="${r / 4}" stroke-dasharray="${r / 2}"/>` : "") + (G.pin ? dot(G.pin, "var(--accent)") : "") + (G.shown ? dot([it.la, it.lo], "var(--gr-yes)") : "");
  }
  function middle() {
    const s = document.querySelector(".gr-map .scr"), v = s && s.firstElementChild; if (!v) return [25, 0];
    const k = v.getBoundingClientRect().width / 360; return [90 - TOP - (s.scrollTop + s.clientHeight / 2) / k, (s.scrollLeft + s.clientWidth / 2) / k - 180];
  }
  function zoom(z, at) {
    G.z = Math.max(1, Math.min(8, z));
    const s = document.querySelector(".gr-map .scr"), v = s && s.firstElementChild; if (!v) return;
    const base = Math.max(s.clientWidth, s.clientHeight * 360 / H), w = base * G.z, k = w / 360;
    v.style.width = w + "px"; v.style.height = H * k + "px";
    s.scrollLeft = (at[1] + 180) * k - s.clientWidth / 2; s.scrollTop = (90 - at[0] - TOP) * k - s.clientHeight / 2;
  }
  function drop(la, lo) {
    if (G.shown) return;
    G.pin = [Math.max(-57, Math.min(83, la)), Math.max(-180, Math.min(180, lo))]; pins();
    const b = document.querySelector('[data-gr="guess"]'); if (b) { b.disabled = false; b.nextElementSibling.textContent = ""; }
  }

  // ---- calls: fpState.calls {id: {q, p, due, made, ans, t}}; a deleted one stays as {off:1, t} for Sync
  function callsRaw() { return read("fpState", {}).calls || {}; }
  function callList() { return Object.entries(callsRaw()).filter(([, c]) => !c.off).map(([id, c]) => ({id, ...c})).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.made - b.made); }
  const isDue = c => !c.ans && c.due <= TODAY();
  function callPut(id, v) {
    const s = read("fpState", {}); s.calls = s.calls || {};
    s.calls[id] = v.off ? {off: 1, t: Date.now()} : Object.assign({}, s.calls[id], v, {t: Date.now()});
    s.updated = Date.now(); write("fpState", s);
  }
  const dayText = d => new Date(d + "T12:00:00").toLocaleDateString(undefined, {month: "short", day: "numeric", year: "numeric"});
  function record(calls) {
    const by = {}; calls.filter(c => c.ans === "yes" || c.ans === "no").forEach(c => { const b = by[c.p] = by[c.p] || [0, 0]; b[1]++; if (c.ans === "yes") b[0]++; });
    return Object.entries(by).sort((a, b) => b[0] - a[0]);
  }
  function callsDraw(open) {
    const all = callList(), due = all.filter(isDue), later = all.filter(c => !c.ans && !isDue(c)), past = all.filter(c => c.ans).sort((a, b) => b.t - a.t), rec = record(all);
    const d = n => iso(new Date(Date.now() + n * DAY));
    put(head("Call your shot") + `<p class="how">Say what you think will happen and how sure you are. When the day comes, it asks you whether you were right. Only you see these.</p>
      ${due.length ? `<h2>Time to check</h2><ul class="rev">${due.map(c => `<li style="grid-template-columns:1fr"><div><b>${esc(c.q)}</b><small>You were ${c.p}% sure, on ${dayText(iso(new Date(c.made)))}.</small><div class="row" style="margin:10px 0 0"><button class="btn" data-gr-a="yes" data-id="${esc(c.id)}">It happened</button><button class="btn" data-gr-a="no" data-id="${esc(c.id)}">It didn't</button><button class="btn" data-gr-a="later" data-id="${esc(c.id)}">Ask me in a week</button></div></div></li>`).join("")}</ul>` : ""}
      <form class="gr-f"><label for="grQ">What will happen?</label><input type="text" id="grQ" maxlength="200" placeholder="The Steelers win a playoff game" autocomplete="off" required>
        <label for="grD">Ask me on</label><input type="date" id="grD" min="${d(1)}" value="${d(30)}" required>
        <label for="grP">How sure are you? <span id="grPv">70%</span></label><input type="range" id="grP" min="50" max="100" step="10" value="70">
        <div><button class="go" type="submit">Call it</button></div></form>
      ${rec.length ? `<h2>How your calls turn out</h2><ul class="rev">${rec.map(([p, [y, n]]) => `<li style="grid-template-columns:1fr"><div>When you were ${p}% sure, it happened <b>${y} of ${n}</b> ${n === 1 ? "time" : "times"}.</div></li>`).join("")}</ul>` : ""}
      ${later.length ? `<h2>Waiting</h2><ul class="rev">${later.map(c => row(c, `${c.p}% sure · asks ${dayText(c.due)}`)).join("")}</ul>` : ""}
      ${past.length ? `<h2>Settled</h2><ul class="rev">${past.slice(0, 50).map(c => row(c, `${c.ans === "yes" ? "It happened" : "It didn't"} · you were ${c.p}% sure`)).join("")}</ul>` : ""}`);
  }
  const row = (c, small) => `<li style="grid-template-columns:minmax(0, 1fr) auto"><div>${esc(c.q)}<small>${small}</small></div><button class="btn" data-gr-del="${esc(c.id)}" aria-label="Delete: ${esc(c.q)}">&#10005;</button></li>`;

  // ---- the random door
  function doorDraw(d) {
    put(head("The random door") + `<p class="how">Picked by hand. No repeats until you've opened them all.</p>` + (d
      ? `<p class="q">${esc(d[1])}</p><div class="row"><a class="go" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(d[0])}" target="_blank" rel="noopener noreferrer">Go in</a><button class="btn" data-gr="knock">Another door</button></div><p class="how">${esc(d[0].replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</p>`
      : `<button class="go" data-gr="knock">Open a door</button>`));
    if (d) focus(".go");
  }
  function knock() {
    let seen = read("fpDoors", []); if (seen.length >= DOORS.length) seen = [seen[seen.length - 1]];
    const left = DOORS.filter(d => !seen.includes(d[0])), d = left[Math.floor(Math.random() * left.length)];
    write("fpDoors", [...seen, d[0]]); doorDraw(d);
  }

  function start(id) { GAME = id; TOKEN++; wait(GAMES.find(g => g[0] === id)[1]); window.scrollTo(0, 0); return START[id](TOKEN); }
  // Redrawn while a game is up (a refresh, say): leave it alone, so nothing you've answered is lost.
  function open() { if (GAME && document.querySelector("#list > .gr")) return; if (GAME) return start(GAME); home(); }
  // Before the page's own handler: tapping the Game Room tab always goes to its front.
  document.addEventListener("click", e => { if (e.target.closest?.('[data-view="room"]')) { GAME = null; TOKEN++; } }, true);
  document.addEventListener("click", e => {
    const t = e.target.closest ? e.target : e.target.parentElement;
    const g = t.closest("[data-gr]");
    if (g) {
      const a = g.dataset.gr;
      if (START[a]) return start(a);
      if (a === "home") { TOKEN++; home(); return window.scrollTo(0, 0); }
      if (a === "next") { G.pick = null; if (++G.i < G.qs.length) return ask(); return finish(); }
      if (a === "check") return orderEnd();
      if (a === "clear") { G.sel = []; return orderDraw(); }
      if (a === "in") return zoom(G.z * 2, G.z === 1 && G.pin ? G.pin : middle()), pins();
      if (a === "out") return zoom(G.z / 2, middle()), pins();
      if (a === "guess") { const it = G.items[G.i]; G.mid = middle(); G.d.push(miles(...G.pin, it.la, it.lo)); G.shown = true; G.z = 1; earthDraw(); focus(".go"); return window.scrollTo(0, 0); }
      if (a === "enext") {
        G.shown = false; G.pin = G.mid = null; G.z = 1;
        if (++G.i < G.items.length) { earthDraw(); return window.scrollTo(0, 0); }
        const avg = Math.round(G.d.reduce((x, y) => x + y, 0) / G.d.length), text = `${avg.toLocaleString()} miles off on average`;
        const rows = G.items.map((it, i) => ({ok: G.d[i] < 500, h: it.n, small: `${Math.round(G.d[i]).toLocaleString()} miles away`}));
        done("earth", TODAY(), text, {rows}); return recap("Where on Earth?", text, rows, "A check mark means within 500 miles. Three new places tomorrow.");
      }
      if (a === "knock") return knock();
    }
    const o = t.closest("[data-gr-o]"); if (o) return answer(+o.dataset.grO);
    const ev = t.closest("[data-gr-e]"); if (ev) { const i = +ev.dataset.grE, k = G.sel.indexOf(i); if (k >= 0) G.sel.splice(k, 1); else if (G.sel.length < 5) G.sel.push(i); orderDraw(); return focus(`[data-gr-e="${i}"]`); }
    const an = t.closest("[data-gr-a]");
    if (an) { const id = an.dataset.id, old = callsRaw()[id]; callPut(id, an.dataset.grA === "later" ? {due: iso(new Date(Date.now() + 7 * DAY))} : {ans: an.dataset.grA}); callsDraw(); return toast("Noted", () => { callPut(id, {ans: null, due: old.due}); callsDraw(); }); }
    const dl = t.closest("[data-gr-del]"); if (dl) { const id = dl.dataset.grDel, old = callsRaw()[id]; callPut(id, {off: 1}); callsDraw(); return toast("Deleted", () => { callPut(id, {...old, off: 0}); callsDraw(); }); }
    const m = t.closest(".gr-map svg"); if (m) { const b = m.getBoundingClientRect(), k = 360 / b.width; drop(90 - TOP - (e.clientY - b.top) * k, (e.clientX - b.left) * k - 180); }
  });
  document.addEventListener("keydown", e => {
    if (!e.target.matches?.(".gr-map svg")) return;
    const d = {ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1]}[e.key]; if (!d) return;
    e.preventDefault(); const s = e.shiftKey ? 1 : 5, p = G.pin || [20, 0]; drop(p[0] + d[0] * s, p[1] + d[1] * s);
  });
  document.addEventListener("input", e => { if (e.target.id === "grP") document.querySelector("#grPv").textContent = e.target.value + "%"; });
  document.addEventListener("submit", e => {
    if (!e.target.matches(".gr-f")) return;
    e.preventDefault(); const q = e.target.querySelector("#grQ").value.trim(), due = e.target.querySelector("#grD").value; if (!q || !due) return;
    callPut("c" + Date.now().toString(36), {q, p: +e.target.querySelector("#grP").value, due, made: Date.now()}); callsDraw(); toast(`Called. It'll ask you on ${dayText(due)}.`);
  });
  window.room = {open, start, _t: {rng, onionDeal, quizDeal, quizWeek, orderDeal, namesIn, miles, placesFor, record, PLACES, DOORS}};
})();
