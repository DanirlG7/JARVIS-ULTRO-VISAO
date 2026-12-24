import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Copy,
  FileSpreadsheet,
  Info,
  Lightbulb,
  ShieldAlert,
  WrapText,
} from "lucide-react";
import { getLanguageColor, highlightCode, type SyntaxTokenKind } from "@/components/chat/codeHighlight";
import {
  type CalloutType,
  type ChecklistItem,
  isNumericColumn,
  type MarkdownBlock,
  parseInlineTokens,
  tableToCsv,
} from "@/components/chat/markdownParser";
import type { PersonaTheme } from "@/context/PersonaThemeContext";

const PRIORITY_STYLES: Record<"ALTA" | "MEDIA" | "BAIXA", string> = {
  ALTA: "border-rose-400/30 bg-rose-500/[0.12] text-rose-200",
  MEDIA: "border-amber-400/30 bg-amber-500/[0.12] text-amber-200",
  BAIXA: "border-emerald-400/30 bg-emerald-500/[0.12] text-emerald-200",
};

function renderInline(text: string): React.ReactNode[] {
  return parseInlineTokens(text).map((tok, i) => {
    switch (tok.type) {
      case "boldItalic":
        return (
          <strong key={i} className="font-semibold italic text-zinc-50">
            {tok.value}
          </strong>
        );
      case "bold":
        return (
          <strong key={i} className="font-semibold text-zinc-50">
            {tok.value}
          </strong>
        );
      case "italic":
        return (
          <em key={i} className="italic text-zinc-200/95">
            {tok.value}
          </em>
        );
      case "strike":
        return (
          <del key={i} className="text-zinc-500 line-through">
            {tok.value}
          </del>
        );
      case "code":
        return (
          <code
            key={i}
            className="rounded-md border border-white/[0.08] bg-white/[0.07] px-1.5 py-[1px] font-mono text-[12.5px] text-sky-200"
          >
            {tok.value}
          </code>
        );
      case "link":
        return (
          <a
            key={i}
            href={tok.href}
            target={tok.href.startsWith("http") ? "_blank" : undefined}
            rel={tok.href.startsWith("http") ? "noopener noreferrer" : undefined}
            className="underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white/75"
          >
            {tok.label}
          </a>
        );
      case "priority":
        return (
          <span
            key={i}
            className={`ml-1 inline-flex items-center rounded-full border px-2 py-[1px] align-middle text-[10.5px] font-medium leading-tight tracking-[0.01em] ${PRIORITY_STYLES[tok.level]}`}
          >
            {tok.label}
          </span>
        );
      default:
        return <React.Fragment key={i}>{tok.value}</React.Fragment>;
    }
  });
}

function CopyIconButton({
  text,
  label,
  compact = false,
}: {
  text: string;
  label: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard opcional em ambientes restritos
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={copied ? `${label} copiado` : label}
      className={`inline-flex items-center gap-1 rounded-lg border transition active:scale-[0.96] ${
        copied
          ? "border-emerald-400/35 bg-emerald-500/[0.12] text-emerald-200"
          : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-100"
      } ${compact ? "h-6 px-2 text-[10.5px]" : "h-7 px-2.5 text-[11px]"}`}
    >
      <span className={copied ? "report-check-pop inline-flex" : "inline-flex"}>
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      </span>
      <span>{copied ? "Copiado" : label}</span>
    </button>
  );
}

const CALLOUT_META: Record<
  CalloutType,
  { label: string; border: string; bg: string; icon: React.ReactNode; titleColor: string }
