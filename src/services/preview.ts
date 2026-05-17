import { writeFile } from "node:fs/promises";
import { dirname, relative } from "node:path";

import type { ProcessedImageRecord } from "../types.js";

export async function writePreview(htmlPath: string, records: ProcessedImageRecord[]): Promise<void> {
  const html = renderHtml(htmlPath, records);

  await writeFile(htmlPath, html);
}

function renderHtml(htmlPath: string, records: ProcessedImageRecord[]): string {
  const htmlDir = dirname(htmlPath);
  const described = records.filter((record) => record.description).length;
  const failed = records.filter((record) => record.descriptionError).length;
  const pending = records.length - described - failed;
  const generated = new Date().toISOString();

  const cards = records.map((record) => renderCard(htmlDir, record)).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>image-description-cli preview</title>
<style>
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body { font: 14px/1.5 system-ui, -apple-system, sans-serif; margin: 0; padding: 24px; background: #fafafa; color: #111; }
@media (prefers-color-scheme: dark) { body { background: #111; color: #eee; } }
header { margin-bottom: 24px; }
h1 { font-size: 20px; margin: 0 0 4px; }
.summary { color: #888; font-size: 13px; }
.summary span { margin-right: 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.card { background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,.08); display: flex; flex-direction: column; }
@media (prefers-color-scheme: dark) { .card { background: #1d1d1d; box-shadow: 0 1px 3px rgba(0,0,0,.3); } }
.card.pending { opacity: 0.55; }
.card.failed { box-shadow: 0 0 0 1px #d33; }
.card img { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; display: block; background: #eee; }
.card .body { padding: 12px 14px; flex: 1; display: flex; flex-direction: column; gap: 6px; }
.card h2 { font-size: 14px; margin: 0; line-height: 1.3; display: flex; align-items: flex-start; gap: 6px; }
.card h2 .label { flex: 1; }
.card .desc { font-size: 12px; color: #555; margin: 0; display: flex; align-items: flex-start; gap: 6px; }
.card .desc .label { flex: 1; }
@media (prefers-color-scheme: dark) { .card .desc { color: #aaa; } }
.tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; align-items: center; }
.tag { font-size: 10px; padding: 2px 8px; background: #eee; border-radius: 999px; color: #444; }
@media (prefers-color-scheme: dark) { .tag { background: #2a2a2a; color: #bbb; } }
.meta { font-size: 11px; color: #888; margin-top: auto; padding-top: 6px; border-top: 1px solid rgba(128,128,128,.15); }
.meta strong { color: #555; font-weight: 500; }
@media (prefers-color-scheme: dark) { .meta strong { color: #bbb; } }
.error { font-size: 11px; color: #d33; font-family: ui-monospace, monospace; white-space: pre-wrap; word-break: break-word; }
.placeholder { width: 100%; aspect-ratio: 3 / 2; display: flex; align-items: center; justify-content: center; background: #eee; color: #888; font-size: 12px; }
@media (prefers-color-scheme: dark) { .placeholder { background: #222; color: #666; } }
.copy { cursor: pointer; font: inherit; font-size: 10px; line-height: 1; padding: 2px 6px; background: transparent; border: 1px solid rgba(128,128,128,.3); border-radius: 4px; color: #888; flex: none; transition: background .15s, color .15s, border-color .15s; }
.copy:hover { background: rgba(128,128,128,.12); color: #444; }
@media (prefers-color-scheme: dark) { .copy:hover { color: #ddd; } }
.copy.copied { background: #16a34a; color: #fff; border-color: transparent; }
.file-link { cursor: pointer; background: transparent; border: none; padding: 0; font: inherit; color: inherit; text-decoration: underline dotted rgba(128,128,128,.5); text-underline-offset: 3px; }
.file-link:hover { text-decoration-color: currentColor; }
.file-link.copied { color: #16a34a; text-decoration-color: #16a34a; }
</style>
</head>
<body>
<header>
<h1>image-description-cli preview</h1>
<div class="summary">
<span><strong>${records.length}</strong> images</span>
<span><strong>${described}</strong> described</span>
<span><strong>${failed}</strong> failed</span>
<span><strong>${pending}</strong> pending</span>
<span title="${escapeHtml(generated)}">generated ${escapeHtml(generated)}</span>
</div>
</header>
<main class="grid">
${cards}
</main>
<script>
document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-copy]");
  if (!target) return;
  const text = target.getAttribute("data-copy");
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    target.classList.add("copied");
    const original = target.getAttribute("data-label") || target.textContent;
    if (target.classList.contains("copy")) target.textContent = "copied";
    setTimeout(() => {
      target.classList.remove("copied");
      if (target.classList.contains("copy")) target.textContent = original;
    }, 1200);
  }).catch((err) => { console.error("clipboard write failed", err); });
});
</script>
</body>
</html>
`;
}

function renderCard(htmlDir: string, record: ProcessedImageRecord): string {
  const proxyRel = record.proxyPath ? relative(htmlDir, record.proxyPath) : undefined;
  const imageBlock = proxyRel
    ? `<img src="${escapeAttr(proxyRel)}" loading="lazy" alt="${escapeAttr(record.description?.title ?? record.sourcePath)}">`
    : `<div class="placeholder">no proxy</div>`;

  const classes = ["card"];

  if (record.descriptionError) {
    classes.push("failed");
  } else if (!record.description) {
    classes.push("pending");
  }

  const hasTitle = Boolean(record.description?.title);
  const hasDescText = Boolean(record.description?.description);
  const tags = record.description?.tags ?? [];
  const title = record.description?.title || basename(record.sourcePath);
  const descText = record.description?.description ?? (record.descriptionError ? "" : "pending — run create-script + run-ai-describe.sh + parse-ai-results");

  const titleCopy = hasTitle
    ? `<button class="copy" type="button" data-copy="${escapeAttr(record.description?.title ?? "")}" data-label="copy" title="copy title">copy</button>`
    : "";

  const descCopy = hasDescText
    ? `<button class="copy" type="button" data-copy="${escapeAttr(record.description?.description ?? "")}" data-label="copy" title="copy description">copy</button>`
    : "";

  const tagBlock = tags.length
    ? `<div class="tags">${tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}<button class="copy" type="button" data-copy="${escapeAttr(tags.join(", "))}" data-label="copy tags" title="copy tags as comma-separated list">copy tags</button></div>`
    : "";

  const metaParts: string[] = [];

  if (record.description?.location) {
    metaParts.push(`<strong>location</strong> ${escapeHtml(record.description.location)}`);
  } else if (record.geocode?.landmark?.name) {
    metaParts.push(`<strong>landmark</strong> ${escapeHtml(record.geocode.landmark.name)}`);
  } else if (record.geocode?.city || record.geocode?.country) {
    metaParts.push(`<strong>place</strong> ${escapeHtml([record.geocode.city, record.geocode.country].filter(Boolean).join(", "))}`);
  }

  const fileLink = `<strong>file</strong> <button type="button" class="file-link" data-copy="${escapeAttr(record.sourcePath)}" title="click to copy full source path">${escapeHtml(basename(record.sourcePath))}</button>`;

  metaParts.push(fileLink);

  const metaBlock = `<div class="meta">${metaParts.join(" · ")}</div>`;

  const errorBlock = record.descriptionError
    ? `<div class="error">${escapeHtml(record.descriptionError)}</div>`
    : "";

  return `<article class="${classes.join(" ")}">
${imageBlock}
<div class="body">
<h2><span class="label">${escapeHtml(title)}</span>${titleCopy}</h2>
${descText ? `<p class="desc"><span class="label">${escapeHtml(descText)}</span>${descCopy}</p>` : ""}
${errorBlock}
${tagBlock}
${metaBlock}
</div>
</article>`;
}

function basename(path: string): string {
  const idx = path.lastIndexOf("/");

  return idx === -1 ? path : path.slice(idx + 1);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      case "'": return "&#39;";
      default: return char;
    }
  });
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}
