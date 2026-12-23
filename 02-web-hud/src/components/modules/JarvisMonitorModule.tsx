import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import {
  monitorApi,
  type MonitorBriefing,
  MonitorOfflineError,
  type MonitorProcessesResponse,
} from "@/api/monitor";
import { GyroReactor } from "@/components/cockpit/HoloCube";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import {
  type MonitorViewState,
  SCENARIOS,
  type ScenarioId,
  snapshotToViewState,
} from "@/components/modules/monitorData";
import { MonitorMemoryTab } from "@/components/modules/monitor/MonitorMemoryTab";
import { MonitorMetricsTab } from "@/components/modules/monitor/MonitorMetricsTab";
import { MonitorOverviewTab } from "@/components/modules/monitor/MonitorOverviewTab";
import {
  MonitorAutonomyTab,
  MonitorOverlayTab,
} from "@/components/modules/monitor/MonitorSecondaryTabs";
import type { MonitorTab, SeriesPoint } from "@/components/modules/monitor/monitorTypes";

interface JarvisMonitorModuleProps {
  onClose: () => void;
}

export const JarvisMonitorModule: React.FC<JarvisMonitorModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:monitor");
  const [activeTab, setActiveTab] = useState<MonitorTab>("overview");
  const [isLive, setIsLive] = useState(true);
  const [scenario, setScenario] = useState<ScenarioId>("idle");
  const [labOpen, setLabOpen] = useState(false);
  const [manualLab, setManualLab] = useState(false);
  const [labGpu, setLabGpu] = useState(50);
  const [labTemp, setLabTemp] = useState(60);
  const [labCpu, setLabCpu] = useState(40);
  const [pollMs, setPollMs] = useState(1800);

  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [liveView, setLiveView] = useState<MonitorViewState | null>(null);
  const [liveBriefing, setLiveBriefing] = useState<MonitorBriefing | null>(null);
  const [liveProcData, setLiveProcData] = useState<MonitorProcessesResponse | null>(null);
  const [slot, setSlot] = useState<"sob_demanda" | "manha" | "tarde" | "noite">("sob_demanda");

  const seriesRef = useRef<SeriesPoint[]>(
    Array.from({ length: 22 }, (_, i) => ({
      g: 4 + (i % 5),
      t: 40 + (i % 2),
      c: 8 + (i % 6),
      r: 68,
    }))
  );

  const pushPoint = useCallback((pt: SeriesPoint) => {
    seriesRef.current.push(pt);
    if (seriesRef.current.length > 44) seriesRef.current.shift();
  }, []);

  const loadLive = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [snap, proc, evs, brief, hist] = await Promise.all([
          monitorApi.getStatus(),
          monitorApi.getProcesses("all", "ram", 80),
          monitorApi.getEvents(),
          monitorApi.getBriefing(slot),
          silent ? Promise.resolve([]) : monitorApi.getHistory(5).catch(() => []),
        ]);
        if (Array.isArray(hist) && hist.length >= 2) {
          seriesRef.current = hist.slice(-44).map((h) => ({
            g: h.gpu?.utilization_pct ?? 0,
            t: h.gpu?.temp_edge_c ?? 0,
            c: h.cpu?.utilization_pct ?? 0,
            r: h.memory?.percent ?? 0,
          }));
        }
        const converted = snapshotToViewState(snap, evs, brief);
        setLiveView(converted);
        setLiveBriefing(brief);
        setLiveProcData(proc);
        setOffline(false);
        setError(null);
        pushPoint({
          g: converted.gpuUtil,
          t: converted.gpuTemp,
          c: converted.cpuUtil,
          r: converted.ramPct,
        });
      } catch (err) {
        if (err instanceof MonitorOfflineError) {
          setOffline(true);
          setError(null);
        } else {
          setError(extractErrorMessage(err, "Erro ao consultar telemetria do jarvis-pc-monitor."));
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [pushPoint, slot]
  );

  useEffect(() => {
    void loadLive(false);
  }, [loadLive]);

  useEffect(() => {
    if (!isLive || manualLab || offline || pollMs <= 0) return;
    const id = window.setInterval(() => {
      void loadLive(true);
    }, Math.max(900, pollMs));
    return () => window.clearInterval(id);
  }, [isLive, manualLab, offline, pollMs, loadLive]);

  // Estado renderizado atual (Ao Vivo quando conectado; Simulador / Preset quando selecionado ou em preview)
  const viewState: MonitorViewState = useMemo(() => {
    if (manualLab) {
      const hot = Math.min(106, Math.round(labTemp + (labGpu > 70 ? 28 : 10)));
      const fanRpm = labTemp < 50 ? 0 : Math.round(900 + labTemp * 18);
      return {
        ...SCENARIOS.gaming,
        health: labTemp >= 82 || hot >= 98 ? "critico" : labTemp >= 70 ? "atencao" : "saudavel",
        gpuUtil: labGpu,
        gpuTemp: labTemp,
        gpuHot: hot,
        gpuFan: fanRpm,
        gpuFanPct: labTemp < 50 ? 0 : Math.min(100, Math.round(labTemp * 0.9)),
        gpuCore: Math.round(180 + labGpu * 22),
        gpuWatts: Math.round(12 + labGpu * 1.05),
        cpuUtil: labCpu,
        cpuMhz: Math.round(3200 + labCpu * 12),
        alerts: [
          {
            kind: labTemp >= 82 ? "alert" : "info",
            title: "Simulador Manual",
            msg: `GPU ${labGpu}% a ${labTemp} °C (Hotspot ${hot} °C) · CPU ${labCpu}%.`,
          },
        ],
        recs: [
          labTemp >= 82
            ? "Temperatura alta simulada: alerta térmico dispararia após histerese de 14s."
            : "Parâmetros dentro da faixa térmica segura.",
        ],
      };
    }
    if (isLive && liveView && !offline) {
      return liveView;
    }
    return SCENARIOS[scenario];
  }, [isLive, liveView, offline, manualLab, labGpu, labTemp, labCpu, scenario]);

  useEffect(() => {
    if (manualLab) {
      pushPoint({
        g: viewState.gpuUtil,
        t: viewState.gpuTemp,
        c: viewState.cpuUtil,
        r: viewState.ramPct,
      });
    }
  }, [manualLab, viewState, pushPoint]);

  const rawFanDur = viewState.gpuFan > 0 ? Math.max(0.25, Math.min(2.2, 1600 / viewState.gpuFan)) : 0;
  const fanDurCss = rawFanDur === 0 ? "0s" : `${(Math.round(rawFanDur * 5) / 5).toFixed(2)}s`;
  const primaryDisk = viewState.disks[0] || { mount: "C:", percent: 0, free_gb: 0, total_gb: 0, used_gb: 0 };
  const vramTotal = viewState.vramTotal || 8176;
  const vramPct = Math.min(100, Math.max(0, (viewState.vramUsed / vramTotal) * 100));

  const speechText =
    liveBriefing && isLive && !offline
      ? liveBriefing.speech_summary
      : `Ryzen 5 5600 em ${viewState.cpuUtil.toFixed(1)}% a ${viewState.cpuMhz} MHz. RX 6600 em ${viewState.gpuUtil}%, ${viewState.gpuTemp} °C (hotspot ${viewState.gpuHot} °C), fan ${viewState.gpuFan} RPM e ${viewState.gpuWatts} W.`;

  function handleSpeak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !speechText) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(speechText);
    u.lang = "pt-BR";
    u.rate = 1.04;
    window.speechSynthesis.speak(u);
  }

  async function handleSlotCheck(targetSlot: "manha" | "tarde" | "noite") {
    setSlot(targetSlot);
    if (!isLive || offline) return;
    try {
      const brief = await monitorApi.simulateCheck(targetSlot);
      setLiveBriefing(brief);
      setNotice(`Check-in ${targetSlot} atualizado: ${brief.headline}`);
      await loadLive(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Falha ao simular check-in no monitor."));
    }
  }

  async function handlePowerPlan(planName: string) {
    try {
      const res = await monitorApi.changePowerPlan(planName);
      setNotice(res.message);
      await loadLive(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Falha ao alterar plano de energia."));
    }
  }

  return (
    <ModuleShell
      title={`${viewState.hwSubtitle}`}
      eyebrow="J.A.R.V.I.S. // HARDWARE TELEMETRY 3D"
      subtitle={meta.subtitle}
      customBadgeIcon={<GyroReactor />}
      loading={loading}
      error={error}
      notice={notice}
      gridBackdrop={true}
      onRefresh={() => void loadLive(false)}
      onClose={onClose}
      badge={
        <span className="f-mono inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--content)] px-2.5 py-0.5 text-[10px]">
          <span
            className={`h-2 w-2 rounded-full ${
              !isLive || manualLab || offline ? "bg-[var(--warning)]" : "pulse-dot bg-[var(--success)] text-[var(--success)]"
            }`}
          />
          {manualLab
            ? "SIMULADOR MANUAL"
            : !isLive
            ? `PREVIEW · ${SCENARIOS[scenario].label.toUpperCase()}`
            : offline
            ? "PREVIEW · :8765 OFFLINE"
            : "AO VIVO · PC (:8765)"}
        </span>
      }
      headerExtra={
        <div className="inline-flex flex-wrap gap-0.5 rounded-xl border border-[var(--border)] bg-[var(--content)] p-0.5 text-[11px] font-semibold f-hud">
          <button
            type="button"
            onClick={() => {
              setIsLive(true);
              setManualLab(false);
              void loadLive(false);
            }}
            className={`rounded-lg px-2 py-1 ${
              isLive && !manualLab ? "bg-[var(--primary)] text-white" : "text-[var(--muted-foreground)] hover:text-white"
            }`}
          >
            Ao Vivo (:8765)
          </button>
          {(["idle", "gaming", "stress", "hot"] as ScenarioId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setIsLive(false);
                setManualLab(false);
                setScenario(id);
                const pt = SCENARIOS[id];
                pushPoint({ g: pt.gpuUtil, t: pt.gpuTemp, c: pt.cpuUtil, r: pt.ramPct });
              }}
              className={`rounded-lg px-2 py-1 ${
                !isLive && !manualLab && scenario === id
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--muted-foreground)] hover:text-white"
              }`}
            >
              {SCENARIOS[id].label}
            </button>
          ))}
        </div>
      }
    >
      {/* Aviso honesto quando :8765 estiver offline (mantendo o HUD 3D interativo disponível abaixo) */}
      {offline && isLive && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/40 bg-[var(--card)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--warning)]">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              <strong>jarvis-pc-monitor não respondeu em 127.0.0.1:8765.</strong> Execute{" "}
              <code className="font-mono text-[var(--foreground)]">jarvis-pc-monitor\iniciar_monitor.bat</code> para sensores reais — exibindo preview visual 3D abaixo.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadLive(false)}
            className="f-hud inline-flex items-center gap-1 rounded-lg border border-[var(--warning)]/45 bg-[var(--content)] px-2.5 py-1 text-[11px] font-semibold text-[var(--warning)] hover:border-[var(--primary)]"
          >
            <RefreshCw className="h-3 w-3" />
            Tentar novamente
          </button>
        </div>
      )}

      {/* Barra das 5 abas 3D + Simulador de Carga + Poll Rate */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Abas do Monitor 3D" className="f-hud flex flex-wrap gap-1.5 text-xs font-semibold">
          {(
            [
              ["overview", "HUD Geral 3D"],
              ["metrics", "Sensores & Palco 3D"],
              ["memory", "Filtro RAM & VRAM"],
              ["autonomy", "Vigia 3x/Dia"],
              ["overlay", "Mini Overlay 3D"],
            ] as Array<[MonitorTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-xl border px-3 py-1.5 transition ${
                activeTab === id
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-sm"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-[var(--primary)]/60"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="f-hud flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setLabOpen((v) => !v)}
            className={`rounded-xl border px-3 py-1.5 font-semibold transition ${
              labOpen
                ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)]"
            }`}
          >
            Simulador de Carga
          </button>
          <select
            aria-label="Velocidade da atualização"
            value={pollMs}
            onChange={(e) => setPollMs(Number(e.target.value))}
            className="f-mono rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--foreground)]"
          >
            <option value={900}>0.9s (Rápido)</option>
            <option value={1800}>1.8s (Normal)</option>
            <option value={0}>Pausar</option>
          </select>
        </div>
      </div>

      {/* Simulador Dinâmico de Carga & Temperatura */}
      {labOpen && (
        <div className="anim-enter space-y-2.5 rounded-2xl border border-[var(--primary)] bg-[var(--card)] p-3.5">
          <div className="f-hud flex flex-wrap items-center justify-between gap-2 text-xs">
            <strong className="uppercase tracking-wider text-[var(--primary)]">
              Simulador Dinâmico de Carga &amp; Temperatura (Sem afetar o PC)
            </strong>
            <button
              type="button"
              onClick={() => {
                setManualLab(false);
                setIsLive(true);
                void loadLive(false);
              }}
              className="rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[11px]"
            >
              Voltar ao Ao Vivo
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <div className="f-mono flex justify-between">
                <span>Carga GPU RX 6600</span>
                <strong>{labGpu}%</strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={labGpu}
                onChange={(e) => {
                  setManualLab(true);
                  setIsLive(false);
                  setLabGpu(Number(e.target.value));
                }}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <div className="f-mono flex justify-between">
                <span>Temp. Edge / Hotspot</span>
                <strong>{labTemp}°C</strong>
              </div>
              <input
                type="range"
                min={35}
                max={92}
                value={labTemp}
                onChange={(e) => {
                  setManualLab(true);
                  setIsLive(false);
                  setLabTemp(Number(e.target.value));
                }}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <div className="f-mono flex justify-between">
                <span>Carga CPU Ryzen 5 5600</span>
                <strong>{labCpu}%</strong>
              </div>
              <input
                type="range"
                min={2}
                max={100}
                value={labCpu}
                onChange={(e) => {
                  setManualLab(true);
                  setIsLive(false);
                  setLabCpu(Number(e.target.value));
                }}
                className="w-full accent-[var(--primary)]"
              />
            </label>
          </div>
        </div>
      )}

      {activeTab === "overview" && (
        <MonitorOverviewTab
          viewState={viewState}
          fanDurCss={fanDurCss}
          primaryDisk={primaryDisk}
          seriesRef={seriesRef}
          liveBriefing={liveBriefing}
          isLive={isLive}
          offline={offline}
          slot={slot}
          speechText={speechText}
          onPowerPlan={(plan) => void handlePowerPlan(plan)}
          onNavigateMemory={() => setActiveTab("memory")}
          onSpeak={handleSpeak}
          onSlotCheck={(target) => void handleSlotCheck(target)}
        />
      )}

      {activeTab === "metrics" && (
        <MonitorMetricsTab
          viewState={viewState}
          fanDurCss={fanDurCss}
          vramPct={vramPct}
        />
      )}

      {activeTab === "memory" && (
        <MonitorMemoryTab
          viewState={viewState}
          liveProcData={liveProcData}
          isLive={isLive}
          offline={offline}
          manualLab={manualLab}
          vramTotal={vramTotal}
          vramPct={vramPct}
          onRefreshLive={() => loadLive(true)}
          onNotice={setNotice}
          onError={setError}
        />
      )}

      {activeTab === "autonomy" && (
        <MonitorAutonomyTab
          viewState={viewState}
          onSlotCheck={(target) => void handleSlotCheck(target)}
        />
      )}

      {activeTab === "overlay" && (
        <MonitorOverlayTab
          viewState={viewState}
          fanDurCss={fanDurCss}
          seriesRef={seriesRef}
        />
      )}
    </ModuleShell>
  );
};
