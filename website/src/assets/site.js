// Linux in SVG website: documentation menu toggle and search.
"use strict";
(() => {
  const menu = document.getElementById("menu");
  const sidebar = document.getElementById("sidebar");
  if (menu && sidebar) {
    menu.addEventListener("click", () => {
      const open = sidebar.classList.toggle("open");
      menu.setAttribute("aria-expanded", String(open));
    });
  } else if (menu) {
    menu.hidden = true;
  }

  const input = document.getElementById("search");
  const results = document.getElementById("search-results");
  if (!input || !results) return;
  let index = null;
  const load = () => index || (index = fetch("/assets/search-index.json").then(r => r.json()));
  const escape = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function search(query, pages) {
    const terms = query.toLowerCase().split(/\s+/).filter(t => t.length > 1);
    if (!terms.length) return [];
    const hits = [];
    for (const p of pages) {
      const title = p.t.toLowerCase();
      const text = p.x.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (title.includes(t)) score += 10;
        for (const [h] of p.h) if (h.toLowerCase().includes(t)) score += 4;
        let i = text.indexOf(t), n = 0;
        while (i !== -1 && n < 20) { n++; i = text.indexOf(t, i + t.length); }
        if (!n && !title.includes(t)) { score = 0; break; }
        score += n;
      }
      if (!score) continue;
      const heading = p.h.find(([h]) => terms.some(t => h.toLowerCase().includes(t)));
      const at = text.indexOf(terms[0]);
      const snippet = at >= 0 ? p.x.slice(Math.max(0, at - 40), at + 90) : "";
      hits.push({ score, url: p.u + (heading ? "#" + heading[1] : ""), title: p.t + (heading ? " › " + heading[0] : ""), snippet });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 8);
  }

  input.addEventListener("input", async () => {
    const q = input.value.trim();
    if (q.length < 2) { results.hidden = true; return; }
    const hits = search(q, await load());
    results.innerHTML = hits.length
      ? hits.map(h => `<li><a href="${escape(h.url)}">${escape(h.title)}<small>${escape(h.snippet)}…</small></a></li>`).join("")
      : "<li><small>No results</small></li>";
    results.hidden = false;
  });
  input.addEventListener("keydown", e => {
    if (e.key === "Escape") { input.value = ""; results.hidden = true; }
    if (e.key === "Enter") { const a = results.querySelector("a"); if (a) location.href = a.href; }
  });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) results.hidden = true; });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && document.activeElement !== input) { e.preventDefault(); input.focus(); }
  });
})();
