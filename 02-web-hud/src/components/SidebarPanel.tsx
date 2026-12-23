import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  History,
  Lock,
  Minimize2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { ConversationSummary, QuotasResponse } from "@/api/client";
import { QuotaReactorCard } from "@/components/sidebar/QuotaReactorCard";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

const PERSONA_ORDER: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];
const FILTER_OPTIONS: ReadonlyArray<"ALL" | PersonaMode> = ["ALL", ...PERSONA_ORDER];
const PERSONA_FILTER_LABELS: Record<PersonaMode, string> = {
  JARVIS: "Jarvis",
  ULTRON: "Ultron",
  VISAO: "Visão",
};
const DATE_GROUP_ORDER = ["Hoje", "Ontem", "Últimos 7 dias", "Anteriores"] as const;
type DateGroupLabel = (typeof DATE_GROUP_ORDER)[number];

interface SidebarPanelProps {
  open: boolean;
  onClose: () => void;
  conversations: ConversationSummary[];
  activeConversationId: number | null;
  loadingConversations: boolean;
  onRefreshConversations?: () => void;
  onNewConversation: () => void;
  onSelectConversation: (conv: ConversationSummary) => void;
  onCompressConversation?: () => void;
  compressing?: boolean;
  quotas: QuotasResponse | null;
  loadingQuotas: boolean;
  onRefreshQuotas: () => void;
  username: string;
}

function getDateGroup(iso: string, now: Date): DateGroupLabel {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Anteriores";

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.floor((startOfToday - startOfDate) / 86_400_000);

  if (diffDays <= 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  if (diffDays <= 7) return "Últimos 7 dias";
  return "Anteriores";
}

function formatConvTime(iso: string, group: DateGroupLabel): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (group === "Hoje" || group === "Ontem") {
    return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query);
  if (idx < 0) return text;
  const end = idx + query.length;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-white/20 px-0.5 text-white">{text.slice(idx, end)}</mark>
      {text.slice(end)}
    </>
  );
}

function updateRowSpotlight(e: React.PointerEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const mx = (((e.clientX - rect.left) / rect.width) * 100).toFixed(1);
  const my = (((e.clientY - rect.top) / rect.height) * 100).toFixed(1);
  e.currentTarget.style.setProperty("--mx", `${mx}%`);
  e.currentTarget.style.setProperty("--my", `${my}%`);
}