> = {
  NOTE: {
    label: "Nota",
    border: "border-sky-400/35",
    bg: "bg-sky-500/[0.07]",
    icon: <Info className="h-3.5 w-3.5 text-sky-300" />,
    titleColor: "text-sky-200",
  },
  TIP: {
    label: "Dica",
    border: "border-emerald-400/35",
    bg: "bg-emerald-500/[0.07]",
    icon: <Lightbulb className="h-3.5 w-3.5 text-emerald-300" />,
    titleColor: "text-emerald-200",
  },
  IMPORTANT: {
    label: "Importante",
    border: "border-indigo-400/35",
    bg: "bg-indigo-500/[0.08]",
    icon: <AlertCircle className="h-3.5 w-3.5 text-indigo-300" />,
    titleColor: "text-indigo-200",
  },
  WARNING: {
    label: "Atenção",
    border: "border-amber-400/35",
    bg: "bg-amber-500/[0.08]",
    icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />,
    titleColor: "text-amber-200",
  },
  CAUTION: {
    label: "Risco",
    border: "border-rose-400/35",
    bg: "bg-rose-500/[0.08]",
    icon: <ShieldAlert className="h-3.5 w-3.5 text-rose-300" />,
    titleColor: "text-rose-200",
  },
};

function ChecklistGroup({
  items,
  accentRgb,
}: {
  items: ChecklistItem[];
  accentRgb: readonly [number, number, number];
}) {
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    items.forEach((it) => {
      initial[it.key] = it.checked;
    });
    return initial;
  });

  const doneCount = items.reduce((acc, it) => acc + (checkedMap[it.key] ? 1 : 0), 0);
  const progressPct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;
  const [r, g, b] = accentRgb;

  return (
    <div className="my-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5">
      {items.length >= 2 && (
        <div className="mb-2.5 flex items-center gap-2.5 px-1">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="report-progress-bar h-full rounded-full"
              style={{
                width: `${progressPct}%`,
                backgroundColor:
                  progressPct === 100 ? "rgb(52, 211, 153)" : `rgb(${r}, ${g}, ${b})`,
              }}
            />
          </div>
          <span className="shrink-0 font-mono text-[10.5px] text-zinc-400 tabular-nums">
            {doneCount}/{items.length}
          </span>
        </div>
      )}

      <ul className="space-y-1">
        {items.map((item) => {
          const isChecked = Boolean(checkedMap[item.key]);
          return (
            <li key={item.key}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                onClick={() =>
                  setCheckedMap((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className="group flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1 text-left transition hover:bg-white/[0.035]"
              >
                <span
                  aria-hidden="true"
                  className={`mt-[2px] inline-flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition-all duration-200 ${
                    isChecked
                      ? "report-check-box-on border-emerald-400/70 bg-emerald-500/20 text-emerald-300"
                      : "border-white/20 bg-black/30 text-transparent group-hover:border-white/40"
                  }`}
                >
                  <svg viewBox="0 0 14 14" className="h-3 w-3 fill-none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <path
                      d="M3 7.4L5.7 10L11 4.2"
                      className={isChecked ? "report-check-stroke" : "opacity-0"}
                    />
                  </svg>
                </span>
                <span
                  className={`min-w-0 flex-1 text-[14px] leading-relaxed transition-colors duration-200 ${
                    isChecked ? "text-zinc-500 line-through decoration-zinc-600" : "text-zinc-100"
                  }`}
                >
                  {renderInline(item.text)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TableCard({
  headers,
  alignments,
  rows,
}: {
  headers: string[];
  alignments: Array<"left" | "center" | "right">;
  rows: string[][];
}) {
  const effectiveAligns = useMemo(
    () =>
      headers.map((_, idx) =>
        alignments[idx] !== "left"
          ? alignments[idx]
          : isNumericColumn(rows, idx)
            ? "right"
            : "left"
      ),
    [headers, alignments, rows]
  );

  const csv = useMemo(() => tableToCsv(headers, rows), [headers, rows]);

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/[0.08] bg-black/35">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-3 py-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-zinc-400 tabular-nums">
          <FileSpreadsheet className="h-3 w-3 text-zinc-500" />
          <span>
            {rows.length} {rows.length === 1 ? "linha" : "linhas"}
          </span>
        </span>
        <CopyIconButton text={csv} label="CSV" compact />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-white/[0.07] bg-white/[0.025]">
              {headers.map((head, idx) => (
                <th
                  key={idx}
                  className={`whitespace-nowrap px-3.5 py-2 font-medium text-zinc-300 ${
                    effectiveAligns[idx] === "right"
                      ? "text-right"
                      : effectiveAligns[idx] === "center"
                        ? "text-center"
                        : "text-left"
                  }`}
                >
                  {renderInline(head)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className="transition-colors hover:bg-white/[0.035]"
              >
                {row.map((cell, cIdx) => {
                  const isRight = effectiveAligns[cIdx] === "right";
                  return (
                    <td
                      key={cIdx}
                      className={`px-3.5 py-2 align-top text-zinc-200 ${
                        isRight
                          ? "whitespace-nowrap text-right font-mono text-[12px] tabular-nums"
                          : effectiveAligns[cIdx] === "center"
                            ? "text-center"
                            : "text-left"
                      }`}
                    >
                      {renderInline(cell)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const SYNTAX_CLASSES: Record<SyntaxTokenKind, string> = {
  plain: "text-zinc-200",
  keyword: "text-[#c4b5fd] font-medium",
  string: "text-[#6ee7b7]",
  comment: "text-zinc-500 italic",
  function: "text-[#7dd3fc]",
  type: "text-[#fcd34d]",
  number: "text-[#fdba74]",
  operator: "text-[#f9a8d4]",
  punctuation: "text-zinc-400",
};

function CodeBlockCard({
  language,
  code,
  animate = false,
}: {
  language: string;
  code: string;
  animate?: boolean;
}) {
  const [wrapped, setWrapped] = useState(false);
  const tokenLines = useMemo(() => highlightCode(code, language), [code, language]);
  const langColor = getLanguageColor(language);
  const lineCount = tokenLines.length;
  const gutterWidth = lineCount >= 100 ? "w-8" : "w-6";

  return (
    <div
      className={`my-3 overflow-hidden rounded-xl border border-white/[0.09] bg-[#06070d]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ${
        animate ? "code-block-arrive" : ""
      }`}
    >
      <div className="relative flex items-center justify-between gap-2 overflow-hidden border-b border-white/[0.07] bg-white/[0.03] px-3 py-1.5">
        {animate && (
          <span
            aria-hidden="true"
            className="code-header-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
            style={{
              background: `linear-gradient(90deg, transparent, ${langColor}26, transparent)`,
            }}
          />
        )}
        <div className="relative z-10 flex items-center gap-2 font-mono text-[10.5px]">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{
              backgroundColor: langColor,
              boxShadow: `0 0 8px ${langColor}99`,
            }}
          />
          <span className="font-medium text-zinc-200">{language}</span>
          <span className="text-zinc-600">· {lineCount} ln</span>
        </div>

        <div className="relative z-10 flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={wrapped}
            onClick={() => setWrapped((v) => !v)}
            title={wrapped ? "Desativar quebra de linha" : "Quebrar linhas longas"}
            className={`inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[10.5px] transition active:scale-[0.96] ${
              wrapped
                ? "border-white/20 bg-white/[0.08] text-zinc-100"
                : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-100"
            }`}
          >
            <WrapText className="h-3 w-3" />
            <span className="hidden sm:inline">Quebrar</span>
          </button>
          <CopyIconButton text={code} label="Copiar" compact />
        </div>
      </div>

      <pre
        className={`overflow-x-auto py-2.5 font-mono text-[12.5px] leading-[1.65] ${
          wrapped ? "whitespace-pre-wrap break-words" : "whitespace-pre"
        }`}
      >
        <code className="block">
          {tokenLines.map((tokens, lineIdx) => (
            <span
              key={lineIdx}
              style={
                animate && lineIdx < 20
                  ? ({ animationDelay: `${Math.min(lineIdx * 22, 420)}ms` } as React.CSSProperties)
                  : undefined
              }
              className={`flex px-3 transition-colors hover:bg-white/[0.045] ${
                animate && lineIdx < 20 ? "code-line-in" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className={`${gutterWidth} mr-3 shrink-0 select-none text-right text-[11px] leading-[1.85] text-zinc-600 tabular-nums`}
              >
                {lineIdx + 1}
              </span>
              <span className="min-w-0 flex-1">
                {tokens.length === 0 ? (
                  "\u00A0"
                ) : (
                  tokens.map((tok, tIdx) => (
                    <span key={tIdx} className={SYNTAX_CLASSES[tok.kind]}>
                      {tok.value}
                    </span>
                  ))
                )}
              </span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

export const ReportMarkdown: React.FC<{
  blocks: MarkdownBlock[];
  theme: PersonaTheme;
  animate?: boolean;
}> = ({ blocks, theme, animate = false }) => {
  const [r, g, b] = theme.particleColors.primary;

  const staggerStyle = (idx: number): React.CSSProperties | undefined =>
    animate
      ? ({ animationDelay: `${Math.min(idx * 55, 380)}ms` } as React.CSSProperties)
      : undefined;

  return (
    <div className="w-full space-y-2.5 text-[14.5px] leading-[1.65] text-zinc-200">
      {blocks.map((block, idx) => {
        const blockAnim = animate ? "report-block-in" : "";
        switch (block.type) {
          case "heading": {
            if (block.level === 1) {
              return (
                <h2
                  key={idx}
                  style={staggerStyle(idx)}
                  className={`${blockAnim} font-hud border-b border-white/[0.08] pb-1.5 pt-1 text-[17px] font-semibold tracking-[0.01em] text-zinc-50`}
                >
                  {renderInline(block.text)}
                </h2>
              );
            }
            if (block.level === 2) {
              return (
                <h3
                  key={idx}
                  style={staggerStyle(idx)}
                  className={`${blockAnim} font-hud pt-2 text-[15px] font-semibold tracking-[0.01em] text-zinc-50`}
                >
                  {renderInline(block.text)}
                </h3>
              );
            }
            return (
              <h4
                key={idx}
                style={staggerStyle(idx)}
                className={`${blockAnim} flex items-center gap-2 pt-2 text-[13.5px] font-semibold tracking-[0.01em] text-zinc-100`}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[2px] shrink-0 rounded-full"
                  style={{ backgroundColor: `rgb(${r}, ${g}, ${b})` }}
                />
                <span>{renderInline(block.text)}</span>
              </h4>
            );
          }
          case "hr":
            return <hr key={idx} style={staggerStyle(idx)} className={`${blockAnim} my-3 border-white/[0.08]`} />;
          case "code":
            return (
              <div key={idx} style={staggerStyle(idx)} className={blockAnim}>
                <CodeBlockCard language={block.language} code={block.code} animate={animate} />
              </div>
            );
          case "table":
            return (
              <div key={idx} style={staggerStyle(idx)} className={blockAnim}>
                <TableCard
                  headers={block.headers}
                  alignments={block.alignments}
                  rows={block.rows}
                />
              </div>
            );
          case "checklist":
            return (
              <div key={idx} style={staggerStyle(idx)} className={blockAnim}>
                <ChecklistGroup
                  items={block.items}
                  accentRgb={theme.particleColors.primary}
                />
              </div>
            );
          case "callout": {
            const meta = CALLOUT_META[block.calloutType];
            return (
              <aside
                key={idx}
                style={staggerStyle(idx)}
                className={`${blockAnim} my-2.5 rounded-xl border-l-2 ${meta.border} ${meta.bg} px-3.5 py-2.5 text-[13.5px]`}
              >
                <div className={`mb-1 flex items-center gap-1.5 text-[12px] font-semibold ${meta.titleColor}`}>
                  {meta.icon}
                  <span>{block.title || meta.label}</span>
                </div>
                <div className="space-y-1 text-zinc-200">
                  {block.lines.map((l, lIdx) => (
                    <p key={lIdx}>{renderInline(l)}</p>
                  ))}
                </div>
              </aside>
            );
          }
          case "blockquote":
            return (
              <blockquote
                key={idx}
                style={staggerStyle(idx)}
                className={`${blockAnim} my-2 border-l-2 border-white/20 pl-3.5 text-[14px] italic text-zinc-300`}
              >
                {block.lines.map((l, lIdx) => (
                  <p key={lIdx}>{renderInline(l)}</p>
                ))}
              </blockquote>
            );
          case "ul":
            return (
              <ul key={idx} style={staggerStyle(idx)} className={`${blockAnim} space-y-1.5 pl-1`}>
                {block.items.map((item, iIdx) => (
                  <li
                    key={iIdx}
                    className="flex items-start gap-2.5"
                    style={item.indent > 0 ? { paddingLeft: `${item.indent * 16}px` } : undefined}
                  >
                    {item.timeTag ? (
                      <span
                        className="mt-[2px] shrink-0 rounded-md border px-1.5 py-[1px] font-mono text-[11px] font-medium tabular-nums"
                        style={{
                          borderColor: `rgba(${r}, ${g}, ${b}, 0.35)`,
                          backgroundColor: `rgba(${r}, ${g}, ${b}, 0.1)`,
                          color: `rgb(${theme.particleColors.highlight[0]}, ${theme.particleColors.highlight[1]}, ${theme.particleColors.highlight[2]})`,
                        }}
                      >
                        {item.timeTag}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full"
                        style={{ backgroundColor: `rgba(${r}, ${g}, ${b}, 0.72)` }}
                      />
                    )}
                    <div className="min-w-0 flex-1">{renderInline(item.text)}</div>
                  </li>
                ))}
              </ul>
            );
          case "ol": {
            const isTimeline = block.items.every((it) => Boolean(it.timeTag));
            return (
              <ol
                key={idx}
                style={staggerStyle(idx)}
                className={`${blockAnim} ${isTimeline ? "relative space-y-2 pl-1" : "space-y-1.5 pl-1"}`}
              >
                {isTimeline && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-3 left-[27px] top-3 w-px bg-white/[0.08]"
                  />
                )}
                {block.items.map((item, iIdx) => (
                  <li key={iIdx} className="relative flex items-start gap-2.5">
                    {item.timeTag ? (
                      <span
                        className="relative z-10 mt-[2px] w-[48px] shrink-0 rounded-md border py-[1px] text-center font-mono text-[11px] font-medium tabular-nums"
                        style={{
                          borderColor: `rgba(${r}, ${g}, ${b}, 0.32)`,
                          backgroundColor: "rgba(9, 10, 16, 0.92)",
                          color: `rgb(${theme.particleColors.highlight[0]}, ${theme.particleColors.highlight[1]}, ${theme.particleColors.highlight[2]})`,
                        }}
                      >
                        {item.timeTag}
                      </span>
                    ) : (
                      <span className="mt-[2px] flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] font-mono text-[10.5px] font-medium text-zinc-300 tabular-nums">
                        {item.orderNumber ?? iIdx + 1}
                      </span>
                    )}
                    <div className="min-w-0 flex-1 pt-[1px]">{renderInline(item.text)}</div>
                  </li>
                ))}
              </ol>
            );
          }
          default:
            return (
              <p key={idx} style={staggerStyle(idx)} className={`${blockAnim} whitespace-pre-wrap`}>
                {block.lines.map((l, lIdx) => (
                  <React.Fragment key={lIdx}>
                    {lIdx > 0 && "\n"}
                    {renderInline(l)}
                  </React.Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
};
