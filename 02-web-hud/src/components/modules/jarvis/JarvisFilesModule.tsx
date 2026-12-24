import React, { useCallback, useEffect, useRef, useState } from "react";
import "@/components/modules/organizer/organizer.css";
import { Folder, X } from "lucide-react";
import {
  organizerApi,
  OrganizerGovernorError,
  OrganizerOfflineError,
  type OrganizerActionPayload,
  type OrganizerAppsResponse,
  type OrganizerConfig,
  type OrganizerDiskTelemetry,
  type OrganizerEnvAudit,
  type OrganizerHistoryBatch,
  type OrganizerPreviewResult,
  type OrganizerWatcherStatus,
  type OrganizerXrayResponse,
} from "@/api/organizer";
import { HoloCube } from "@/components/cockpit/HoloCube";
import { CircuitLoader } from "@/components/ui/CircuitLoader";
import {
  TAB_TITLES,
  formatBytes,
  type OrganizerTabId,
} from "@/components/modules/organizer/organizerHelpers";
import { OrganizerOverviewTab } from "@/components/modules/organizer/OrganizerOverviewTab";
import {
  OrganizerAppsTab,
  OrganizerCompareTab,
  OrganizerDiskTab,
  OrganizerDuplicatesTab,
  OrganizerExplorerTab,
  OrganizerHistoryTab,
  OrganizerJarvisBridgeTab,
  OrganizerWatcherTab,
} from "@/components/modules/organizer/OrganizerTabsSecondary";

interface JarvisFilesModuleProps {
  onClose: () => void;
}

interface BannerState {
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

interface ConfirmDialogState {
  title: string;
  description: string;
  action: () => Promise<void>;
}

const NAV_TABS: Array<{ id: OrganizerTabId; label: string }> = [
  { id: "overview", label: "Resumo" },
  { id: "compare", label: "Antes × Depois" },
  { id: "explorer", label: "Pastas" },
  { id: "dups", label: "Duplicados" },
  { id: "watcher", label: "Nuvem" },
  { id: "apps", label: "Apps" },
  { id: "disk", label: "Disco C:" },
  { id: "jarvis", label: "J.A.R.V.I.S." },
  { id: "history", label: "Historico" },
  { id: "all", label: "Tudo" },
];

export const JarvisFilesModule: React.FC<JarvisFilesModuleProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<OrganizerTabId>("overview");
  const [showRootsConfig, setShowRootsConfig] = useState(false);

  const [config, setConfig] = useState<OrganizerConfig | null>(null);
  const [preview, setPreview] = useState<OrganizerPreviewResult | null>(null);
  const [disk, setDisk] = useState<OrganizerDiskTelemetry | null>(null);
  const [xray, setXray] = useState<OrganizerXrayResponse | null>(null);
  const [apps, setApps] = useState<OrganizerAppsResponse | null>(null);
  const [envAudit, setEnvAudit] = useState<OrganizerEnvAudit | null>(null);
  const [watcher, setWatcher] = useState<OrganizerWatcherStatus | null>(null);
  const [history, setHistory] = useState<OrganizerHistoryBatch[]>([]);

  const [pathsInput, setPathsInput] = useState("");
  const [inPlaceOneDrive, setInPlaceOneDrive] = useState(true);
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [cloudMode, setCloudMode] = useState<"in_place" | "protect_skip">("in_place");

  const [simDedup, setSimDedup] = useState(false);
  const [catFilter, setCatFilter] = useState("");
  const [activeGroupName, setActiveGroupName] = useState<string | null>(null);

  const [offline, setOffline] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [confirmBox, setConfirmBox] = useState<ConfirmDialogState | null>(null);

  const xrayPollRef = useRef<number | null>(null);

  const selectedPaths = pathsInput
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  const buildPayload = useCallback(
    (overridePaths?: string[]): OrganizerActionPayload => ({
      paths: overridePaths ?? selectedPaths,
      in_place_onedrive: inPlaceOneDrive,
      cloud_mode: cloudMode,
      include_empty: includeEmpty,
    }),
    [selectedPaths, inPlaceOneDrive, cloudMode, includeEmpty],
  );

