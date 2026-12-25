import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  History,
  Lock,
  SlidersHorizontal,
  Swords,
  X,
} from "lucide-react";
import {
  ApiError,
  type ComplexityLevel,
  type DebateResponse,
  hudApi,
  type OverrideItem,
} from "@/api/client";
import { parseMarkdownBlocks } from "@/components/chat/markdownParser";
import { ReportMarkdown } from "@/components/chat/ReportMarkdown";
import { extractErrorMessage } from "@/components/modules/ModuleShell";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import { useAuth } from "@/context/AuthContext";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

interface UltronDebateOverlayProps {
  onClose: () => void;
  onQuotasRefresh?: () => void;
  onSendPromptToChat?: (prompt: string, opts?: { forceSensitive?: boolean }) => void;
}

interface DebateHistoryEntry {
  id: string;
  idea: string;
  complexity: ComplexityLevel;
  sensitive: boolean;
  createdAt: string;
  response: DebateResponse;
}

const HISTORY_STORAGE_KEY = "ultron.debate.sessionHistory.v1";

const COMPLEXITY_OPTIONS: Array<{
  value: ComplexityLevel;
  label: string;
  hint: string;
}> = [
  { value: "LOW", label: "LOW", hint: "Ollama local se online" },
  { value: "NORMAL", label: "NORMAL", hint: "Pool gratuito" },
  { value: "MEDIUM", label: "MEDIUM", hint: "Pool gratuito · análise profunda" },
  { value: "CRITICAL", label: "CRITICAL", hint: "Revisão crítica / handoff manual" },
];

