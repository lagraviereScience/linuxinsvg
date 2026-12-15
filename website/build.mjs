#!/usr/bin/env node
// Build the static website: the homepage and the documentation, rendered
// from docs/*.md. Output: website/dist/. No client-side framework; one small
// script powers documentation search.
//
// Usage: node website/build.mjs [--manifest build/svg/manifest.json]
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { Marked } from "marked";

const root = new URL("../", import.meta.url).pathname;
const { values: args } = parseArgs({
  options: {
    manifest: { type: "string", default: join(root, "build/svg/manifest.json") },
    out: { type: "string", default: join(root, "website/dist") },
  },
});
const read = p => readFileSync(join(root, p), "utf8");
const pkg = JSON.parse(read("package.json"));
const manifest = existsSync(args.manifest) ? JSON.parse(readFileSync(args.manifest, "utf8")) : null;
const REPO = "https://github.com/lagraviereScience/linuxinsvg";

const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slugify = s => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const mib = n => (n / 1048576).toFixed(1) + " MiB";

// --- Documentation sources -------------------------------------------------
// docs/index.md is the introduction; docs/NN-name.md are ordered chapters;
// docs/architecture/*.md are decision records and research notes.
function collectDocs() {
  const pages = [];
  const add = (file, section) => {
    const src = readFileSync(join(root, "docs", file), "utf8");
    const title = (src.match(/^#\s+(.+)$/m) || [, basename(file, ".md")])[1].trim();
    const slug = file === "index.md" ? "" : file.replace(/\.md$/, "").replace(/^\d+-/, "").replace(/\//g, "-");
    pages.push({ file, src, title, slug, section });
  };
  add("index.md", "Guide");
  for (const f of readdirSync(join(root, "docs")).filter(f => /^\d+-.*\.md$/.test(f)).sort()) add(f, "Guide");
  if (existsSync(join(root, "docs/architecture"))) {
    for (const f of readdirSync(join(root, "docs/architecture")).filter(f => f.endsWith(".md")).sort()) add("architecture/" + f, "Records");
  }
  return pages;
}

const pages = collectDocs();
const hrefOf = page => page.slug ? `/docs/${page.slug}/` : "/docs/";
// Map Markdown file links (e.g. "05-networking.md", "architecture/x.md") to site URLs.
const linkMap = new Map();
for (const p of pages) {
  linkMap.set(p.file, hrefOf(p));
  linkMap.set(basename(p.file), hrefOf(p));
}

function render(page) {
  const headings = [];
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const id = slugify(html);
        if (depth === 2 || depth === 3) headings.push({ depth, id, text: html.replace(/<[^>]+>/g, "") });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true">#</a>${html}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        let target = href;
        const [path, hash] = href.split("#");
        const clean = path.replace(/^(\.\.\/|\.\/)+/, "").replace(/^docs\//, "");
        if (path && !/^[a-z]+:/i.test(path) && linkMap.has(clean)) target = linkMap.get(clean) + (hash ? "#" + hash : "");
        else if (path && !/^[a-z]+:/i.test(path) && !path.startsWith("/") && !path.endsWith(".md") && !path.startsWith("diagrams/")) target = `${REPO}/blob/main/${clean}`;
        else if (path.startsWith("diagrams/") || path.startsWith("../diagrams/")) target = "/docs/" + path.replace(/^(\.\.\/)+/, "");
        const external = /^https?:/.test(target);
        return `<a href="${escapeHtml(target)}"${title ? ` title="${escapeHtml(title)}"` : ""}${external ? ' rel="noopener"' : ""}>${text}</a>`;
      },
      image({ href, text }) {
        const src = href.startsWith("diagrams/") || href.startsWith("../diagrams/") ? "/docs/" + href.replace(/^(\.\.\/)+/, "") : href;
        return `<figure><img src="${escapeHtml(src)}" alt="${escapeHtml(text)}" loading="lazy"><figcaption>${escapeHtml(text)}</figcaption></figure>`;
      },
      code({ text, lang }) {
        return `<pre><code${lang ? ` class="lang-${escapeHtml(lang)}"` : ""}>${escapeHtml(text)}</code></pre>\n`;
      },
    },
  });
  // Wrap tables so they scroll horizontally on small screens.
  const html = marked.parse(page.src.replace(/^#\s+.+$/m, ""))
    .replaceAll("<table>", '<div class="table-wrap"><table>').replaceAll("</table>", "</table></div>");
  return { html, headings };
}

// --- Templates ---------------------------------------------------------------
const layout = read("website/src/templates/layout.html");
const versionLine = manifest
  ? `v${escapeHtml(manifest.version)} · ${escapeHtml(manifest.commit)} · Linux ${escapeHtml(manifest.kernel)} · Debian ${escapeHtml(manifest.debian)} · ${escapeHtml(manifest.emulator)}`
  : `v${escapeHtml(pkg.version)}`;
const vars = {
  VERSION: pkg.version,
  VERSION_LINE: versionLine,
  REPO,
  SVG_SIZE: manifest ? mib(manifest.bytes) : "about 45 MiB",
  SVG_SHA256: manifest ? manifest.sha256 : "",
  KERNEL: manifest ? manifest.kernel : "6.8.12",
  DEBIAN: manifest ? manifest.debian : "13.8",
  EMULATOR: manifest ? manifest.emulator : "v86",
  YEAR: "2026",
};
const fill = (tpl, extra) => tpl.replace(/\{\{([A-Z_0-9]+)\}\}/g, (_, k) => {
  const all = { ...vars, ...extra };
  if (!(k in all)) throw new Error(`Unknown template variable ${k}`);
  return all[k];
});

function page({ title, description, body, bodyClass = "", path }) {
  return fill(layout, {
    TITLE: escapeHtml(title),
    DESCRIPTION: escapeHtml(description),
    BODY: body,
    BODY_CLASS: bodyClass,
    CANONICAL: "https://linuxsvg.lagraviere.science" + path,
  });
}

// --- Output -----------------------------------------------------------------
rmSync(args.out, { recursive: true, force: true });
mkdirSync(args.out, { recursive: true });
cpSync(join(root, "website/src/assets"), join(args.out, "assets"), { recursive: true });
if (existsSync(join(root, "docs/diagrams"))) cpSync(join(root, "docs/diagrams"), join(args.out, "docs/diagrams"), { recursive: true });

// Homepage.
writeFileSync(join(args.out, "index.html"), page({
  title: "Linux in SVG",
  description: "A complete Linux virtual machine, running directly in your browser and distributed as a single SVG file.",
  body: fill(read("website/src/templates/home.html"), {}),
  bodyClass: "home",
  path: "/",
}));

// Documentation pages, sidebar and search index.
const sections = [...new Set(pages.map(p => p.section))];
const sidebar = current => sections.map(section => `<p class="nav-section">${escapeHtml(section)}</p><ul>` +
  pages.filter(p => p.section === section).map(p =>
    `<li><a href="${hrefOf(p)}"${p === current ? ' aria-current="page"' : ""}>${escapeHtml(p.title)}</a></li>`).join("") +
  "</ul>").join("");
const searchIndex = [];
pages.forEach((p, i) => {
  const { html, headings } = render(p);
  const prev = pages[i - 1];
  const next = pages[i + 1];
  const toc = headings.length > 1 ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ul>` +
    headings.map(h => `<li class="d${h.depth}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`).join("") + "</ul></nav>" : "";
  const pager = `<nav class="pager">${prev ? `<a class="prev" href="${hrefOf(prev)}"><span>Previous</span>${escapeHtml(prev.title)}</a>` : "<span></span>"}` +
    `${next ? `<a class="next" href="${hrefOf(next)}"><span>Next</span>${escapeHtml(next.title)}</a>` : "<span></span>"}</nav>`;
  const body = `<div class="docs">
  <aside class="sidebar" id="sidebar">
    <div class="search"><input id="search" type="search" placeholder="Search the docs" aria-label="Search the documentation" autocomplete="off"><ul id="search-results" hidden></ul></div>
    <nav aria-label="Documentation">${sidebar(p)}</nav>
  </aside>
  <article class="doc">
    <h1>${escapeHtml(p.title)}</h1>
    ${html}
    <p class="edit"><a href="${REPO}/blob/main/docs/${p.file}" rel="noopener">View the source of this page on GitHub</a></p>
    ${pager}
  </article>
  ${toc}
</div>`;
  const out = join(args.out, hrefOf(p), "index.html");
  mkdirSync(dirname(out), { recursive: true });
  const firstPara = (p.src.split("\n").find(l => l.trim() && !l.startsWith("#") && !l.startsWith("|") && !l.startsWith("-")) || p.title).slice(0, 160);
  writeFileSync(out, page({ title: `${p.title} · Linux in SVG docs`, description: firstPara.replace(/[`*_[\]]/g, ""), body, bodyClass: "docs-page", path: hrefOf(p) }));
  const plain = html.replace(/<pre>[\s\S]*?<\/pre>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").replace(/\s+/g, " ").trim();
  searchIndex.push({ t: p.title, u: hrefOf(p), h: headings.map(h => [h.text, h.id]), x: plain.slice(0, 6000) });
});
writeFileSync(join(args.out, "assets/search-index.json"), JSON.stringify(searchIndex));

// 404 page.
writeFileSync(join(args.out, "404.html"), page({
  title: "Page not found · Linux in SVG", description: "Page not found.", path: "/404.html",
  body: `<section class="narrow"><h1>Page not found</h1><p>This page does not exist. Try the <a href="/">homepage</a> or the <a href="/docs/">documentation</a>.</p></section>`,
}));

const count = d => readdirSync(d).reduce((n, f) => n + (statSync(join(d, f)).isDirectory() ? count(join(d, f)) : 1), 0);
console.log(`website: ${pages.length} documentation pages, ${count(args.out)} files in ${relative(root, args.out)}`);