  const handleError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof OrganizerOfflineError) {
      setOffline(true);
      setBanner({ message: err.message, tone: "warning" });
      return;
    }
    if (err instanceof OrganizerGovernorError) {
      setBanner({ message: err.message, tone: "warning" });
      return;
    }
    setBanner({
      message: err instanceof Error ? err.message : fallback,
      tone: "error",
    });
  }, []);

  const runPreview = useCallback(
    async (silent = false, overridePaths?: string[]) => {
      const payload = buildPayload(overridePaths);
      if (payload.paths.length === 0) {
        if (!silent) {
          setShowRootsConfig(true);
          setBanner({
            message:
              "Informe ao menos uma pasta permitida (ALLOWED_ROOTS) antes de simular.",
            tone: "warning",
          });
        }
        return;
      }
      try {
        const res = await organizerApi.preview(payload);
        setPreview(res);
        setOffline(false);
        if (!silent) {
          setBanner({
            message: `Simulacao concluida: ${res.summary.organizable_count ?? 0} organizaveis, ${res.summary.duplicate_count ?? 0} duplicados SHA-256, ${res.summary.protected_count ?? 0} protegidos.`,
            tone: "success",
          });
        }
      } catch (err) {
        if (!silent) handleError(err, "Falha ao simular organizacao");
      }
    },
    [buildPayload, handleError],
  );

  const loadHistory = useCallback(async () => {
    try {
      const res = await organizerApi.getHistory(25);
      setHistory(res.batches || []);
    } catch {
      // Silencioso no bootstrap
    }
  }, []);

  const loadDisk = useCallback(async () => {
    try {
      const res = await organizerApi.getDisk();
      setDisk(res);
    } catch {
      // Silencioso no bootstrap
    }
  }, []);

  const loadApps = useCallback(async () => {
    try {
      const res = await organizerApi.getApps(200);
      setApps(res);
    } catch {
      // Silencioso no bootstrap
    }
  }, []);

  const loadEnvAndWatcher = useCallback(async () => {
    try {
      const [envRes, watcherRes] = await Promise.all([
        organizerApi.getEnvironment(),
        organizerApi.getWatcherStatus(),
      ]);
      setEnvAudit(envRes);
      setWatcher(watcherRes);
    } catch {
      // Silencioso no bootstrap
    }
  }, []);

  const startXrayPolling = useCallback(() => {
    if (xrayPollRef.current !== null) return;
    let polls = 0;
    xrayPollRef.current = window.setInterval(async () => {
      polls += 1;
      try {
        const cur = await organizerApi.getDiskXray();
        setXray(cur);
        if ((!cur.scanning || polls >= 80) && xrayPollRef.current !== null) {
          window.clearInterval(xrayPollRef.current);
          xrayPollRef.current = null;
        }
      } catch {
        if (xrayPollRef.current !== null) {
          window.clearInterval(xrayPollRef.current);
          xrayPollRef.current = null;
        }
      }
    }, 1500);
  }, []);

  const loadDiskXray = useCallback(
    async (autoStartIfEmpty = false) => {
      try {
        const data = await organizerApi.getDiskXray();
        setXray(data);
        if (autoStartIfEmpty && data.needs_scan && !data.scanning) {
          await organizerApi.scanDiskXray();
          const refreshed = await organizerApi.getDiskXray();
          setXray(refreshed);
          if (refreshed.scanning) startXrayPolling();
          return;
        }
        if (data.scanning) startXrayPolling();
      } catch {
        // Silencioso no bootstrap
      }
    },
    [startXrayPolling],
  );

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const cfg = await organizerApi.getConfig();
        if (!active) return;
        setConfig(cfg);
        setOffline(false);
        if (cfg.cloud_mode === "protect_skip" || cfg.cloud_mode === "in_place") {
          setCloudMode(cfg.cloud_mode);
        }
        setInPlaceOneDrive(Boolean(cfg.in_place_onedrive));
        const initialPaths = Array.isArray(cfg.allowed_roots) ? cfg.allowed_roots : [];
        if (initialPaths.length > 0) {
          setPathsInput(initialPaths.join(";"));
        }

        await Promise.all([
          loadDisk(),
          loadDiskXray(true),
          loadApps(),
          loadHistory(),
          loadEnvAndWatcher(),
        ]);

        if (active && initialPaths.length > 0) {
          await runPreview(true, initialPaths);
        }
      } catch (err) {
        if (!active) return;
        handleError(err, "Organizador local (127.0.0.1:8775) inacessivel.");
      } finally {
        if (active) setBootstrapping(false);
      }
    }
    void bootstrap();

    return () => {
      active = false;
      if (xrayPollRef.current !== null) {
        window.clearInterval(xrayPollRef.current);
        xrayPollRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function executeApply() {
    setBusy(true);
    try {
      const res = await organizerApi.apply(buildPayload());
      setBanner({
        message: `Lote ${res.batch_id} aplicado: ${res.moved_count} arquivo(s) movidos (${formatBytes(res.total_bytes_moved)}).`,
        tone: "success",
      });
      await Promise.all([loadHistory(), loadDisk(), runPreview(true)]);
    } catch (err) {
      handleError(err, "Falha ao aplicar movimentos");
    } finally {
      setBusy(false);
    }
  }

  async function executeUndo(batchId: string | null) {
    setBusy(true);
    try {
      const res = await organizerApi.undo(batchId);
      setBanner({
        message: `Rollback concluido (${res.batch_id || "nenhum"}): ${res.reverted_count} arquivo(s) restaurados.`,
        tone: "success",
      });
      await Promise.all([loadHistory(), loadDisk(), runPreview(true)]);
    } catch (err) {
      handleError(err, "Falha no rollback");
    } finally {
      setBusy(false);
    }
  }

  async function executeTrash(paths: string[]) {
    setBusy(true);
    try {
      const res = await organizerApi.trash(paths);
      setBanner({
        message: `Lixeira Segura: ${res.trashed_count} arquivo(s) movidos para a Lixeira.`,
        tone: "success",
      });
      await Promise.all([loadHistory(), loadDisk(), runPreview(true)]);
    } catch (err) {
      handleError(err, "Falha ao enviar para Lixeira");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleCloudMode() {
    const cur = envAudit?.cloud_mode || config?.cloud_mode || cloudMode;
    const next: "in_place" | "protect_skip" = cur === "in_place" ? "protect_skip" : "in_place";
    try {
      const res = await organizerApi.setCloudMode(next);
      setEnvAudit(res.env_audit);
      setCloudMode(next);
      setInPlaceOneDrive(next === "in_place");
      await runPreview(false);
    } catch (err) {
      handleError(err, "Falha ao alternar modo nuvem");
    }
  }

  async function handleToggleWatcher() {
    if (watcher?.running) {
      try {
        const res = await organizerApi.stopWatcher();
        setWatcher(res);
        setBanner({ message: "Vigia automatica pausada.", tone: "info" });
      } catch (err) {
        handleError(err, "Falha ao pausar vigia");
      }
      return;
    }

    setConfirmBox({
      title: "Confirmar Vigia Automatica 24/7",
      description: `Monitorar ${selectedPaths.length} raiz(es) permitida(s) e organizar novos arquivos estaveis com undo_log.jsonl? (Pausa automaticamente em GAMING/ECO)`,
      action: async () => {
        try {
          const res = await organizerApi.startWatcher(buildPayload());
          setWatcher(res);
          setBanner({
            message: "Vigia automatica ativada (pausa em GAMING/ECO).",
            tone: "success",
          });
        } catch (err) {
          handleError(err, "Falha ao ativar vigia");
        }
      },
    });
  }

  async function handleRunXrayScan() {
    try {
      await organizerApi.scanDiskXray();
      await loadDiskXray(false);
      setBanner({
        message: "Raio-X somente-leitura do Disco C:\\ iniciado em segundo plano.",
        tone: "success",
      });
    } catch (err) {
      handleError(err, "Falha ao iniciar Raio-X");
    }
  }

  const govState = (preview?.state || config?.state || "ACTIVE").toUpperCase();
  const govPaused = govState === "GAMING" || govState === "ECO" || govState === "UNKNOWN";
  const dupBadgeCount =
    (preview?.summary?.duplicate_count ?? 0) + (preview?.summary?.empty_count ?? 0);
  const appsNavCount = apps?.total_count ?? 0;
  const watcherRunning = Boolean(watcher?.running);
  const watcherGovPaused = watcher?.paused_by_governor;
  const showAll = activeTab === "all";

  return (
    <section
      aria-label="Organizador Inteligente de Arquivos"
      className="org-hud flex max-h-full w-full min-w-0 max-w-6xl flex-col overflow-hidden rounded-[18px] border border-[#23232b] bg-[#09090b]/95 p-3 shadow-[0_24px_80px_rgba(0,0,0,0.85)] backdrop-blur-xl"
    >
      <div className="shrink-0 space-y-2.5">
        {/* TOPBAR */}
        <header className="org-topbar">
          <div className="flex min-w-0 items-center gap-3">
            <HoloCube />
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-blue-400">
                — ORGANIZADOR DE ARQUIVOS // J.A.R.V.I.S.
              </div>
              <h2 className="font-display m-0 truncate text-[16px] font-bold tracking-wide">
                {TAB_TITLES[activeTab]}
              </h2>
              <p className="font-mono m-0 text-[11px] text-zinc-400">
                {preview
                  ? `OneDrive + Local · Ordem A-Z · ${preview.summary.organizable_count ?? 0} arqs`
                  : offline
                    ? "Servico local 127.0.0.1:8775 offline — somente leitura indisponivel"
                    : "OneDrive + Local · Ordem A-Z · Undo atomico"}
              </p>
            </div>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div
              className={`org-status-pill ${offline || govPaused ? "paused" : ""}`}
              title="Estado em tempo real do governador e servico local"
            >
              <span className={`org-pulse-dot ${offline || govPaused ? "paused" : ""}`} />
              <span className={offline || govPaused ? "text-amber-400" : "text-emerald-400"}>
                {offline ? "OFFLINE (8775)" : govPaused ? `PAUSADO (${govState})` : govState}
              </span>
              <span className="text-zinc-500">·</span>
              <span className="text-zinc-400">OneDrive + Local</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar modulo"
              className="org-btn inline-flex items-center gap-1"
            >
              <X className="h-3.5 w-3.5" />
              <span>Fechar</span>
            </button>
          </div>
        </header>

        {/* NAV STRIP + ACOES */}
        <nav aria-label="Navegacao Organizador" className="org-nav-strip">
          <div className="org-nav-tabs">
            {NAV_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`org-nav-btn ${activeTab === tab.id ? "active" : ""}`}
              >
                <span>{tab.label}</span>
                {tab.id === "dups" && (
                  <span className="org-badge-count">{dupBadgeCount}</span>
                )}
                {tab.id === "watcher" && (
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      watcherRunning ? "bg-emerald-500" : "bg-zinc-500"
                    }`}
                  />
                )}
                {tab.id === "apps" && (
                  <span className="font-mono text-[10px] text-zinc-400">{appsNavCount}</span>
                )}
              </button>
            ))}
          </div>

          <div className="org-nav-actions">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runPreview(false)}
              className="org-btn"
            >
              Simular
            </button>
            <button
              type="button"
              disabled={busy || !preview || (preview.planned_moves?.length ?? 0) === 0}
              onClick={() =>
                setConfirmBox({
                  title: "Confirmar Aplicacao de Movimentos",
                  description: `Executar ${preview?.planned_moves?.length ?? 0} movimento(s) reais com registro atomico em undo_log.jsonl?`,
                  action: executeApply,
                })
              }
              className="org-btn org-btn-primary"
            >
              Aplicar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                setConfirmBox({
                  title: "Confirmar Rollback do Ultimo Lote",
                  description:
                    "Restaurar todos os arquivos do lote mais recente pendente no undo_log.jsonl?",
                  action: () => executeUndo(null),
                })
              }
              className="org-btn org-btn-warning"
            >
              Desfazer
            </button>
            <button
              type="button"
              onClick={() => void handleToggleWatcher()}
              className={`org-btn ${
                watcherRunning
                  ? watcherGovPaused
                    ? "org-btn-warning"
                    : "org-btn-success"
                  : ""
              }`}
              title="Vigia automatica cooperativa (pausa em GAMING/ECO)"
            >
              {watcherGovPaused
                ? `Auto: PAUSA (${watcherGovPaused})`
                : watcherRunning
                  ? "Auto: ON"
                  : "Auto: OFF"}
            </button>
            <button
              type="button"
              onClick={() => setShowRootsConfig((prev) => !prev)}
              aria-label="Configurar pastas alvo"
              title="Configurar pastas alvo (ALLOWED_ROOTS)"
              className="org-btn inline-flex items-center justify-center px-2"
            >
              <Folder className="h-3.5 w-3.5" />
            </button>
          </div>
        </nav>
      </div>

      <div
        data-testid="organizer-scroll-body"
        className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1"
      >
        {/* CONFIGURACAO DE PASTAS ALVO */}
        {showRootsConfig && (
          <div className="org-card space-y-2.5">
            <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
              <div className="md:col-span-7">
                <label className="font-hud mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-zinc-400">
                  Pastas Alvo (separadas por ;)
                </label>
                <input
                  type="text"
                  value={pathsInput}
                  onChange={(e) => setPathsInput(e.target.value)}
                  placeholder="C:\Users\...\Desktop;C:\Users\...\Downloads"
                  className="w-full rounded-xl border border-zinc-700 bg-[#0e0e12] px-3.5 py-2 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-zinc-400 md:col-span-5">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={inPlaceOneDrive}
                    onChange={(e) => {
                      setInPlaceOneDrive(e.target.checked);
                      setCloudMode(e.target.checked ? "in_place" : "protect_skip");
                    }}
                    className="accent-blue-500"
                  />
                  <span>OneDrive Organizado_Nuvem</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={includeEmpty}
                    onChange={(e) => setIncludeEmpty(e.target.checked)}
                    className="accent-blue-500"
                  />
                  <span>Isolar 0 B</span>
                </label>
                <select
                  aria-label="Modo nuvem"
                  value={cloudMode}
                  onChange={(e) => {
                    const mode = e.target.value as "in_place" | "protect_skip";
                    setCloudMode(mode);
                    setInPlaceOneDrive(mode === "in_place");
                  }}
                  className="w-auto rounded-xl border border-zinc-700 bg-[#0e0e12] px-2.5 py-1.5 text-[11.5px] text-zinc-100 outline-none focus:border-blue-500"
                >
                  <option value="in_place">Nuvem: Organizado_Nuvem</option>
                  <option value="protect_skip">Nuvem: Somente Proteger</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(config?.allowed_roots ?? []).length === 0 ? (
                <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[10.5px] text-amber-400">
                  ALLOWED_ROOTS vazio ou servico :8775 offline
                </span>
              ) : (
                (config?.allowed_roots ?? []).map((root) => (
                  <button
                    key={root}
                    type="button"
                    onClick={() => setPathsInput(root)}
                    className="rounded-full border border-zinc-700 bg-[#0e0e12] px-2.5 py-0.5 font-mono text-[11px] text-zinc-400 hover:border-blue-500 hover:text-zinc-100"
                  >
                    {root}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* STATUS BANNER */}
        {banner && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2.5 font-mono text-[12px] ${
              banner.tone === "success"
                ? "border-emerald-500/60 bg-[#121217] text-emerald-400"
                : banner.tone === "warning"
                  ? "border-amber-500/60 bg-[#121217] text-amber-300"
                  : banner.tone === "error"
                    ? "border-red-500/60 bg-[#121217] text-red-400"
                    : "border-blue-500/60 bg-[#121217] text-blue-300"
            }`}
          >
            {banner.message}
          </div>
        )}

        {/* CONFIRM BOX (ADR-019) */}
        {confirmBox && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-amber-500/80 bg-amber-500/10 px-4 py-3">
            <div>
              <div className="font-hud text-[12px] font-bold uppercase tracking-wider text-amber-400">
                Confirmacao Obrigatoria · {confirmBox.title}
              </div>
              <div className="mt-0.5 text-[12px] text-zinc-200">{confirmBox.description}</div>
            </div>
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <button type="button" onClick={() => setConfirmBox(null)} className="org-btn">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmBox.action;
                  setConfirmBox(null);
                  void fn();
                }}
                className="org-btn org-btn-danger"
              >
                Confirmar Acao Real
              </button>
            </div>
          </div>
        )}

        {/* CONTEUDO DAS 10 ABAS */}
        {bootstrapping ? (
          <CircuitLoader label="Sincronizando Organizador..." />
        ) : (
          <>
            {(showAll || activeTab === "overview") && (
              <OrganizerOverviewTab
                preview={preview}
                disk={disk}
                simDedup={simDedup}
                onToggleSimDedup={() => setSimDedup((prev) => !prev)}
                onRunPreview={() => void runPreview(false)}
                onJumpTab={setActiveTab}
                onSelectCategory={(cat) => {
                  setCatFilter(cat);
                  setActiveTab("explorer");
                }}
                onSelectGroup={(groupName) => {
                  setActiveGroupName(groupName);
                  setActiveTab("explorer");
                }}
              />
            )}

        {(showAll || activeTab === "compare") && <OrganizerCompareTab preview={preview} />}

        {(showAll || activeTab === "explorer") && (
          <OrganizerExplorerTab
            preview={preview}
            catFilter={catFilter}
            onCatFilterChange={setCatFilter}
            activeGroupName={activeGroupName}
            onSelectGroupName={setActiveGroupName}
          />
        )}

        {(showAll || activeTab === "dups") && (
          <OrganizerDuplicatesTab
            preview={preview}
            onRequestTrash={(paths) =>
              setConfirmBox({
                title: "Confirmar Envio para a Lixeira",
                description: `Enviar ${paths.length} arquivo(s) selecionado(s) para a Lixeira do Windows?`,
                action: () => executeTrash(paths),
              })
            }
          />
        )}

        {(showAll || activeTab === "watcher") && (
          <OrganizerWatcherTab
            config={config}
            preview={preview}
            envAudit={envAudit}
            watcher={watcher}
            onToggleCloudMode={() => void handleToggleCloudMode()}
            onToggleWatcher={() => void handleToggleWatcher()}
          />
        )}

        {(showAll || activeTab === "apps") && <OrganizerAppsTab appsReport={apps} />}

        {(showAll || activeTab === "disk") && (
          <OrganizerDiskTab
            disk={disk}
            xray={xray}
            onRunXrayScan={() => void handleRunXrayScan()}
          />
        )}

        {(showAll || activeTab === "jarvis") && <OrganizerJarvisBridgeTab />}

        {(showAll || activeTab === "history") && (
          <OrganizerHistoryTab
            batches={history}
            onRefresh={() => void loadHistory()}
            onRequestUndoBatch={(batchId) =>
              setConfirmBox({
                title: "Confirmar Rollback do Lote",
                description: `Reverter os movimentos pendentes do lote ${batchId}?`,
                action: () => executeUndo(batchId),
              })
            }
          />
        )}
          </>
        )}
      </div>
    </section>
  );
};
