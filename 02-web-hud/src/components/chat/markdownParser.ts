export type InlineToken =
  | { type: "text"; value: string }
  | { type: "boldItalic"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string }
  | { type: "strike"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; label: string; href: string }
  | { type: "priority"; level: "ALTA" | "MEDIA" | "BAIXA"; label: string };

export type TableAlign = "left" | "center" | "right";
export type CalloutType = "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION";

export type ChecklistItem = {
  key: string;
  checked: boolean;
  text: string;
};

export type ListItem = {
  text: string;
  indent: number;
  timeTag?: string;
  orderNumber?: number;
};

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; lines: string[] }
  | { type: "hr" }
  | { type: "code"; language: string; code: string }
  | { type: "callout"; calloutType: CalloutType; title?: string; lines: string[] }
  | { type: "blockquote"; lines: string[] }
  | { type: "table"; headers: string[]; alignments: TableAlign[]; rows: string[][] }
  | { type: "checklist"; items: ChecklistItem[] }
  | { type: "ul"; items: ListItem[] }
  | { type: "ol"; items: ListItem[] };

const SAFE_URL_RE = /^(?:https?:\/\/|mailto:|obsidian:\/\/)/i;
const INLINE_RE =
  /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\[[^\]\n]+\]\(([^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)|\((?:Prioridade|Priority):\s*(ALTA|M[ÉE]DIA|BAIXA|HIGH|MEDIUM|LOW)\)|(?<![\w*])\*([^*\n]+?)\*(?![\w*])|(?<![\w_])_([^_\n]+?)_(?![\w_]))/gi;

function normalizePriority(raw: string): { level: "ALTA" | "MEDIA" | "BAIXA"; label: string } {
  const up = raw.toUpperCase();
  if (up === "ALTA" || up === "HIGH") return { level: "ALTA", label: "Prioridade alta" };
  if (up === "BAIXA" || up === "LOW") return { level: "BAIXA", label: "Prioridade baixa" };
  return { level: "MEDIA", label: "Prioridade média" };
}

export function parseInlineTokens(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  INLINE_RE.lastIndex = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = INLINE_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: input.slice(lastIndex, match.index) });
    }
    const raw = match[0];

    if (raw.startsWith("***") && raw.endsWith("***") && raw.length > 6) {
      tokens.push({ type: "boldItalic", value: raw.slice(3, -3) });
    } else if (raw.startsWith("**") && raw.endsWith("**") && raw.length > 4) {
      tokens.push({ type: "bold", value: raw.slice(2, -2) });
    } else if (raw.startsWith("~~") && raw.endsWith("~~") && raw.length > 4) {
      tokens.push({ type: "strike", value: raw.slice(2, -2) });
    } else if (raw.startsWith("`") && raw.endsWith("`") && raw.length > 2) {
      tokens.push({ type: "code", value: raw.slice(1, -1) });
    } else if (match[2] && raw.startsWith("[")) {
      const href = match[2];
      const labelEnd = raw.indexOf("](");
      const label = labelEnd > 1 ? raw.slice(1, labelEnd) : href;
      if (SAFE_URL_RE.test(href)) {
        tokens.push({ type: "link", label, href });
      } else {
        tokens.push({ type: "text", value: label });
      }
    } else if (match[3]) {
      const p = normalizePriority(match[3]);
      tokens.push({ type: "priority", level: p.level, label: p.label });
    } else if (match[4] !== undefined) {
      tokens.push({ type: "italic", value: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: "italic", value: match[5] });
    } else {
      tokens.push({ type: "text", value: raw });
    }
    lastIndex = INLINE_RE.lastIndex;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: "text", value: input.slice(lastIndex) });
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i += 1;
    } else if (ch === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableSeparator(line: string): TableAlign[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !/^:?-{3,}:?$/.test(trimmed)) return null;
  const cells = splitTableRow(trimmed);
  if (cells.length === 0) return null;
  const aligns: TableAlign[] = [];
  for (const cell of cells) {
    if (!/^:?-{2,}:?$/.test(cell)) return null;
    if (cell.startsWith(":") && cell.endsWith(":")) aligns.push("center");
    else if (cell.endsWith(":")) aligns.push("right");
    else aligns.push("left");
  }
  return aligns;
}

function extractTimeTag(text: string): { timeTag?: string; rest: string } {
  const m = text.match(/^(?:\*\*)?(\d{1,2}:\d{2})(?:\*\*)?\s*[:\-–—]\s+([\s\S]+)$/);
  if (!m) return { rest: text };
  return { timeTag: m[1], rest: m[2] };
}

