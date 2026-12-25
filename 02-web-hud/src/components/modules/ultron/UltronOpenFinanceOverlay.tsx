import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, Download, Eye, EyeOff, RefreshCw, Search, X } from "lucide-react";
import {
  hudApi,
  type QuotasResponse,
  type TelegramStatusSnapshot,
  type WorkerTaskView,
} from "@/api/client";
import { extractErrorMessage } from "@/components/modules/ModuleShell";
import {
  DEMO_MONTHS,
  DEMO_SUBSCRIPTIONS,
  DEMO_TRANSACTIONS,
  type DemoTransaction,
  exportTransactionsCsv,
  type OpenFinanceTabId,
} from "@/components/modules/ultron/openFinanceMockData";
import {
  OpenFinanceAccountsTab,
  OpenFinanceCardsTab,
  OpenFinanceOverviewTab,
} from "@/components/modules/ultron/OpenFinanceOverviewTab";
import {
  OpenFinanceBudgetsTab,
  OpenFinanceLedgerTab,
  OpenFinanceSubscriptionsTab,
} from "@/components/modules/ultron/OpenFinanceLedgerTabs";
import {
  OpenFinanceInvestmentsTab,
  OpenFinanceRealFinOpsTab,
} from "@/components/modules/ultron/OpenFinanceWealthAndFinOpsTabs";
import {
  type OpenFinanceDemoState,
  OpenFinanceFullStateCard,
  OpenFinanceStateBanner,
} from "@/components/modules/ultron/OpenFinanceStateBanner";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import { useAuth } from "@/context/AuthContext";

interface UltronOpenFinanceOverlayProps {
  onClose: () => void;
  onQuotasRefresh?: () => void;
  onSendPromptToChat?: (prompt: string, opts?: { forceSensitive?: boolean }) => void;
}

const NAV_TABS: Array<{ id: OpenFinanceTabId; label: string; isReal?: boolean }> = [
  { id: "overview", label: "Visão geral" },
  { id: "accounts", label: "Contas" },
  { id: "cards", label: "Cartões" },
  { id: "ledger", label: "Extrato" },
  { id: "budgets", label: "Orçamentos" },
  { id: "subscriptions", label: "Assinaturas" },
  { id: "investments", label: "Investimentos" },
  { id: "finops", label: "FinOps IA", isReal: true },
];

