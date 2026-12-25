// Shared by the rooms (Reading Room, Around Town, Game Room and the rest), loaded with the first one you open:
//   the shortcuts row under a room's masthead on phones, and keeping the keyboard's place when a room redraws.
// Shares the page's globals (RM, esc).
(function () {
  const list = document.querySelector("#list"), view = () => document.querySelector("#view").value;
  const name = s => s.querySelector(".kicker")?.textContent.trim(), section = n => n && [...list.querySelectorAll("section")].find(s => name(s) === n);
  const land = (el, o) => { if (!el) return; if (!el.matches("a, button, input, select, summary")) { el.tabIndex = -1; el.style.outline = "0"; } el.focus({preventScroll: true, ...o}); };

  // A room with four or more parts gets a row of shortcuts to them under its masthead (phones; on a wide screen it all fits).
  function jump() {
    const m = list.querySelector(":scope > .mast"), v = view(); if (!m || !RM.includes(v) || v === "lingo" || list.querySelector(":scope > .jump")) return;  // Passport is short and starts with its own row
    const l = [...list.querySelectorAll("section")].map(name).filter(Boolean); if (l.length < 4) return;
    m.insertAdjacentHTML("afterend", `<nav class="jump" aria-label="On this page">${l.map(t => `<button data-jump="${esc(t)}">${esc(t)}</button>`).join("")}</nav>`);
  }
  new MutationObserver(jump).observe(list, {childList: true}); jump();
  document.addEventListener("click", e => {
    const j = e.target.closest("[data-jump]"), s = j && section(j.dataset.jump); if (!s) return;
    s.scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}); land(s.querySelector("h2"));
  });

  // Rooms redraw a part, or the whole page, when a button changes something, and the button that had the keyboard is gone.
  // Go to its new copy; for "Show all", to the first line that wasn't there before; otherwise to the part's heading.
  document.addEventListener("click", e => {
    const b = e.target.closest?.("#list button"); if (!b || !RM.includes(view())) return;
    const at = b.closest("section"), part = at && name(at), rows = s => [...s.querySelectorAll("ul, tbody")];
    const same = [...b.attributes].filter(a => a.name.startsWith("data-")).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join("");
    const p = b.previousElementSibling, l = p && (p.matches("ul") ? p : p.querySelector("ul, tbody")), n = l && at ? rows(at).indexOf(l) : -1, had = l ? l.children.length : 0;
    setTimeout(() => {
      if (document.activeElement !== document.body || !RM.includes(view())) return;
      const s = section(part) || list, now = same && s.querySelector("button" + same + ":not(:disabled)"), row = n >= 0 && s !== list && rows(s)[n]?.children[had];
      land(now || row && (row.querySelector("a, button") || row) || s.querySelector("h2, h1"));
    });
  }, true);
})();