function isStandaloneSectionLabel(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 64) return false;
  if (!trimmed.endsWith(":")) return false;
  if (/^https?:/i.test(trimmed) || /^[-*•>\d#]/.test(trimmed)) return false;
  const plain = trimmed.replace(/\*\*/g, "").slice(0, -1).trim();
  if (!plain || plain.includes(".") || plain.includes("?") || plain.includes("!")) return false;
  const words = plain.split(/\s+/);
  return words.length <= 6 && /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(plain);
}

export function isNumericColumn(rows: string[][], colIdx: number): boolean {
  const values = rows
    .map((r) => (r[colIdx] ?? "").replace(/[`*]/g, "").trim())
    .filter(Boolean);
  if (values.length < 2) return false;
  const numRe = /^[+-]?(?:R\$\s*|\$\s*)?\d+(?:[.,]\d+)?(?:\s*(?:%|ms|s|KB|MB|GB|TB|W|°C|RPM|tok|k))?$/i;
  return values.filter((v) => numRe.test(v)).length / values.length >= 0.75;
}

export function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const rawLines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([\w+-]*)\s*$/);
    if (fenceMatch) {
      const language = fenceMatch[1] || "texto";
      const codeLines: string[] = [];
      i += 1;
      while (i < rawLines.length && !/^```\s*$/.test(rawLines[i].trim())) {
        codeLines.push(rawLines[i]);
        i += 1;
      }
      if (i < rawLines.length) i += 1;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // ATX Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(headingMatch[1].length, 3) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, text: headingMatch[2].replace(/\s+#+$/, "").trim() });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes("|") && i + 1 < rawLines.length) {
      const aligns = parseTableSeparator(rawLines[i + 1]);
      if (aligns) {
        const headers = splitTableRow(trimmed);
        const rows: string[][] = [];
        i += 2;
        while (i < rawLines.length && rawLines[i].trim().includes("|")) {
          const cells = splitTableRow(rawLines[i]);
          while (cells.length < headers.length) cells.push("");
          rows.push(cells.slice(0, headers.length));
          i += 1;
        }
        blocks.push({ type: "table", headers, alignments: aligns, rows });
        continue;
      }
    }

    // Blockquote / GitHub Callout
    if (/^>\s?/.test(trimmed)) {
      const qLines: string[] = [];
      while (i < rawLines.length && /^>\s?/.test(rawLines[i].trim())) {
        qLines.push(rawLines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      const calloutMatch = qLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (calloutMatch) {
        blocks.push({
          type: "callout",
          calloutType: calloutMatch[1].toUpperCase() as CalloutType,
          title: calloutMatch[2].trim() || undefined,
          lines: qLines.slice(1).filter((l, idx, arr) => idx > 0 || l.trim() !== "" || arr.length > 1),
        });
      } else {
        blocks.push({ type: "blockquote", lines: qLines });
      }
      continue;
    }

    // Interactive checklist
    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items: ChecklistItem[] = [];
      while (i < rawLines.length && /^[-*]\s+\[[ xX]\]\s+/.test(rawLines[i].trim())) {
        const m = rawLines[i].trim().match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
        if (m) {
          items.push({
            key: `chk-${i}`,
            checked: m[1].toLowerCase() === "x",
            text: m[2].trim(),
          });
        }
        i += 1;
      }
      blocks.push({ type: "checklist", items });
      continue;
    }

    // Unordered list (supports nested indent)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: ListItem[] = [];
      while (i < rawLines.length) {
        const cur = rawLines[i];
        const curTrim = cur.trim();
        if (!/^[-*•]\s+/.test(curTrim) || /^[-*]\s+\[[ xX]\]\s+/.test(curTrim)) break;
        const spaces = cur.match(/^(\s*)/)?.[1].length ?? 0;
        const text = curTrim.replace(/^[-*•]\s+/, "");
        const { timeTag, rest } = extractTimeTag(text);
        items.push({
          text: timeTag ? rest : text,
          indent: Math.min(Math.floor(spaces / 2), 2),
          timeTag,
        });
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (auto-detects HH:MM timeline items like "1. 06:30: ...")
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: ListItem[] = [];
      while (i < rawLines.length && /^\d+[.)]\s+/.test(rawLines[i].trim())) {
        const m = rawLines[i].trim().match(/^(\d+)[.)]\s+(.+)$/);
        if (m) {
          const { timeTag, rest } = extractTimeTag(m[2]);
          items.push({
            text: timeTag ? rest : m[2],
            indent: 0,
            orderNumber: Number(m[1]),
            timeTag,
          });
        }
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Standalone report section heading (e.g. "Status do Sistema:" / "**Agenda do Dia:**")
    if (isStandaloneSectionLabel(trimmed)) {
      const clean = trimmed.replace(/\*\*/g, "").slice(0, -1).trim();
      blocks.push({ type: "heading", level: 3, text: clean });
      i += 1;
      continue;
    }

    // Paragraph (groups consecutive prose lines until blank or next block syntax)
    const pLines: string[] = [];
    while (i < rawLines.length) {
      const cur = rawLines[i];
      const curTrim = cur.trim();
      if (!curTrim) break;
      if (
        /^```/.test(curTrim) ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        /^>\s?/.test(curTrim) ||
        /^[-*•]\s+/.test(curTrim) ||
        /^\d+[.)]\s+/.test(curTrim) ||
        (curTrim.includes("|") && i + 1 < rawLines.length && Boolean(parseTableSeparator(rawLines[i + 1]))) ||
        (pLines.length > 0 && isStandaloneSectionLabel(curTrim))
      ) {
        break;
      }
      pLines.push(cur);
      i += 1;
    }
    blocks.push({ type: "paragraph", lines: pLines });
  }

  return blocks;
}

export function isStructuredReport(blocks: MarkdownBlock[], rawContent: string): boolean {
  if (blocks.some((b) => b.type === "table" || b.type === "checklist" || b.type === "code" || b.type === "callout" || b.type === "heading")) {
    return true;
  }
  const listCount = blocks.reduce((acc, b) => (b.type === "ul" || b.type === "ol" ? acc + b.items.length : acc), 0);
  return listCount >= 3 || rawContent.length >= 320;
}

export function tableToCsv(headers: string[], rows: string[][]): string {
  const esc = (v: string) => {
    const clean = v.replace(/[`*]/g, "").trim();
    return /[",\n;]/.test(clean) ? `"${clean.replace(/"/g, '""')}"` : clean;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}
