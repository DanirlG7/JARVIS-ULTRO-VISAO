import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  Check,
  ChevronDown,
  Code2,
  Coins,
  Database,
  FileText,
  ListChecks,
  Minimize2,
  Slash,
  X,
} from "lucide-react";
import type { ComplexityLevel } from "@/api/client";
import { usePersona } from "@/context/PersonaThemeContext";

export interface PromptCommand {
  id: string;
  label: string;
  description: string;
  prefix: string;
  icon: React.ReactNode;
}

export interface PromptAttachment {
  id: string;
  name: string;
  size: number;
  isImage: boolean;
  previewUrl?: string;
  textContent?: string;
}

export const PROMPT_COMMANDS: PromptCommand[] = [
  {
    id: "resumo",
    label: "resumo",
    description: "Resumo do dia, pendências e prioridades",
    prefix: "Faça um resumo objetivo do dia com prioridades:",
    icon: <AlignLeft className="h-3.5 w-3.5" />,
  },
  {
    id: "codigo",
    label: "codigo",
    description: "Analisar código, erro ou stack trace",
    prefix: "Analise este código/erro e aponte a correção:",
    icon: <Code2 className="h-3.5 w-3.5" />,
  },
  {
    id: "finops",
    label: "finops",
    description: "Auditar cotas, burn rate e uso de APIs",
    prefix: "Audite o consumo FinOps e cotas atuais:",
    icon: <Coins className="h-3.5 w-3.5" />,
  },
  {
    id: "obsidian",
    label: "obsidian",
    description: "Consultar notas e contexto no Obsidian",
    prefix: "Busque no Obsidian e responda com base nas notas:",
    icon: <Database className="h-3.5 w-3.5" />,
  },
  {
    id: "plano",
    label: "plano",
    description: "Estruturar plano em etapas executáveis",
    prefix: "Monte um plano passo a passo para:",
    icon: <ListChecks className="h-3.5 w-3.5" />,
  },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function MatchedLabel({ label, query }: { label: string; query: string }) {
  const start = query ? label.toLowerCase().indexOf(query) : -1;
  if (start < 0) return <>/{label}</>;
  const end = start + query.length;
  return (
    <>
      /{label.slice(0, start)}
      <span className="font-semibold text-white">{label.slice(start, end)}</span>
      {label.slice(end)}
    </>
  );
}

export const SlashCommandMenu: React.FC<{
  id: string;
  commands: PromptCommand[];
  query: string;
  activeIndex: number;
  onHover: (idx: number) => void;
  onSelect: (cmd: PromptCommand) => void;
}> = ({ id, commands, query, activeIndex, onHover, onSelect }) => (
  <div className="absolute inset-x-0 bottom-full z-30 mb-2 rounded-2xl border border-white/15 bg-[#0e0e14]/95 p-1.5 shadow-2xl backdrop-blur-xl">
    <div id={id} role="listbox" aria-label="Comandos rápidos">
      {commands.map((cmd, idx) => {
        const active = idx === activeIndex;
        return (
          <div
            key={cmd.id}
            id={`${id}-${cmd.id}`}
            role="option"
            aria-selected={active}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onPointerMove={() => onHover(idx)}
            onClick={() => onSelect(cmd)}
            className={`flex h-9 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-xs transition ${
              active ? "bg-white/10 text-white" : "text-neutral-300"
            }`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/5 text-neutral-300">
              {cmd.icon ?? <Slash className="h-3.5 w-3.5" />}
            </span>
            <span className="font-mono shrink-0 text-[12px]">
              <MatchedLabel label={cmd.label} query={query} />
            </span>
            <span className="min-w-0 truncate text-[11px] text-neutral-400">
              {cmd.description}
            </span>
          </div>
        );
      })}
    </div>
    <div className="mt-1 flex items-center gap-3 border-t border-white/10 px-2.5 pt-1.5 pb-0.5 font-mono text-[10px] text-neutral-500">
      <span>↑ ↓ navegar</span>
      <span>↵ selecionar</span>
      <span>esc fechar</span>
    </div>
  </div>
);

export const CommandPill: React.FC<{
  command: PromptCommand;
  onRemove: () => void;
}> = ({ command, onRemove }) => {
  const { theme } = usePersona();
  return (
    <li
      className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 font-mono text-[11.5px] ${theme.accentPill}`}
    >
      <span className="opacity-70">/</span>
      <span>{command.label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remover comando ${command.label}`}
        className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-white/15"
      >
        <X className="h-3 w-3" />
      </button>
    </li>
  );
};

export const AttachmentChip: React.FC<{
  attachment: PromptAttachment;
  onRemove: () => void;
}> = ({ attachment, onRemove }) => (
  <li className="flex h-9 max-w-[190px] items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] py-1 pr-1.5 pl-1">
    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10 text-neutral-300">
      {attachment.previewUrl ? (
        <img src={attachment.previewUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <FileText className="h-3.5 w-3.5" />
      )}
    </span>
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate text-[11px] text-neutral-100">{attachment.name}</span>
      <span className="font-mono block text-[9.5px] text-neutral-400 tabular-nums">
        {formatSize(attachment.size)}
      </span>
    </span>
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remover ${attachment.name}`}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white"
    >
      <X className="h-3 w-3" />
    </button>
  </li>
);

const LEVEL_MAP: Record<ComplexityLevel, number> = {
  LOW: 0,
  NORMAL: 1,
  MEDIUM: 2,
  CRITICAL: 3,
};

export const EffortBars: React.FC<{ complexity: ComplexityLevel }> = ({ complexity }) => {
  const { theme } = usePersona();
  const [r, g, b] = theme.particleColors.primary;
  const activeLevel = LEVEL_MAP[complexity] ?? 1;
  return (
    <span aria-hidden="true" className="inline-flex h-3 items-end gap-[2px]">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[2.5px] rounded-[1px] transition-colors duration-200"
          style={{
            height: `${((i + 1) / 4) * 100}%`,
            backgroundColor: i <= activeLevel ? `rgb(${r}, ${g}, ${b})` : "rgba(255,255,255,0.18)",
          }}
        />
      ))}
    </span>
  );
};

export const ComplexitySelect: React.FC<{
  value: ComplexityLevel;
  options: ReadonlyArray<{ value: ComplexityLevel; label: string }>;
  onChange: (value: ComplexityLevel) => void;
}> = ({ value, options, onChange }) => {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((opt) => opt.value === value)
    )
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const currentIdx = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const selected = options[currentIdx];

  function toggleMenu() {
    if (!open) setHighlightedIdx(currentIdx);
    setOpen((prev) => !prev);
  }

  function pickOption(next: ComplexityLevel) {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setHighlightedIdx((currentIdx + 1) % options.length);
        setOpen(true);
      } else {
        setHighlightedIdx((prev) => (prev + 1) % options.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setHighlightedIdx((currentIdx - 1 + options.length) % options.length);
        setOpen(true);
      } else {
        setHighlightedIdx((prev) => (prev - 1 + options.length) % options.length);
      }
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      const target = options[highlightedIdx];
      if (target) pickOption(target.value);
    }
  }

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Nível de complexidade"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        aria-activedescendant={
          open && options[highlightedIdx]
            ? `${panelId}-opt-${options[highlightedIdx].value}`
            : undefined
        }
        onClick={toggleMenu}
        onKeyDown={handleTriggerKeyDown}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[11.5px] leading-none text-neutral-300 transition hover:border-white/20 hover:text-neutral-100 sm:gap-2 sm:px-3"
      >
        <EffortBars complexity={value} />
        <span className="whitespace-nowrap">{selected?.label ?? value}</span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3 w-3 shrink-0 text-neutral-400 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          id={panelId}
          role="listbox"
          aria-label="Níveis de complexidade"
          className="absolute bottom-full left-0 z-30 mb-2 min-w-[180px] rounded-2xl border border-white/15 bg-[#0e0e14]/95 p-1.5 text-xs shadow-2xl backdrop-blur-xl"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIdx;
            return (
              <li
                key={opt.value}
                id={`${panelId}-opt-${opt.value}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onPointerMove={() => setHighlightedIdx(idx)}
                onClick={() => pickOption(opt.value)}
                className={`flex h-8 cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 text-[11.5px] leading-none transition ${
                  isHighlighted
                    ? "bg-white/10 text-white"
                    : isSelected
                    ? "text-white"
                    : "text-neutral-300"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <EffortBars complexity={opt.value} />
                  <span className="whitespace-nowrap">{opt.label}</span>
                </span>
                {isSelected && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-neutral-300" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export const ContextMeterPill: React.FC<{
  tokensUsed: number;
  limit?: number;
  compactAt?: number;
  canCompress?: boolean;
  compressing?: boolean;
  onCompress?: () => void;
}> = ({
  tokensUsed,
  limit = 200_000,
  compactAt = 0.8,
  canCompress = false,
  compressing = false,
  onCompress,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const { theme } = usePersona();
  const [pr, pg, pb] = theme.particleColors.primary;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const { share, systemTokens, msgTokens, freeTokens } = useMemo(() => {
    const sys = 3100;
    const msg = Math.max(0, tokensUsed);
    const total = sys + msg;
    return {
      share: Math.min(1, total / limit),
      systemTokens: sys,
      msgTokens: msg,
      freeTokens: Math.max(0, limit - total),
    };
  }, [tokensUsed, limit]);

  const r = 6;
  const circ = 2 * Math.PI * r;
  const pct = Math.round(share * 100);
  const formatK = (t: number) =>
    t >= 1000 ? `${(t / 1000).toFixed(t >= 10_000 ? 0 : 1)}k` : `${t}`;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={`Contexto em ${pct}%`}
        title="Uso da janela de contexto"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 font-mono text-[11px] leading-none transition hover:border-white/25 ${
          share >= compactAt ? "text-amber-300" : "text-neutral-300"
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 -rotate-90" aria-hidden="true">
          <circle cx="8" cy="8" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
          <circle
            cx="8"
            cy="8"
            r={r}
            fill="none"
            stroke={share >= compactAt ? "#f59e0b" : `rgb(${pr}, ${pg}, ${pb})`}
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - share)}
          />
        </svg>
        <span className="tabular-nums">{pct}%</span>
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 bottom-full z-30 mb-2 w-64 rounded-2xl border border-white/15 bg-[#0e0e14]/95 p-3 text-xs shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-hud text-[11px] font-bold uppercase tracking-wider text-neutral-200">
              Janela de Contexto
            </span>
            <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
              {formatK(systemTokens + msgTokens)} / {formatK(limit)}
            </span>
          </div>

          <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                background: `linear-gradient(90deg, rgb(${pr}, ${pg}, ${pb}), #38bdf8)`,
              }}
            />
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-amber-400/80"
              style={{ left: `${compactAt * 100}%` }}
            />
          </div>
          <p className="mt-1 text-right font-mono text-[10px] text-neutral-500">
            Teto ideal {Math.round(compactAt * 100)}%
          </p>

          <ul className="mt-2 space-y-1 font-mono text-[11px]">
            <li className="flex items-center justify-between text-neutral-400">
              <span>Sistema</span>
              <span>{formatK(systemTokens)}</span>
            </li>
            <li className="flex items-center justify-between text-neutral-200">
              <span>Mensagens</span>
              <span>{formatK(msgTokens)}</span>
            </li>
            <li className="flex items-center justify-between text-neutral-500">
              <span>Livre</span>
              <span>{formatK(freeTokens)}</span>
            </li>
          </ul>

          {canCompress && onCompress && (
            <button
              type="button"
              disabled={compressing}
              onClick={() => {
                setOpen(false);
                onCompress();
              }}
              className="mt-2.5 flex h-7 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 font-hud text-[11px] font-semibold text-neutral-200 transition hover:border-white/30 hover:bg-white/10 disabled:opacity-50"
            >
              <Minimize2 className="h-3 w-3" />
              <span>{compressing ? "Comprimindo..." : "Comprimir memória"}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