const STARTER_IDEAS: Array<{ label: string; text: string }> = [
  {
    label: "Backup & Tailscale",
    text: "Migrar backup diário para rclone crypt antes de ligar o Tailscale Serve?",
  },
  {
    label: "Banco & Cache",
    text: "Vale adicionar Redis agora ou otimizar índices e queries no Postgres 16 primeiro?",
  },
  {
    label: "Custo & Infra",
    text: "Rodar embeddings RAG só no PC local (RX 6600) ou manter fallback gratuito em nuvem?",
  },
  {
    label: "Refatoração",
    text: "Separar os módulos do HUD em micro-frontends ou manter monólito Vite com lazy chunks?",
  },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type ViewMode = "compare" | "A" | "B" | "S";

function loadSessionHistory(): DebateHistoryEntry[] {
  try {
    const raw = window.sessionStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export const UltronDebateOverlay: React.FC<UltronDebateOverlayProps> = ({
  onClose,
  onQuotasRefresh,
  onSendPromptToChat,
}) => {
  const { handleApiError } = useAuth();
  const { allThemes } = usePersona();

  const [closing, setClosing] = useState(false);
  const [idea, setIdea] = useState("");
  const [pastOverridesNote, setPastOverridesNote] = useState("");
  const [showOverridesPanel, setShowOverridesPanel] = useState(false);
  const [complexity, setComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitive, setSensitive] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DebateResponse | null>(null);
  const [lastIdea, setLastIdea] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("compare");
  const [copiedKey, setCopiedKey] = useState<"A" | "B" | "S" | "ALL" | null>(null);
  const [adoptedChoice, setAdoptedChoice] = useState<"A" | "B" | "IGNORED" | null>(null);

  const [overridesList, setOverridesList] = useState<OverrideItem[]>([]);
  const [overridesLoaded, setOverridesLoaded] = useState(false);
  const [customChoice, setCustomChoice] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<DebateHistoryEntry[]>(loadSessionHistory);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const ideaInputRef = useRef<HTMLTextAreaElement | null>(null);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const onQuotasRefreshRef = useRef(onQuotasRefresh);
  onQuotasRefreshRef.current = onQuotasRefresh;

  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 170);
  }, [closing, onClose]);

  useEffect(() => {
    prevFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
        (ideaInputRef.current ?? closeBtnRef.current)?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (prevFocusedRef.current && prevFocusedRef.current.isConnected) {
        prevFocusedRef.current.focus();
      }
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [requestClose]);

  const loadOverrides = useCallback(async () => {
    try {
      const items = await hudApi.listOverrides();
      setOverridesList(Array.isArray(items) ? items : []);
    } catch {
      // Silently keep empty list if backend is offline or unavailable
    } finally {
      setOverridesLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadOverrides();
  }, [loadOverrides]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 8)));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  async function executeDebate() {
    const trimmed = idea.trim();
    if (!trimmed || running) return;
    setError(null);
    setNotice(null);
    setAdoptedChoice(null);
    setRunning(true);
    try {
      const res = await hudApi.debate({
        idea: trimmed,
        pastOverrides: pastOverridesNote.trim() || null,
        complexity,
        sensitive,
      });
      setResult(res);
      setLastIdea(trimmed);
      setViewMode("compare");
      const entry: DebateHistoryEntry = {
        id: `${Date.now()}`,
        idea: trimmed,
        complexity,
        sensitive,
        createdAt: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        response: res,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 8));
      onQuotasRefreshRef.current?.();
    } catch (err) {
      handleApiError(err);
      if (err instanceof ApiError && err.status === 503 && sensitive) {
        setError(
          "Bloqueio fail-closed (503): debate sensível exige worker/Ollama local ativo (IDLE/WORK/ACTIVE). Nada foi enviado à nuvem externa."
        );
      } else {
        setError(extractErrorMessage(err, "Erro ao executar debate na Arena."));
      }
    } finally {
      setRunning(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void executeDebate();
  }

  async function handleIgnoreAndRecord() {
    if (!result || savingOverride) return;
    setSavingOverride(true);
    setError(null);
    try {
      const created = await hudApi.createOverride({
        topic: (lastIdea || idea.trim() || "Decisão debatida na Arena").slice(0, 200),
        jarvisAdvice: result.optionA,
        ultronWarning: result.optionB,
        userChoice: customChoice.trim() || "IGNORED - Decisão própria do operador",
      });
      setCustomChoice("");
      setAdoptedChoice("IGNORED");
      setOverridesList((prev) => [created, ...prev]);
      setNotice("Decisão ignorada registrada em user_overrides. U.L.T.R.O.N. cobrará na próxima auditoria.");
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao registrar override."));
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleCopy(key: "A" | "B" | "S" | "ALL", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError("Não foi possível copiar para a área de transferência.");
    }
  }

  function handleSendToChat(label: string, content: string) {
    const prompt = `Com base no debate da Arena sobre "${lastIdea || idea.trim()}", quero aprofundar e planejar a execução de **${label}**:\n\n${content}`;
    if (onSendPromptToChat) {
      onSendPromptToChat(prompt, { forceSensitive: sensitive });
    } else {
      requestClose();
    }
  }

  function handleRestoreHistory(entry: DebateHistoryEntry) {
    setIdea(entry.idea);
    setLastIdea(entry.idea);
    setComplexity(entry.complexity);
    setSensitive(entry.sensitive);
    setResult(entry.response);
    setAdoptedChoice(null);
    setViewMode("compare");
    setHistoryOpen(false);
    setError(null);
  }

  const parsedA = useMemo(() => (result ? parseMarkdownBlocks(result.optionA) : []), [result]);
  const parsedB = useMemo(() => (result ? parseMarkdownBlocks(result.optionB) : []), [result]);
  const parsedS = useMemo(() => (result ? parseMarkdownBlocks(result.synthesis) : []), [result]);

  const activeComplexityMeta =
    COMPLEXITY_OPTIONS.find((opt) => opt.value === complexity) ?? COMPLEXITY_OPTIONS[1];

  const columns: Array<{
    key: "A" | "B" | "S";
    persona: PersonaMode;
    eyebrow: string;
    title: string;
    subtitle: string;
    accentColor: string;
    text: string;
    blocks: ReturnType<typeof parseMarkdownBlocks>;
    badgeCls: string;
  }> = result
    ? [
        {
          key: "A",
          persona: "JARVIS",
          eyebrow: "Opção A",
          title: "J.A.R.V.I.S",
          subtitle: "Segura & prática",
          accentColor: "#60a5fa",
          text: result.optionA,
          blocks: parsedA,
          badgeCls: "border-blue-400/25 bg-blue-500/10 text-blue-200",
        },
        {
          key: "B",
          persona: "ULTRON",
          eyebrow: "Opção B",
          title: "U.L.T.R.O.N",
          subtitle: "Enxuta & crítica",
          accentColor: "#fb7185",
          text: result.optionB,
          blocks: parsedB,
          badgeCls: "border-rose-400/25 bg-rose-500/10 text-rose-200",
        },
        {
          key: "S",
          persona: "VISAO",
          eyebrow: "Síntese",
          title: "V.I.S.Ã.O",
          subtitle: "2 caminhos objetivos",
          accentColor: "#fbbf24",
          text: result.synthesis,
          blocks: parsedS,
          badgeCls: "border-amber-400/25 bg-amber-500/10 text-amber-200",
        },
      ]
    : [];

  const visibleColumns =
    viewMode === "compare" ? columns : columns.filter((col) => col.key === viewMode);

  const exportMarkdown = result
    ? `# Debate Multi-Agente — ${lastIdea}\n\n## Opção A · J.A.R.V.I.S (Segura & Prática)\n\n${result.optionA}\n\n## Opção B · U.L.T.R.O.N (Enxuta & Crítica)\n\n${result.optionB}\n\n## Síntese · V.I.S.Ã.O (2 Caminhos)\n\n${result.synthesis}\n`
    : "";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Arena de Debate Multi-Agente"
      className={`fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#050507]/[0.97] text-zinc-100 ${
        closing ? "of-portal-exit" : "of-portal-enter"
      }`}
    >
      {/* Subtle obsidian atmosphere */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-[36vh]"
          style={{
            background:
              "radial-gradient(ellipse 46% 52% at 50% -14%, rgba(225,29,72,0.09) 0%, rgba(136,19,55,0.03) 45%, transparent 78%)",
          }}
        />
        <div className="of-horizon-arc absolute left-1/2 top-[82%] aspect-square w-[190vw] min-w-[1200px] max-w-[2600px] rounded-full" />
      </div>

      {/* Solidified floating header */}
      <header className="relative z-20 shrink-0 border-b border-white/[0.05] bg-[#060608]/88 px-4 py-3 backdrop-blur-2xl sm:px-8">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-rose-500/35 bg-rose-500/10 shadow-[0_0_24px_rgba(225,29,72,0.24)]">
              <PersonaOrb persona="ULTRON" active={running} seed={7} size="sm" />
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-display text-sm font-bold tracking-[0.12em] text-white">
                U.L.T.R.O.N
              </span>
              <span className="text-xs text-zinc-400">/ Arena de Debate</span>
              {sensitive ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10.5px] font-medium text-emerald-300">
                  <Lock className="h-3 w-3" />
                  Somente local (ADR-011)
                </span>
              ) : (
                <span className="of-num inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-200">
                  Consome 3 chamadas · RPD
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen((v) => !v)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                  historyOpen
                    ? "border-white/25 bg-white/[0.1] text-white"
                    : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Histórico</span>
                <span className="of-num rounded-full bg-white/10 px-1.5 text-[10px] text-zinc-200">
                  {history.length}
                </span>
              </button>
            )}

            <button
              ref={closeBtnRef}
              type="button"
              onClick={requestClose}
              aria-label="Fechar Arena de Debate"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white backdrop-blur-md transition hover:border-rose-400/50 hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <X className="h-3.5 w-3.5" />
              <span>Fechar</span>
              <span className="hidden rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-200 sm:inline">
                Esc
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Scrollable Stage */}
      <main className="of-stage-rise relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pt-5 pb-10 sm:px-8">
        <div className="mx-auto max-w-[1280px] space-y-5">
          {/* History Drawer */}
          {historyOpen && history.length > 0 && (
            <section className="of-glass of-panel-enter rounded-2xl p-4">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-200">Debates desta sessão</span>
                <span className="text-zinc-400">Clique para restaurar</span>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                {history.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleRestoreHistory(h)}
                    className="flex flex-col gap-1 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 text-left transition hover:border-white/20 hover:bg-white/[0.05]"
                  >
                    <span className="line-clamp-2 text-xs font-medium text-zinc-100">{h.idea}</span>
                    <span className="of-num text-[10.5px] text-zinc-400">
                      {h.createdAt} · {h.complexity}
                      {h.sensitive ? " · Local" : ""} · {h.response.totalTokensIn + h.response.totalTokensOut} tok
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Editorial Intro + Visual 3-Stage Pipeline */}
          <section className="flex flex-col gap-5 px-1 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h1 className="text-2xl font-semibold tracking-[-0.025em] text-white sm:text-[30px] sm:leading-tight">
                Confronte uma decisão antes de executar
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400 sm:text-[13px]">
                Diferente do chat comum (1 chamada), a Arena encadeia os 3 agentes em sequência para expor riscos ocultos, cobrar decisões ignoradas do passado e devolver dois caminhos objetivos.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              {[
                { p: "JARVIS" as PersonaMode, label: "1 · Opção A", sub: "Segura", border: "border-blue-400/25" },
                { p: "ULTRON" as PersonaMode, label: "2 · Opção B", sub: "Crítica", border: "border-rose-400/25" },
                { p: "VISAO" as PersonaMode, label: "3 · Síntese", sub: "2 caminhos", border: "border-amber-400/25" },
              ].map((step, i) => (
                <React.Fragment key={step.p}>
                  <div
                    className={`flex items-center gap-2 rounded-2xl border bg-white/[0.025] px-3 py-2 transition ${
                      running
                        ? `${step.border} animate-pulse`
                        : result
                        ? `${step.border} opacity-100`
                        : "border-white/[0.07] opacity-85"
                    }`}
                  >
                    <PersonaOrb persona={step.p} active={running} seed={i + 3} size="sm" />
                    <div className="leading-tight">
                      <div className="text-[11px] font-semibold text-zinc-100">{step.label}</div>
                      <div className="text-[10.5px] text-zinc-400">{step.sub}</div>
                    </div>
                  </div>
                  {i < 2 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-zinc-600 sm:block" aria-hidden="true" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </section>

          {/* Smoked-Glass Composer Card */}
          <form onSubmit={handleFormSubmit} className="of-glass space-y-4 rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="arena-idea-input"
                className="text-xs font-medium text-zinc-300"
              >
                Ideia, arquitetura ou decisão para debater
              </label>
              <span className="of-num text-[11px] text-zinc-500">
                {idea.length.toLocaleString("pt-BR")} / 8.000
              </span>
            </div>

            <textarea
              ref={ideaInputRef}
              id="arena-idea-input"
              rows={3}
              required
              maxLength={8000}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void executeDebate();
                }
              }}
              placeholder="Ex.: Migrar backup diário para rclone crypt antes de ligar o Tailscale Serve?"
              className="w-full resize-none rounded-2xl border border-white/[0.08] bg-black/45 px-4 py-3 text-sm leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none focus:ring-2 focus:ring-white/10"
            />

            {/* Clickable Starter Chips (never auto-send) */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-zinc-500">Sugestões:</span>
              {STARTER_IDEAS.map((st) => (
                <button
                  key={st.label}
                  type="button"
                  onClick={() => setIdea(st.text)}
                  className="rounded-full border border-white/[0.08] bg-white/[0.025] px-3 py-1 text-[11px] text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-white"
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Clean Controls Bar */}
            <div className="flex flex-col gap-3 border-t border-white/[0.06] pt-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Segmented Complexity Picker */}
                <div
                  role="group"
                  aria-label="Complexidade do debate"
                  className="inline-flex rounded-full border border-white/[0.08] bg-black/50 p-0.5"
                >
                  {COMPLEXITY_OPTIONS.map((opt) => {
                    const active = complexity === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setComplexity(opt.value)}
                        title={opt.hint}
                        className={`rounded-full px-3 py-1 font-mono text-[10.5px] font-medium transition ${
                          active
                            ? "bg-white/14 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                            : "text-zinc-400 hover:text-zinc-100"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Sensitive / Local Toggle Pill */}
                <button
                  type="button"
                  aria-pressed={sensitive}
                  onClick={() => setSensitive((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                    sensitive
                      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                      : "border-white/[0.09] bg-white/[0.025] text-zinc-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  <Lock className={`h-3.5 w-3.5 ${sensitive ? "text-emerald-300" : "text-zinc-400"}`} />
                  <span>Somente local</span>
                </button>

                {/* Real Overrides Drawer Toggle */}
                <button
                  type="button"
                  aria-expanded={showOverridesPanel}
                  onClick={() => setShowOverridesPanel((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                    showOverridesPanel
                      ? "border-white/20 bg-white/[0.08] text-white"
                      : "border-white/[0.09] bg-white/[0.025] text-zinc-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Overrides</span>
                  {overridesLoaded && (
                    <span className="of-num rounded-full bg-white/10 px-1.5 text-[10px] text-zinc-200">
                      {overridesList.length}
                    </span>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 lg:justify-end">
                <span className="text-[11px] text-zinc-400">
                  {activeComplexityMeta.hint}
                </span>
                <button
                  type="submit"
                  disabled={running || !idea.trim()}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full bg-rose-600/90 px-5 text-xs font-semibold text-white shadow-[0_8px_24px_-8px_rgba(225,29,72,0.65)] transition hover:bg-rose-500 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Swords className={`h-3.5 w-3.5 ${running ? "animate-pulse" : ""}`} />
                  <span>{running ? "Executando 3 chamadas..." : "Iniciar Debate"}</span>
                </button>
              </div>
            </div>

            {/* Expandable Past Overrides Context Drawer */}
            {showOverridesPanel && (
              <div className="of-panel-enter space-y-3 rounded-2xl border border-white/[0.07] bg-black/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-zinc-200">Contexto de decisões ignoradas</span>
                  <span className="text-[11px] text-zinc-400">
                    Deixe vazio para carregar automaticamente de `user_overrides`
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={8000}
                  value={pastOverridesNote}
                  onChange={(e) => setPastOverridesNote(e.target.value)}
                  placeholder="Sobrescrever contexto de overrides anteriores (opcional)..."
                  className="w-full rounded-xl border border-white/[0.09] bg-black/50 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none"
                />
                {overridesList.length > 0 ? (
                  <div className="divide-y divide-white/[0.06] text-xs">
                    {overridesList.slice(0, 3).map((ov) => (
                      <div key={ov.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="truncate font-medium text-zinc-200">{ov.topic}</span>
                        <span className="text-[11px] text-zinc-400">
                          {ov.failedLater ? "Falhou depois · " : ""}
                          {ov.userChoice}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    Nenhum override registrado no banco ainda.
                  </p>
                )}
              </div>
            )}
          </form>

          {/* Notices / Errors */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-400/30 bg-rose-500/[0.08] px-4 py-3 text-xs text-rose-200 backdrop-blur-md"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
              <p>{error}</p>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] px-4 py-2.5 text-xs text-emerald-200 backdrop-blur-md"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              <p>{notice}</p>
            </div>
          )}

          {/* Running Shimmer Skeleton */}
          {running && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {[
                { label: "J.A.R.V.I.S formulando Opção A...", cls: "border-t-blue-400/50" },
                { label: "U.L.T.R.O.N criticando e propondo Opção B...", cls: "border-t-rose-400/50" },
                { label: "V.I.S.Ã.O sintetizando 2 caminhos...", cls: "border-t-amber-400/50" },
              ].map((sk) => (
                <div
                  key={sk.label}
                  className={`of-glass animate-pulse space-y-3 rounded-3xl border-t-2 p-6 ${sk.cls}`}
                >
                  <div className="text-xs font-medium text-zinc-300">{sk.label}</div>
                  <div className="h-3 w-3/4 rounded-full bg-white/[0.07]" />
                  <div className="h-3 w-full rounded-full bg-white/[0.05]" />
                  <div className="h-3 w-5/6 rounded-full bg-white/[0.05]" />
                  <div className="h-3 w-2/3 rounded-full bg-white/[0.04]" />
                </div>
              ))}
            </div>
          )}

          {/* Results Stage — 3 Spacious Side-by-Side Columns */}
          {result && !running && (
            <section className="of-panel-enter space-y-4">
              {/* Telemetry + View Switcher Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="of-num flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                  <span>
                    <strong className="font-semibold text-zinc-100">{result.callsCount}</strong> chamadas
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span>
                    <strong className="font-semibold text-zinc-100">
                      {(result.totalTokensIn + result.totalTokensOut).toLocaleString("pt-BR")}
                    </strong>{" "}
                    tokens ({result.totalTokensIn.toLocaleString("pt-BR")} in +{" "}
                    {result.totalTokensOut.toLocaleString("pt-BR")} out)
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="font-mono text-[11px] text-zinc-300">
                    {result.providersUsed.join(" · ")}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-full border border-white/[0.08] bg-black/50 p-0.5 text-[11px]">
                    {(
                      [
                        ["compare", "3 lados"],
                        ["A", "A"],
                        ["B", "B"],
                        ["S", "Síntese"],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setViewMode(val)}
                        className={`rounded-full px-3 py-1 font-medium transition ${
                          viewMode === val ? "bg-white/14 text-white" : "text-zinc-400 hover:text-zinc-100"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopy("ALL", exportMarkdown)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
                  >
                    {copiedKey === "ALL" ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === "ALL" ? "Copiado" : "Copiar tudo"}</span>
                  </button>
                </div>
              </div>

              {(result.burnRateAlert || result.warnings.length > 0) && (
                <div className="rounded-2xl border border-amber-400/25 bg-amber-500/[0.07] px-4 py-2.5 text-xs text-amber-200">
                  {result.warnings.length > 0
                    ? result.warnings.join(" · ")
                    : "Alerta de burn rate ativo: consumo próximo do teto seguro de 80%."}
                </div>
              )}

              <div
                className={`grid grid-cols-1 gap-4 ${
                  viewMode === "compare" ? "lg:grid-cols-3" : "mx-auto max-w-4xl"
                }`}
              >
                {visibleColumns.map((col) => {
                  const isAdopted = adoptedChoice === col.key;
                  return (
                    <article
                      key={col.key}
                      className={`of-glass flex flex-col rounded-3xl border-t-2 p-5 sm:p-6 transition ${
                        isAdopted ? "ring-1 ring-white/20" : ""
                      }`}
                      style={{ borderTopColor: col.accentColor }}
                    >
                      <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <PersonaOrb persona={col.persona} size="sm" seed={col.key === "A" ? 1 : col.key === "B" ? 2 : 3} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${col.badgeCls}`}>
                                {col.eyebrow}
                              </span>
                              <h2 className="truncate text-sm font-semibold text-white">{col.title}</h2>
                            </div>
                            <p className="mt-0.5 text-[11px] text-zinc-400">{col.subtitle}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={`Copiar ${col.eyebrow}`}
                          onClick={() => void handleCopy(col.key, col.text)}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/20 hover:text-white"
                        >
                          {copiedKey === col.key ? (
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="min-h-0 flex-1 overflow-x-auto text-[13.5px]">
                        <ReportMarkdown blocks={col.blocks} theme={allThemes[col.persona]} animate />
                      </div>

                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3.5">
                        {col.key !== "S" ? (
                          <button
                            type="button"
                            onClick={() => {
                              const picked: "A" | "B" = col.key === "A" ? "A" : "B";
                              setAdoptedChoice(picked);
                              setNotice(`Caminho ${col.eyebrow} (${col.title}) selecionado para execução.`);
                            }}
                            className={`rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition ${
                              isAdopted
                                ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
                                : "border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {isAdopted ? "Adotada" : `Adotar ${col.eyebrow}`}
                          </button>
                        ) : (
                          <span className="text-[11px] text-zinc-500">Resumo imparcial</span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleSendToChat(`${col.eyebrow} · ${col.title}`, col.text)}
                          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
                        >
                          <span>Levar pro chat</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Accountability / Override Recording Bar */}
              <div className="of-glass flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-medium text-zinc-200">
                    Vai ignorar as recomendações e seguir outro caminho?
                  </div>
                  <input
                    type="text"
                    value={customChoice}
                    onChange={(e) => setCustomChoice(e.target.value)}
                    placeholder="Justificativa opcional (salva em user_overrides para futuras auditorias)..."
                    className="w-full rounded-full border border-white/[0.09] bg-black/45 px-4 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleIgnoreAndRecord()}
                  disabled={savingOverride}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/12 px-4 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>{savingOverride ? "Registrando..." : "Ignorar e registrar"}</span>
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};