const DEMO_STATES: Array<{ value: OpenFinanceDemoState; label: string }> = [
  { value: "normal", label: "Normal" },
  { value: "partial", label: "Parcial" },
  { value: "expired", label: "Expirado" },
  { value: "revoked", label: "Revogado" },
  { value: "empty", label: "Vazio" },
  { value: "error", label: "Erro" },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const UltronOpenFinanceOverlay: React.FC<UltronOpenFinanceOverlayProps> = ({
  onClose,
  onQuotasRefresh,
  onSendPromptToChat,
}) => {
  const { handleApiError } = useAuth();

  const [activeTab, setActiveTab] = useState<OpenFinanceTabId>("overview");
  const [closing, setClosing] = useState(false);
  const [hideValues, setHideValues] = useState(false);
  const [periodLabel, setPeriodLabel] = useState<(typeof DEMO_MONTHS)[number]>("Dez 2026");
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [ledgerSearchNonce, setLedgerSearchNonce] = useState(0);

  const [demoState, setDemoState] = useState<OpenFinanceDemoState>("normal");
  const [revokedBankIds, setRevokedBankIds] = useState<string[]>([]);
  const [transactions, setTransactions] = useState<DemoTransaction[]>(DEMO_TRANSACTIONS);
  const [selectedTxId, setSelectedTxId] = useState<string>(DEMO_TRANSACTIONS[1].id);
  const [cancelledSubIds, setCancelledSubIds] = useState<string[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const [quotasData, setQuotasData] = useState<QuotasResponse | null>(null);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatusSnapshot | null>(null);
  const [workerTasks, setWorkerTasks] = useState<WorkerTaskView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const navRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Partial<Record<OpenFinanceTabId, HTMLButtonElement | null>>>({});
  const [thumbStyle, setThumbStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const onQuotasRefreshRef = useRef(onQuotasRefresh);
  onQuotasRefreshRef.current = onQuotasRefresh;
  const closeTimerRef = useRef<number | null>(null);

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
        closeBtnRef.current?.focus();
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (prevFocusedRef.current && prevFocusedRef.current.isConnected) {
        prevFocusedRef.current.focus();
      }
    };
  }, []);

  const loadRealFinOps = useCallback(
    async (notifyParent = false) => {
      setLoading(true);
      setError(null);
      try {
        const [quotas, tg, tasks] = await Promise.all([
          hudApi.getQuotas(),
          hudApi.getTelegramStatus().catch(() => null),
          hudApi.listWorkerTasks().catch(() => []),
        ]);
        setQuotasData(quotas);
        setTelegramStatus(tg);
        setWorkerTasks(tasks);
        if (notifyParent) {
          onQuotasRefreshRef.current?.();
        }
      } catch (err) {
        handleApiError(err);
        setError(extractErrorMessage(err, "Erro ao carregar telemetria real de FinOps."));
      } finally {
        setLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    void loadRealFinOps(false);
  }, [loadRealFinOps]);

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

  useLayoutEffect(() => {
    function measureThumb() {
      const btn = tabBtnRefs.current[activeTab];
      const container = navRef.current;
      if (!btn || !container) return;
      setThumbStyle({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true,
      });
    }
    measureThumb();
    window.addEventListener("resize", measureThumb);
    return () => window.removeEventListener("resize", measureThumb);
  }, [activeTab]);

  function handleTabListKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const idx = NAV_TABS.findIndex((t) => t.id === activeTab);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % NAV_TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + NAV_TABS.length) % NAV_TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = NAV_TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const nextTab = NAV_TABS[nextIdx];
    setActiveTab(nextTab.id);
    tabBtnRefs.current[nextTab.id]?.focus();
  }

  const providers = quotasData?.providers || [];
  const primaryNode = quotasData?.nodes?.find((n) => n.online) || quotasData?.nodes?.[0] || null;
  const peakProvider = providers.reduce<(typeof providers)[number] | null>((best, curr) => {
    if (!best || (curr.utilizationRatio || 0) > (best.utilizationRatio || 0)) return curr;
    return best;
  }, null);
  const burnRatePct = Math.min(100, Math.round((peakProvider?.utilizationRatio || 0) * 100));
  const total429 = quotasData?.ledger24h?.total429 ?? 0;

  const potentialSavingsMonthly = DEMO_SUBSCRIPTIONS.filter(
    (s) => s.canCancelDemo && !cancelledSubIds.includes(s.id)
  ).reduce((acc, s) => acc + s.monthlyCost, 0);

  const openAlertsCount = DEMO_SUBSCRIPTIONS.filter(
    (s) => s.canCancelDemo && !cancelledSubIds.includes(s.id)
  ).length;

  const isRealView = activeTab === "finops";
  const isFullStateView =
    !isRealView && (demoState === "empty" || demoState === "revoked" || demoState === "error");

  function announce(msg: string) {
    setLiveAnnouncement(msg);
  }

  function handleTogglePrivacy() {
    setHideValues((prev) => {
      const next = !prev;
      announce(next ? "Valores ocultados." : "Valores exibidos.");
      return next;
    });
  }

  function handleAskUltron(prompt: string) {
    if (onSendPromptToChat) {
      onSendPromptToChat(prompt, { forceSensitive: true });
    } else {
      requestClose();
    }
  }

  function handleAddTag(txId: string, tag: string) {
    setTransactions((prev) =>
      prev.map((tx) =>
        tx.id === txId && !tx.tags.includes(tag) ? { ...tx, tags: [...tx.tags, tag] } : tx
      )
    );
  }

  function handleSync() {
    void loadRealFinOps(true);
    if (demoState === "error" || demoState === "partial") {
      setDemoState("normal");
    }
    const msg = "Atualizado: cotas reais sincronizadas e simulação Open Finance renovada.";
    setSyncNotice(msg);
    announce(msg);
    window.setTimeout(() => setSyncNotice(null), 3200);
  }

  function handleRevokeBank(bankId: string) {
    setRevokedBankIds((prev) => (prev.includes(bankId) ? prev : [...prev, bankId]));
    announce("Acesso da instituição revogado nesta simulação.");
  }

  function handleReconnectBank(bankId: string) {
    setRevokedBankIds((prev) => prev.filter((id) => id !== bankId));
    announce("Instituição reconectada nesta simulação.");
  }

  function handleToggleCancelSub(id: string) {
    setCancelledSubIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="U.L.T.R.O.N. Open Finance e FinOps"
      className={`fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#050507]/[0.97] text-zinc-100 ${
        closing ? "of-portal-exit" : "of-portal-enter"
      }`}
    >
      {/* Screen-reader live region */}
      <span role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </span>

      {/* Restrained obsidian atmosphere with whisper-thin crimson rim */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute inset-x-0 top-0 h-[36vh]"
          style={{
            background:
              "radial-gradient(ellipse 46% 52% at 50% -14%, rgba(225,29,72,0.09) 0%, rgba(136,19,55,0.03) 45%, transparent 78%)",
          }}
        />
        <div className="of-horizon-arc absolute left-1/2 top-[80%] aspect-square w-[190vw] min-w-[1200px] max-w-[2600px] rounded-full" />
      </div>

      {/* Solidified floating header so scrolled content never bleeds through nav pills */}
      <header className="relative z-20 shrink-0 border-b border-white/[0.05] bg-[#060608]/88 px-4 pt-3 pb-2.5 backdrop-blur-2xl sm:px-8 sm:pt-3.5 sm:pb-3">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-red-500/35 bg-red-500/10 shadow-[0_0_24px_rgba(239,68,68,0.28)]">
              <PersonaOrb persona="ULTRON" active seed={12} size="sm" />
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-display text-sm font-bold tracking-[0.12em] text-white">
                U.L.T.R.O.N
              </span>
              <span className="text-xs text-zinc-400">/ Open Finance</span>
              {isRealView ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10.5px] font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Dados reais
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-200/95">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400/90" />
                  Dados fictícios
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {searchOpen ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLedgerSearchNonce((n) => n + 1);
                  setActiveTab("ledger");
                }}
                className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3 backdrop-blur-md sm:h-8"
              >
                <Search className="h-3.5 w-3.5 text-zinc-400" />
                <input
                  autoFocus
                  type="text"
                  aria-label="Buscar transação ou tag"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  onBlur={() => {
                    if (!globalSearch.trim()) setSearchOpen(false);
                  }}
                  placeholder="Buscar lançamento..."
                  className="w-36 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-400 focus:outline-none sm:w-44"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Abrir busca"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-300 backdrop-blur-md transition hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:h-8 sm:w-8"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            )}

            <label className="hidden h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-200 backdrop-blur-md transition hover:border-white/25 sm:inline-flex">
              <Calendar className="h-3.5 w-3.5 text-zinc-400" />
              <select
                aria-label="Selecionar período"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value as (typeof DEMO_MONTHS)[number])}
                className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none"
              >
                {DEMO_MONTHS.map((m) => (
                  <option key={m} value={m} className="bg-[#0e0e14]">
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleTogglePrivacy}
              aria-pressed={hideValues}
              aria-label={hideValues ? "Mostrar valores" : "Ocultar valores"}
              title={hideValues ? "Mostrar valores" : "Ocultar valores"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-zinc-300 backdrop-blur-md transition hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:h-8 sm:w-8"
            >
              {hideValues ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={handleSync}
              disabled={loading}
              aria-label="Sincronizar dados"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-200 backdrop-blur-md transition hover:border-emerald-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 disabled:opacity-50 sm:h-8"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Sincronizar</span>
            </button>

            <button
              type="button"
              onClick={() => exportTransactionsCsv(transactions)}
              aria-label="Exportar CSV"
              className="hidden h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs text-zinc-200 backdrop-blur-md transition hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 md:inline-flex"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar</span>
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={requestClose}
              aria-label="Fechar Open Finance"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white backdrop-blur-md transition hover:border-red-400/55 hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 sm:h-8"
            >
              <X className="h-3.5 w-3.5" />
              <span>Fechar</span>
              <span className="hidden rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-200 sm:inline">
                Esc
              </span>
            </button>
          </div>
        </div>

        {/* Centered Floating Glass Tab Dock with WAI-ARIA Keyboard Support */}
        <div className="mx-auto mt-3 flex max-w-[1240px] items-center justify-center">
          <div className="max-w-full overflow-x-auto pb-0.5">
            <div
              ref={navRef}
              role="tablist"
              aria-label="Navegação Open Finance"
              onKeyDown={handleTabListKeyDown}
              className="relative inline-flex items-center gap-0.5 rounded-full border border-white/[0.08] bg-white/[0.025] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl"
            >
              {thumbStyle.ready && (
                <span
                  aria-hidden="true"
                  className="of-nav-thumb pointer-events-none absolute top-1 bottom-1 rounded-full border"
                  style={{
                    width: `${thumbStyle.width}px`,
                    transform: `translateX(${thumbStyle.left - 4}px)`,
                    borderColor: isRealView ? "rgba(52,211,153,0.38)" : "rgba(255,255,255,0.18)",
                    backgroundColor: isRealView ? "rgba(16,185,129,0.12)" : "rgba(255,255,255,0.09)",
                    boxShadow: isRealView
                      ? "0 0 18px rgba(16,185,129,0.18), inset 0 1px 0 rgba(255,255,255,0.12)"
                      : "inset 0 1px 0 rgba(255,255,255,0.16)",
                  }}
                />
              )}

              {NAV_TABS.map((tab) => {
                const active = activeTab === tab.id;
                const badgeCount = tab.id === "subscriptions" && openAlertsCount > 0 ? openAlertsCount : null;
                return (
                  <button
                    key={tab.id}
                    id={`of-tab-${tab.id}`}
                    ref={(el) => {
                      tabBtnRefs.current[tab.id] = el;
                    }}
                    type="button"
                    role="tab"
                    tabIndex={active ? 0 : -1}
                    aria-selected={active}
                    aria-controls={`of-panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative z-10 inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 ${
                      active ? "font-semibold text-white" : "font-medium text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {badgeCount !== null && (
                      <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400/20 px-1 font-mono text-[9.5px] font-semibold text-amber-300">
                        {badgeCount}
                      </span>
                    )}
                    {tab.isReal && (
                      <span className="font-mono text-[10px] text-emerald-300">{burnRatePct}%</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Open Scrollable Stage */}
      <main className="of-stage-rise relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pt-3 pb-10 sm:px-8">
        <div className="mx-auto max-w-[1240px] space-y-5">
          {syncNotice && (
            <div
              role="status"
              className="mx-auto max-w-xl rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-1.5 text-center text-xs text-emerald-200 backdrop-blur-md"
            >
              {syncNotice}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-red-400/35 bg-red-500/10 px-4 py-2.5 text-xs text-red-200 backdrop-blur-md"
            >
              {error}
            </div>
          )}

          {!isRealView && (
            <OpenFinanceStateBanner
              demoState={demoState}
              onRetryItau={() => {
                setDemoState("normal");
                announce("Itaú atualizado com sucesso.");
              }}
              onRestoreDemo={() => {
                setDemoState("normal");
                setRevokedBankIds([]);
                announce("Acesso de demonstração restaurado.");
              }}
              onClearRevokedLocal={() => {
                setDemoState("revoked");
                announce("Cópia local removida desta visualização.");
              }}
            />
          )}

          <div
            key={`${activeTab}-${isFullStateView ? demoState : "ok"}`}
            role="tabpanel"
            id={`of-panel-${activeTab}`}
            aria-labelledby={`of-tab-${activeTab}`}
            className="of-panel-enter"
          >
            {isFullStateView ? (
              <OpenFinanceFullStateCard
                demoState={demoState as "empty" | "revoked" | "error"}
                onRestoreDemo={() => {
                  setDemoState("normal");
                  setRevokedBankIds([]);
                  announce("Demonstração restaurada.");
                }}
                onRetryAll={handleSync}
                onOpenFinOps={() => setActiveTab("finops")}
              />
            ) : (
              <>
                {activeTab === "overview" && (
                  <OpenFinanceOverviewTab
                    hideValues={hideValues}
                    periodLabel={periodLabel}
                    burnRatePct={burnRatePct}
                    total429={total429}
                    potentialSavingsMonthly={potentialSavingsMonthly}
                    onNavigateTab={setActiveTab}
                    onSelectTransaction={setSelectedTxId}
                    onAskUltron={handleAskUltron}
                  />
                )}

                {activeTab === "accounts" && (
                  <OpenFinanceAccountsTab
                    hideValues={hideValues}
                    onSyncDemo={handleSync}
                    partialBankId={demoState === "partial" ? "itau" : null}
                    revokedBankIds={revokedBankIds}
                    onRevokeBank={handleRevokeBank}
                    onReconnectBank={handleReconnectBank}
                  />
                )}

                {activeTab === "cards" && <OpenFinanceCardsTab hideValues={hideValues} />}

                {activeTab === "ledger" && (
                  <OpenFinanceLedgerTab
                    key={`ledger-${ledgerSearchNonce}`}
                    transactions={transactions}
                    selectedTxId={selectedTxId}
                    onSelectTx={setSelectedTxId}
                    globalSearch={globalSearch}
                    hideValues={hideValues}
                    onAskUltron={handleAskUltron}
                    onAddTag={handleAddTag}
                  />
                )}

                {activeTab === "budgets" && <OpenFinanceBudgetsTab hideValues={hideValues} />}

                {activeTab === "subscriptions" && (
                  <OpenFinanceSubscriptionsTab
                    subscriptions={DEMO_SUBSCRIPTIONS}
                    cancelledIds={cancelledSubIds}
                    onToggleCancel={handleToggleCancelSub}
                    hideValues={hideValues}
                    onAskUltron={handleAskUltron}
                  />
                )}

                {activeTab === "investments" && <OpenFinanceInvestmentsTab hideValues={hideValues} />}

                {activeTab === "finops" && (
                  <OpenFinanceRealFinOpsTab
                    quotasData={quotasData}
                    telegramStatus={telegramStatus}
                    workerTasks={workerTasks}
                    loading={loading}
                  />
                )}
              </>
            )}
          </div>

          {/* Quiet ambient footer + demo lifecycle state preview selector */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  quotasData?.localOnline ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {primaryNode ? `${primaryNode.nodeName} em ${primaryNode.state}` : "PC local offline"}
            </span>

            <div className="flex flex-wrap items-center gap-4">
              {!isRealView && (
                <label className="inline-flex items-center gap-1.5">
                  <span className="text-zinc-400">Simular estado:</span>
                  <select
                    aria-label="Simular estado Open Finance"
                    value={demoState}
                    onChange={(e) => {
                      const next = e.target.value as OpenFinanceDemoState;
                      setDemoState(next);
                      announce(`Estado alterado para ${next}.`);
                    }}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-200 focus:border-white/30 focus:outline-none"
                  >
                    {DEMO_STATES.map((st) => (
                      <option key={st.value} value={st.value} className="bg-[#0e0e14]">
                        {st.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <span>Custo extra em APIs de IA: R$ 0,00</span>
            </div>
          </footer>
        </div>
      </main>
    </div>
  );
};
