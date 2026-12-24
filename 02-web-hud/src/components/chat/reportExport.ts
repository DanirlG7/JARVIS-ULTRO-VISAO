import type { PersonaTheme } from "@/context/PersonaThemeContext";
import { parseInlineTokens, parseMarkdownBlocks } from "@/components/chat/markdownParser";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderInlineHtml(text: string): string {
  return parseInlineTokens(text)
    .map((tok) => {
      switch (tok.type) {
        case "boldItalic":
          return `<strong><em>${escapeHtml(tok.value)}</em></strong>`;
        case "bold":
          return `<strong>${escapeHtml(tok.value)}</strong>`;
        case "italic":
          return `<em>${escapeHtml(tok.value)}</em>`;
        case "strike":
          return `<del>${escapeHtml(tok.value)}</del>`;
        case "code":
          return `<code>${escapeHtml(tok.value)}</code>`;
        case "link":
          return `<a href="${escapeHtml(tok.href)}">${escapeHtml(tok.label)}</a>`;
        case "priority":
          return `<span class="badge badge-${tok.level.toLowerCase()}">${escapeHtml(tok.label)}</span>`;
        default:
          return escapeHtml(tok.value);
      }
    })
    .join("");
}

export function downloadMarkdownReport(content: string, personaShortName: string, id: string): void {
  const safeName = personaShortName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "relatorio";
  const dateTag = new Date().toISOString().slice(0, 10);
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}-relatorio-${dateTag}-${id.slice(-4)}.md`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printReportSheet(
  content: string,
  theme: PersonaTheme,
  provider?: string
): boolean {
  const blocks = parseMarkdownBlocks(content);
  const [r, g, b] = theme.particleColors.primary;
  const generated = new Date().toLocaleString("pt-BR");

  const bodyHtml = blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `<h${block.level}>${renderInlineHtml(block.text)}</h${block.level}>`;
        case "hr":
          return "<hr />";
        case "code":
          return `<div class="code-wrap"><div class="code-lang">${escapeHtml(block.language)}</div><pre><code>${escapeHtml(block.code)}</code></pre></div>`;
        case "blockquote":
          return `<blockquote>${block.lines.map(renderInlineHtml).join("<br/>")}</blockquote>`;
        case "callout":
          return `<div class="callout callout-${block.calloutType.toLowerCase()}"><div class="callout-title">${escapeHtml(block.title || block.calloutType)}</div><div>${block.lines.map(renderInlineHtml).join("<br/>")}</div></div>`;
        case "checklist":
          return `<ul class="checklist">${block.items
            .map(
              (item) =>
                `<li class="${item.checked ? "done" : ""}">${item.checked ? "☑" : "☐"} ${renderInlineHtml(item.text)}</li>`
            )
            .join("")}</ul>`;
        case "ul":
          return `<ul>${block.items
            .map(
              (item) =>
                `<li>${item.timeTag ? `<span class="time">${escapeHtml(item.timeTag)}</span> ` : ""}${renderInlineHtml(item.text)}</li>`
            )
            .join("")}</ul>`;
        case "ol":
          return `<ol>${block.items
            .map(
              (item) =>
                `<li>${item.timeTag ? `<span class="time">${escapeHtml(item.timeTag)}</span> ` : ""}${renderInlineHtml(item.text)}</li>`
            )
            .join("")}</ol>`;
        case "table":
          return `<table><thead><tr>${block.headers
            .map((h, idx) => `<th style="text-align:${block.alignments[idx] || "left"}">${renderInlineHtml(h)}</th>`)
            .join("")}</tr></thead><tbody>${block.rows
            .map(
              (row) =>
                `<tr>${row
                  .map(
                    (cell, idx) =>
                      `<td style="text-align:${block.alignments[idx] || "left"}">${renderInlineHtml(cell)}</td>`
                  )
                  .join("")}</tr>`
            )
            .join("")}</tbody></table>`;
        default:
          return `<p>${block.lines.map(renderInlineHtml).join("<br/>")}</p>`;
      }
    })
    .join("\n");

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório — ${escapeHtml(theme.shortName)}</title>
<style>
  @page { margin: 18mm; }
  body { font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.6; max-width: 780px; margin: 0 auto; font-size: 13px; }
  header { border-bottom: 2px solid rgb(${r},${g},${b}); padding-bottom: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: baseline; }
  header h1 { font-size: 18px; margin: 0; letter-spacing: 0.04em; color: #09090b; }
  header .meta { font-family: ui-monospace, monospace; font-size: 11px; color: #52525b; }
  h1, h2, h3 { color: #09090b; margin: 18px 0 6px; }
  h3 { font-size: 13.5px; border-left: 3px solid rgb(${r},${g},${b}); padding-left: 8px; }
  p { margin: 6px 0; }
  code { background: #f4f4f5; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 12px; }
  .code-wrap { background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 8px; overflow: hidden; margin: 12px 0; }
  .code-lang { background: #e4e4e7; padding: 3px 10px; font-family: ui-monospace, monospace; font-size: 10px; color: #3f3f46; }
  pre { margin: 0; padding: 10px; overflow-x: auto; font-size: 11.5px; }
  pre code { background: transparent; padding: 0; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
  th, td { border: 1px solid #e4e4e7; padding: 6px 10px; }
  th { background: #f4f4f5; font-weight: 600; }
  blockquote { border-left: 3px solid #a1a1aa; margin: 10px 0; padding: 4px 12px; color: #3f3f46; background: #fafafa; }
  .callout { border-left: 3px solid rgb(${r},${g},${b}); background: #f4f4f5; padding: 8px 12px; border-radius: 4px; margin: 10px 0; }
  .callout-title { font-weight: 700; font-size: 11.5px; margin-bottom: 3px; }
  .callout-warning, .callout-caution { border-left-color: #d97706; background: #fffbeb; }
  .checklist { list-style: none; padding-left: 4px; }
  .checklist li.done { color: #71717a; text-decoration: line-through; }
  .time { font-family: ui-monospace, monospace; font-size: 11px; background: #f4f4f5; border: 1px solid #d4d4d8; padding: 1px 5px; border-radius: 4px; font-weight: 600; }
  .badge { font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 999px; border: 1px solid currentColor; margin-left: 4px; }
  .badge-alta { color: #be123c; background: #fff1f2; }
  .badge-media { color: #b45309; background: #fffbeb; }
  .badge-baixa { color: #047857; background: #ecfdf5; }
  hr { border: none; border-top: 1px solid #e4e4e7; margin: 16px 0; }
  footer { margin-top: 28px; padding-top: 8px; border-top: 1px solid #e4e4e7; font-size: 10px; color: #71717a; text-align: right; font-family: ui-monospace, monospace; }
</style></head><body>
<header><h1>${escapeHtml(theme.shortName)}</h1><div class="meta">${escapeHtml(generated)}${provider ? ` · ${escapeHtml(provider)}` : ""}</div></header>
<main>${bodyHtml}</main>
<footer>Gerado localmente por ${escapeHtml(theme.shortName)}</footer>
<script>window.addEventListener("load",()=>setTimeout(()=>window.print(),120));</script>
</body></html>`;

  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}