export const SidebarPanel: React.FC<SidebarPanelProps> = ({
  open,
  onClose,
  conversations,
  activeConversationId,
  loadingConversations,
  onRefreshConversations,
  onNewConversation,
  onSelectConversation,
  onCompressConversation,
  compressing = false,
  quotas,
  loadingQuotas,
  onRefreshQuotas,
  username,
}) => {
  const { theme, allThemes } = usePersona();
  const [search, setSearch] = useState("");
  const [personaFilter, setPersonaFilter] = useState<"ALL" | PersonaMode>("ALL");
  const [onlySensitive, setOnlySensitive] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Partial<Record<DateGroupLabel, boolean>>>({});
  const [focusedConvIdx, setFocusedConvIdx] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && window.innerWidth < 1024) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const query = search.trim().toLowerCase();
  const hasFilters = Boolean(query) || personaFilter !== "ALL" || onlySensitive;

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (personaFilter !== "ALL" && conv.persona !== personaFilter) return false;
      if (onlySensitive && !conv.containsSensitive) return false;
      if (!query) return true;
      const title = (conv.title || "Conversa sem título").toLowerCase();
      const idText = `#${conv.id}`;
      const personaName = (allThemes[conv.persona as PersonaMode]?.shortName || conv.persona).toLowerCase();
      const personaLabel = (PERSONA_FILTER_LABELS[conv.persona as PersonaMode] || "").toLowerCase();
      return (
        title.includes(query) ||
        idText.includes(query) ||
        personaName.includes(query) ||
        personaLabel.includes(query)
      );
    });
  }, [conversations, personaFilter, onlySensitive, query, allThemes]);

  const groupedConversations = useMemo(() => {
    const now = new Date();
    const buckets = new Map<
      DateGroupLabel,
      Array<{ conv: ConversationSummary; timeLabel: string; flatIndex: number }>
    >();
    for (const label of DATE_GROUP_ORDER) buckets.set(label, []);

    filteredConversations.forEach((conv, flatIndex) => {
      const group = getDateGroup(conv.createdAt, now);
      buckets.get(group)!.push({
        conv,
        timeLabel: formatConvTime(conv.createdAt, group),
        flatIndex,
      });
    });

    return DATE_GROUP_ORDER.map((label) => ({
      label,
      items: buckets.get(label)!,
    })).filter((section) => section.items.length > 0);
  }, [filteredConversations]);

  const visibleConversations = useMemo(
    () =>
      groupedConversations.flatMap((section) =>
        collapsedGroups[section.label] ? [] : section.items.map((item) => item.conv)
      ),
    [groupedConversations, collapsedGroups]
  );

  function clearFilters() {
    setSearch("");
    setPersonaFilter("ALL");
    setOnlySensitive(false);
    setFocusedConvIdx(-1);
    searchInputRef.current?.focus();
  }

  function handleNewClick() {
    onNewConversation();
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      onClose();
    }
  }

  function toggleGroup(label: DateGroupLabel) {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
    setFocusedConvIdx(-1);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && search) {
      e.stopPropagation();
      setSearch("");
      setFocusedConvIdx(-1);
      return;
    }
    if (visibleConversations.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusedConvIdx((prev) => (prev + 1) % visibleConversations.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusedConvIdx((prev) =>
        prev <= 0 ? visibleConversations.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" && focusedConvIdx >= 0) {
      e.preventDefault();
      const target = visibleConversations[focusedConvIdx];
      if (target) onSelectConversation(target);
    }
  }

  if (!open) {
    return null;
  }

  const [pr, pg, pb] = theme.particleColors.primary;
  const activeFilterIdx = Math.max(0, FILTER_OPTIONS.indexOf(personaFilter));
  const thumbRgb =
    personaFilter === "ALL"
      ? [255, 255, 255]
      : allThemes[personaFilter].particleColors.primary;

  return (
    <>
      {/* Backdrop em telas menores */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm lg:hidden"
      />

      <aside
        aria-label="Barra lateral de conversas e status"
        style={
          {
            "--persona-rgb": `${pr}, ${pg}, ${pb}`,
          } as React.CSSProperties
        }
        className="sidebar-slide-in fixed inset-y-0 left-0 z-40 flex w-[min(320px,calc(100vw-2rem))] shrink-0 flex-col overflow-hidden border-r border-white/10 bg-[#05050a]/95 backdrop-blur-2xl lg:static lg:z-20 lg:w-80"
      >
        {/* Aura ambiente superior conectada à cor da persona */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-45 transition-all duration-500"
          style={{
            background: `radial-gradient(ellipse 90% 70% at 30% 0%, rgba(${pr}, ${pg}, ${pb}, 0.28), transparent 72%)`,
          }}
        />
        {/* Feixe orbital sutil na borda direita */}
        <div
          aria-hidden="true"
          className="sidebar-edge-light pointer-events-none absolute right-0 top-0 h-44 w-px"
          style={{
            background: `linear-gradient(180deg, transparent, rgba(${pr}, ${pg}, ${pb}, 0.85), transparent)`,
          }}
        />

        {/* Cabeçalho */}
        <div className="relative flex items-center justify-between gap-2 border-b border-white/[0.08] px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-neutral-300" />
            <span className="truncate text-sm font-medium text-neutral-100">Conversas</span>
            <span
              className="rounded-full border px-2 py-0.5 font-mono text-[10px] tabular-nums text-neutral-200"
              style={{
                borderColor: `rgba(${pr}, ${pg}, ${pb}, 0.35)`,
                backgroundColor: `rgba(${pr}, ${pg}, ${pb}, 0.12)`,
              }}
            >
              {hasFilters
                ? `${filteredConversations.length}/${conversations.length}`
                : conversations.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {onRefreshConversations && (
              <button
                type="button"
                onClick={onRefreshConversations}
                disabled={loadingConversations}
                aria-label="Atualizar conversas"
                title="Atualizar histórico"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingConversations ? "animate-spin" : ""}`} />
              </button>
            )}
            <button
              type="button"
              onClick={handleNewClick}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 text-xs font-medium text-neutral-100 transition hover:border-white/30 hover:bg-white/10"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar barra lateral"
              title="Fechar barra lateral"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Busca e seletor deslizante de persona */}
        <div className="relative space-y-2 border-b border-white/[0.08] px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setFocusedConvIdx(-1);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar título ou #id..."
                aria-label="Buscar conversas"
                className="h-8 w-full rounded-xl border border-white/10 bg-white/[0.03] pl-8 pr-7 text-xs text-neutral-100 placeholder-neutral-500 transition focus:border-white/25 focus:bg-white/[0.06] focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFocusedConvIdx(-1);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Limpar busca"
                  className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              aria-pressed={onlySensitive}
              aria-label="Filtrar conversas locais sensíveis"
              title="Mostrar apenas conversas locais (sensíveis)"
              onClick={() => {
                setOnlySensitive((prev) => !prev);
                setFocusedConvIdx(-1);
              }}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                onlySensitive
                  ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.28)]"
                  : "border-white/10 bg-white/[0.03] text-neutral-400 hover:border-white/20 hover:text-neutral-200"
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Trilho segmentado com thumb 3D deslizante */}
          <div
            role="group"
            aria-label="Filtrar por persona"
            className="relative grid grid-cols-4 rounded-full border border-white/10 bg-black/50 p-0.5"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0.5 left-0.5 top-0.5 w-[calc(25%-1px)] rounded-full border transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateX(${activeFilterIdx * 100}%)`,
                borderColor: `rgba(${thumbRgb[0]}, ${thumbRgb[1]}, ${thumbRgb[2]}, ${
                  personaFilter === "ALL" ? 0.28 : 0.55
                })`,
                backgroundColor: `rgba(${thumbRgb[0]}, ${thumbRgb[1]}, ${thumbRgb[2]}, ${
                  personaFilter === "ALL" ? 0.12 : 0.18
                })`,
                boxShadow: `0 0 12px rgba(${thumbRgb[0]}, ${thumbRgb[1]}, ${thumbRgb[2]}, ${
                  personaFilter === "ALL" ? 0.08 : 0.28
                })`,
              }}
            />
            <button
              type="button"
              aria-pressed={personaFilter === "ALL"}
              onClick={() => {
                setPersonaFilter("ALL");
                setFocusedConvIdx(-1);
              }}
              className={`relative z-10 inline-flex h-6 items-center justify-center rounded-full px-1 text-[11px] font-medium leading-none transition ${
                personaFilter === "ALL" ? "text-white" : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              Todas
            </button>
            {PERSONA_ORDER.map((mode) => {
              const pTheme = allThemes[mode];
              const active = personaFilter === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Filtrar por ${pTheme.shortName}`}
                  onClick={() => {
                    setPersonaFilter(active ? "ALL" : mode);
                    setFocusedConvIdx(-1);
                  }}
                  className={`relative z-10 inline-flex h-6 items-center justify-center gap-1 rounded-full px-1 text-[11px] font-medium leading-none transition ${
                    active ? "text-white" : "text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  <PersonaOrb persona={mode} active={active} seed={PERSONA_ORDER.indexOf(mode) + 1} />
                  <span className="truncate">{PERSONA_FILTER_LABELS[mode]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista interativa agrupada por data com seções recolhíveis */}
        <div className="relative min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
          {loadingConversations && conversations.length === 0 ? (
            <div aria-label="Carregando histórico" className="space-y-2 px-1.5 pt-1">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="animate-pulse rounded-xl border border-white/[0.05] bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="h-3 w-3/4 rounded bg-white/10" />
                  <div className="mt-2 h-2.5 w-1/3 rounded bg-white/[0.06]" />
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="mx-1 rounded-xl border border-dashed border-white/15 bg-white/[0.025] p-4 text-center">
              <Sparkles className="mx-auto mb-2 h-5 w-5 text-neutral-400" />
              <p className="text-xs font-medium text-neutral-200">Nenhuma conversa salva ainda</p>
              <p className="mt-1 text-[11px] text-neutral-400">
                Envie uma mensagem para iniciar a primeira sessão.
              </p>
              <button
                type="button"
                onClick={handleNewClick}
                className="mt-3 inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-3 text-[11px] font-medium text-neutral-100 transition hover:bg-white/10"
              >
                <Plus className="h-3 w-3" />
                Iniciar com {PERSONA_FILTER_LABELS[theme.mode]}
              </button>
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="mx-1 rounded-xl border border-dashed border-white/15 bg-white/[0.025] p-4 text-center">
              <p className="text-xs font-medium text-neutral-200">
                Nenhuma conversa corresponde ao filtro
              </p>
              <p className="mt-1 text-[11px] text-neutral-400">
                Ajuste a busca ou remova os filtros ativos.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2.5 inline-flex h-7 items-center rounded-full border border-white/15 bg-white/[0.06] px-3 text-[11px] font-medium text-neutral-100 transition hover:bg-white/10"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {groupedConversations.map((section) => {
                const isCollapsed = Boolean(collapsedGroups[section.label]);
                return (
                  <section key={section.label} aria-label={section.label}>
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroup(section.label)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left transition hover:bg-white/[0.04]"
                    >
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-400">
                        <ChevronRight
                          aria-hidden="true"
                          className={`h-3 w-3 transition-transform duration-150 ${
                            isCollapsed ? "" : "rotate-90"
                          }`}
                        />
                        {section.label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-neutral-500">
                        {section.items.length}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <ul className="mt-0.5 space-y-1">
                        {section.items.map(({ conv, timeLabel, flatIndex }) => {
                          const isSelected = conv.id === activeConversationId;
                          const isKeyboardFocus =
                            focusedConvIdx >= 0 &&
                            visibleConversations[focusedConvIdx]?.id === conv.id;
                          const personaInfo = allThemes[conv.persona as PersonaMode] || allThemes.JARVIS;
                          const [rr, rg, rb] = personaInfo.particleColors.primary;
                          const isCompressed = Boolean(conv.compressedSummary);
                          const displayTitle = conv.title || "Conversa sem título";
                          const idLabel = `#${conv.id}`;

                          return (
                            <li
                              key={conv.id}
                              className="sidebar-row-enter"
                              style={{ animationDelay: `${Math.min(flatIndex, 6) * 24}ms` }}
                            >
                              <div
                                data-active={isSelected ? "true" : "false"}
                                onPointerMove={updateRowSpotlight}
                                style={
                                  {
                                    "--row-rgb": `${rr}, ${rg}, ${rb}`,
                                    borderColor: isSelected
                                      ? `rgba(${rr}, ${rg}, ${rb}, 0.35)`
                                      : isKeyboardFocus
                                      ? "rgba(255,255,255,0.28)"
                                      : "transparent",
                                  } as React.CSSProperties
                                }
                                className={`sidebar-interactive-row group flex items-center rounded-xl border ${
                                  isSelected
                                    ? "bg-white/[0.075] text-white"
                                    : isKeyboardFocus
                                    ? "bg-white/[0.06] text-white"
                                    : "bg-transparent text-neutral-300 hover:border-white/[0.1] hover:bg-white/[0.035]"
                                }`}
                              >
                                {isSelected && (
                                  <span
                                    aria-hidden="true"
                                    className={`sidebar-active-rail absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full ${personaInfo.dotColor}`}
                                  />
                                )}

                                <button
                                  type="button"
                                  aria-current={isSelected ? "true" : undefined}
                                  onClick={() => onSelectConversation(conv)}
                                  className="relative z-10 flex min-w-0 flex-1 flex-col px-3 py-1.5 text-left"
                                >
                                  <div className="flex w-full items-center justify-between gap-2">
                                    <span
                                      className={`min-w-0 flex-1 truncate text-[12.5px] font-medium ${
                                        isSelected
                                          ? "text-white"
                                          : "text-neutral-200 group-hover:text-white"
                                      }`}
                                    >
                                      {highlightMatch(displayTitle, query)}
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1.5">
                                      {isCompressed && (
                                        <span title="Memória comprimida" className="inline-flex">
                                          <Minimize2
                                            aria-label="Memória comprimida"
                                            className="h-3 w-3 text-indigo-300/85"
                                          />
                                        </span>
                                      )}
                                      {conv.containsSensitive && (
                                        <span title="Conversa local (sensível)" className="inline-flex">
                                          <Lock
                                            aria-label="Conversa local sensível"
                                            className="h-3 w-3 text-emerald-400"
                                          />
                                        </span>
                                      )}
                                      {timeLabel && (
                                        <span className="font-mono text-[10px] tabular-nums text-neutral-400">
                                          {timeLabel}
                                        </span>
                                      )}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex w-full items-center justify-between gap-2 text-[11px] text-neutral-400">
                                    <span className="inline-flex min-w-0 items-center gap-1.5">
                                      <PersonaOrb
                                        persona={personaInfo.mode}
                                        active={isSelected}
                                        seed={conv.id}
                                        size={isSelected ? "sm" : "xs"}
                                      />
                                      <span className="truncate">{personaInfo.shortName}</span>
                                    </span>
                                    <span className="font-mono shrink-0 text-[10px] tabular-nums text-neutral-500">
                                      {highlightMatch(idLabel, query)}
                                    </span>
                                  </div>
                                </button>

                                {isSelected && onCompressConversation && (
                                  <button
                                    type="button"
                                    disabled={compressing}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onCompressConversation();
                                    }}
                                    aria-label="Comprimir memória desta conversa"
                                    title="Comprimir memória"
                                    className="relative z-10 mr-1.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/40 text-neutral-300 transition hover:border-white/25 hover:text-white disabled:opacity-40"
                                  >
                                    <Minimize2
                                      className={`h-3 w-3 ${compressing ? "animate-pulse" : ""}`}
                                    />
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>

        <QuotaReactorCard
          quotas={quotas}
          loadingQuotas={loadingQuotas}
          onRefreshQuotas={onRefreshQuotas}
          username={username}
        />
      </aside>
    </>
  );
};
