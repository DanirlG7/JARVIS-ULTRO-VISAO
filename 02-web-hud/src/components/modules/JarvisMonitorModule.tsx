import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Volume2, WifiOff } from "lucide-react";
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
  CIRC,
  classifyProcessClient,
  formatMb,
  type MonitorViewState,
  SCENARIOS,
  type ScenarioId,
  snapshotToViewState,
} from "@/components/modules/monitorData";

interface JarvisMonitorModuleProps {
  onClose: () => void;
}

type MonitorTab = "overview" | "metrics" | "memory" | "autonomy" | "overlay";
type SeriesKey = "g" | "t" | "c" | "r";
type SeriesPoint = Record<SeriesKey, number>;

const SERIES_META: Array<{ key: SeriesKey; label: string; dotVar: string }> = [
  { key: "g", label: "GPU%", dotVar: "var(--chart-1)" },
  { key: "t", label: "°C", dotVar: "var(--chart-2)" },
  { key: "c", label: "CPU%", dotVar: "var(--chart-3)" },
  { key: "r", label: "RAM%", dotVar: "var(--chart-4)" },
];

function arcOffset(pct: number): string {
  return (CIRC * (1 - Math.max(0, Math.min(100, pct || 0)) / 100)).toFixed(2);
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

  // Controles de visualização e filtro (paridade 1:1 com jarvis-pc-monitor/static/app.js)
  const [activeSeries, setActiveSeries] = useState<SeriesKey[]>(["g", "t", "c", "r"]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isoAngled, setIsoAngled] = useState(false);
  const [flipGpu, setFlipGpu] = useState(false);
  const [flipCpu, setFlipCpu] = useState(false);

  const [memResource, setMemResource] = useState<"all" | "vram" | "ram" | "optional">("all");
  const [memSort, setMemSort] = useState<"ram" | "vram" | "total" | "cpu">("ram");
  const [memMinMb, setMemMinMb] = useState(0);
  const [memQuery, setMemQuery] = useState("");
  const [memGroup, setMemGroup] = useState(true);
  const [memFreeze, setMemFreeze] = useState(false);
  const [confirmCloseKey, setConfirmCloseKey] = useState<string | null>(null);
  const [confirmBatchClose, setConfirmBatchClose] = useState(false);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);

  const [evFilter, setEvFilter] = useState<"all" | "alert" | "info">("all");
  const [ovPos, setOvPos] = useState<"center" | "top" | "corner">("center");
  const [ovOpts, setOvOpts] = useState<string[]>(["gpu", "fan", "cpu", "ram", "spark"]);

  const seriesRef = useRef<SeriesPoint[]>(
    Array.from({ length: 22 }, (_, i) => ({
      g: 4 + (i % 5),
      t: 40 + (i % 2),
      c: 8 + (i % 6),
      r: 68,
    }))
  );
  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverIdxRef = useRef<number | null>(null);
  hoverIdxRef.current = hoverIdx;
  const activeSeriesRef = useRef<SeriesKey[]>(activeSeries);
  activeSeriesRef.current = activeSeries;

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

  // Curva Holográfica 60fps Canvas (#proto-chart do jarvis-pc-monitor)
  useEffect(() => {
    if (activeTab !== "overview") return;
    const canvas = chartCanvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;
    const context = ctx;

    let scanPhase = 0;
    let raf = 0;

    const renderFrame = () => {
      const css = getComputedStyle(document.documentElement);
      const borderCol = css.getPropertyValue("--border").trim() || "#1e293b";
      const mutedCol = css.getPropertyValue("--muted-foreground").trim() || "#94a3b8";
      const primaryCol = css.getPropertyValue("--primary").trim() || "#3b82f6";
      const colors: Record<SeriesKey, string> = {
        g: css.getPropertyValue("--chart-1").trim() || "#60a5fa",
        t: css.getPropertyValue("--chart-2").trim() || "#f59e0b",
        c: css.getPropertyValue("--chart-3").trim() || "#22d3ee",
        r: css.getPropertyValue("--chart-4").trim() || "#34d399",
      };

      const w = canvas.width;
      const h = canvas.height;
      context.clearRect(0, 0, w, h);

      context.strokeStyle = borderCol;
      context.fillStyle = mutedCol;
      context.font = "11px 'JetBrains Mono', monospace";
      [25, 50, 75].forEach((v) => {
        const y = h - (v / 100) * (h - 24) - 12;
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(w, y);
        context.stroke();
        context.fillText(String(v), 6, y - 4);
      });

      scanPhase = (scanPhase + 0.006) % 1;
      const bx = scanPhase * w;
      const grad = context.createLinearGradient(bx - 60, 0, bx + 10, 0);
      grad.addColorStop(0, "transparent");
      grad.addColorStop(1, "rgba(59, 130, 246, 0.16)");
      context.fillStyle = grad;
      context.fillRect(bx - 60, 0, 70, h);

      const ptsData = seriesRef.current;
      const enabled = new Set(activeSeriesRef.current);
      if (ptsData.length >= 2) {
        (["r", "c", "t", "g"] as SeriesKey[]).forEach((k) => {
          if (!enabled.has(k)) return;
          const pts = ptsData.map((p, idx) => ({
            x: (idx / Math.max(1, ptsData.length - 1)) * (w - 30) + 15,
            y: h - (Math.min(100, p[k]) / 100) * (h - 24) - 12,
          }));
          context.save();
          context.beginPath();
          context.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            const xc = (pts[i - 1].x + pts[i].x) / 2;
            const yc = (pts[i - 1].y + pts[i].y) / 2;
            context.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
          }
          const last = pts[pts.length - 1];
          context.lineTo(last.x, last.y);
          context.shadowColor = colors[k];
          context.shadowBlur = 9;
          context.strokeStyle = colors[k];
          context.lineWidth = 2.4;
          context.stroke();

          context.shadowBlur = 0;
          context.lineTo(last.x, h - 12);
          context.lineTo(pts[0].x, h - 12);
          context.closePath();
          context.globalAlpha = 0.14;
          context.fillStyle = colors[k];
          context.fill();
          context.globalAlpha = 1;

          const pulse = 4 + Math.sin(performance.now() / 220) * 1.6;
          context.beginPath();
          context.arc(last.x, last.y, pulse, 0, Math.PI * 2);
          context.globalAlpha = 0.3;
          context.fillStyle = colors[k];
          context.fill();
          context.globalAlpha = 1;
          context.beginPath();
          context.arc(last.x, last.y, 3, 0, Math.PI * 2);
          context.fillStyle = colors[k];
          context.fill();
          context.restore();
        });
      }

      const hi = hoverIdxRef.current;
      if (hi !== null && ptsData[hi]) {
        const hx = (hi / Math.max(1, ptsData.length - 1)) * (w - 30) + 15;
        context.strokeStyle = primaryCol;
        context.setLineDash([4, 4]);
        context.beginPath();
        context.moveTo(hx, 8);
        context.lineTo(hx, h - 8);
        context.stroke();
        context.setLineDash([]);
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [activeTab]);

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

  // Lista unificada e filtrada de processos (RAM + VRAM)
  const filteredProcesses = useMemo(() => {
    const liveData = isLive && !offline && !manualLab && memGroup ? liveProcData : null;
    let items: Array<{
      key: string;
      name: string;
      pids: number[];
      process_count: number;
      ram_mb: number;
      vram_mb: number;
      vram_shared_mb: number;
      cpu_pct: number;
      category: "optional" | "app" | "protected";
      category_reason: string;
      canClose: boolean;
    }> = [];

    if (liveData && liveData.items.length > 0) {
      items = liveData.items.map((it) => ({
        key: it.key,
        name: it.name,
        pids: it.pids,
        process_count: it.process_count,
        ram_mb: it.ram_mb,
        vram_mb: it.vram_mb,
        vram_shared_mb: it.vram_shared_mb,
        cpu_pct: it.cpu_pct,
        category: it.category,
        category_reason: it.category_reason,
        canClose: it.can_close,
      }));
    } else {
      const source = (viewState.procs || []).filter(
        (p) => !dismissedKeys.includes(p.name.toLowerCase()) && !dismissedKeys.includes(`pid:${p.pid}`)
      );
      if (memGroup) {
        const grouped = new Map<string, typeof items[number]>();
        for (const p of source) {
          const key = p.name.toLowerCase();
          const prev = grouped.get(key);
          if (!prev) {
            const cls = classifyProcessClient(p.name, p.pid);
            grouped.set(key, {
              key,
              name: p.name,
              pids: [p.pid],
              process_count: 1,
              ram_mb: p.ram_mb,
              vram_mb: p.vram_mb,
              vram_shared_mb: p.vram_shared_mb,
              cpu_pct: p.cpu_pct,
              category: cls.category,
              category_reason: cls.reason,
              canClose: cls.canClose,
            });
          } else {
            prev.pids.push(p.pid);
            prev.process_count += 1;
            prev.ram_mb += p.ram_mb;
            prev.vram_mb += p.vram_mb;
            prev.vram_shared_mb += p.vram_shared_mb;
            prev.cpu_pct += p.cpu_pct;
            const cls = classifyProcessClient(prev.name, null);
            prev.category = cls.category;
            prev.canClose = cls.canClose;
          }
        }
        items = Array.from(grouped.values());
      } else {
        items = source.map((p) => {
          const cls = classifyProcessClient(p.name, p.pid);
          return {
            key: `${p.name.toLowerCase()}#${p.pid}`,
            name: p.name,
            pids: [p.pid],
            process_count: 1,
            ram_mb: p.ram_mb,
            vram_mb: p.vram_mb,
            vram_shared_mb: p.vram_shared_mb,
            cpu_pct: p.cpu_pct,
            category: cls.category,
            category_reason: cls.reason,
            canClose: cls.canClose,
          };
        });
      }
    }

    const needle = memQuery.trim().toLowerCase();
    const list = items.filter((it) => {
      if (needle) {
        const pidHit = it.pids.some((pid) => String(pid).includes(needle));
        if (!it.name.toLowerCase().includes(needle) && !pidHit) return false;
      }
      if (memResource === "optional" && it.category !== "optional") return false;
      if (memResource === "vram" && it.vram_mb + it.vram_shared_mb <= 0) return false;
      if (memResource === "ram" && it.ram_mb <= 0) return false;
      if (memMinMb > 0 && it.ram_mb < memMinMb && it.vram_mb < memMinMb) return false;
      return true;
    });

    list.sort((a, b) => {
      if (memSort === "vram") return b.vram_mb - a.vram_mb || b.ram_mb - a.ram_mb;
      if (memSort === "cpu") return b.cpu_pct - a.cpu_pct || b.ram_mb - a.ram_mb;
      if (memSort === "total") return b.ram_mb + b.vram_mb - (a.ram_mb + a.vram_mb);
      return b.ram_mb - a.ram_mb || b.vram_mb - a.vram_mb;
    });
    return list;
  }, [isLive, offline, liveProcData, manualLab, memGroup, viewState.procs, dismissedKeys, memQuery, memResource, memMinMb, memSort]);

  const optionalTargets = useMemo(
    () => filteredProcesses.filter((it) => it.category === "optional" && it.canClose),
    [filteredProcesses]
  );

  async function handleCloseTarget(targets: typeof filteredProcesses) {
    if (!targets.length) return;
    if (!isLive || offline) {
      setDismissedKeys((prev) => [
        ...prev,
        ...targets.map((t) => (memGroup ? t.name.toLowerCase() : `pid:${t.pids[0]}`)),
      ]);
      setConfirmCloseKey(null);
      setConfirmBatchClose(false);
      setNotice(`Simulação Preview: ${targets.length} item(ns) removido(s) da lista visual.`);
      return;
    }

    try {
      let closed = 0;
      let freedRam = 0;
      let freedVram = 0;
      for (const t of targets) {
        const res = await monitorApi.closeApp(t.name);
        closed += res.closed_pids.length;
        freedRam += res.freed_ram_mb;
        freedVram += res.freed_vram_mb;
      }
      setConfirmCloseKey(null);
      setConfirmBatchClose(false);
      setNotice(`Encerrado (${closed} PIDs): ~${formatMb(freedRam)} RAM e ~${formatMb(freedVram)} VRAM liberados.`);
      await loadLive(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Não foi possível encerrar o processo."));
    }
  }

  const hoverPoint = hoverIdx !== null ? seriesRef.current[hoverIdx] : null;
  const threadPeak = Math.min(99, Math.max(8, Math.round(viewState.cpuUtil + 14)));
  const totalRamMb = Math.max(1024, (viewState.ramTotal || 15.9) * 1024);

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

      {/* ABA 1: HUD GERAL 3D */}
      {activeTab === "overview" && (
        <div className="anim-enter space-y-4">
          {/* 4 Cards KPI 3D com arcos SVG orbitais e rotor 3D */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="tilt-surface flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
              <div className="f-hud flex justify-between text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                <span>GPU RX 6600</span>
                <span className="f-mono rounded border border-[var(--border)] bg-[var(--content)] px-2 py-0.5">
                  {viewState.gpuWatts} W
                </span>
              </div>
              <div className="depth-pop my-2 flex items-center justify-between">
                <div>
                  <strong className="f-display text-2xl font-extrabold">{viewState.gpuUtil}%</strong>
                  <div className="f-mono whitespace-nowrap text-xs text-[var(--muted-foreground)]">
                    Core: <strong className="text-[var(--foreground)]">{viewState.gpuCore} MHz</strong>
                  </div>
                </div>
                <div className="relative h-16 w-16">
                  <svg viewBox="0 0 120 120" className="h-full w-full">
                    <circle cx="60" cy="60" r="54" fill="none" stroke="var(--border)" strokeWidth="2" strokeDasharray="6 6" className="orbit-ring" />
                    <g className="-rotate-90 origin-center">
                      <circle cx="60" cy="60" r="44" fill="none" stroke="var(--border)" strokeWidth="10" />
                      <circle
                        cx="60"
                        cy="60"
                        r="44"
                        fill="none"
                        stroke="var(--chart-1)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray="276.46"
                        strokeDashoffset={arcOffset(viewState.gpuUtil)}
                      />
                    </g>
                  </svg>
                </div>
              </div>
              <div className="f-mono truncate border-t border-[var(--card-border)] pt-2 text-xs text-[var(--muted-foreground)]">
                Mem: <strong className="text-[var(--foreground)]">{viewState.gpuMem} MHz</strong>
              </div>
            </div>

            <div className="tilt-surface flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
              <div className="f-hud flex justify-between text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                <span>TERMOMETRIA &amp; FAN 3D</span>
                <span className="f-mono rounded border border-[var(--border)] bg-[var(--content)] px-2 py-0.5">
                  {viewState.gpuFanPct}%
                </span>
              </div>
              <div className="depth-pop my-2 flex items-center justify-between">
                <div>
                  <strong className="f-display text-2xl font-extrabold">{viewState.gpuTemp}°C</strong>
                  <div className="f-mono whitespace-nowrap text-xs text-[var(--muted-foreground)]">
                    Hotspot: <strong className="text-[var(--foreground)]">{viewState.gpuHot}°C</strong>
                  </div>
                </div>
                <div className="fan-3d bg-[var(--content)]">
                  <div className="fan-rotor" style={{ ["--fan-dur" as string]: fanDurCss }}>
                    <span className="blade b1" />
                    <span className="blade b2" />
                    <span className="blade b3" />
                  </div>
                </div>
              </div>
              <div className="f-mono flex justify-between gap-2 whitespace-nowrap border-t border-[var(--card-border)] pt-2 text-xs text-[var(--muted-foreground)]">
                <span>
                  Fan: <strong className="text-[var(--foreground)]">{viewState.gpuFan} RPM</strong>
                </span>
                <span>
                  Delta: <strong className="text-[var(--foreground)]">{Math.max(0, viewState.gpuHot - viewState.gpuTemp)}°C</strong>
                </span>
              </div>
            </div>

            <div className="tilt-surface flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
              <div className="f-hud flex justify-between text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                <span>RYZEN 5 5600</span>
                <span className="f-mono rounded border border-[var(--border)] bg-[var(--content)] px-2 py-0.5">
                  {viewState.cpuMhz} MHz
                </span>
              </div>
              <div className="depth-pop my-2 flex items-center justify-between">
                <div>
                  <strong className="f-display text-2xl font-extrabold">{viewState.cpuUtil.toFixed(1)}%</strong>
                  <div className="f-mono whitespace-nowrap text-xs text-[var(--muted-foreground)]">
                    {viewState.cpuTemp !== null ? `Temp: ${viewState.cpuTemp.toFixed(1)}°C` : "12 Threads"}
                  </div>
                </div>
                <div className="relative h-16 w-16">
                  <svg viewBox="0 0 120 120" className="h-full w-full">
                    <circle cx="60" cy="60" r="54" fill="none" stroke="var(--border)" strokeWidth="2" strokeDasharray="4 8" className="orbit-ring" />
                    <g className="-rotate-90 origin-center">
                      <circle cx="60" cy="60" r="44" fill="none" stroke="var(--border)" strokeWidth="10" />
                      <circle
                        cx="60"
                        cy="60"
                        r="44"
                        fill="none"
                        stroke="var(--chart-3)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray="276.46"
                        strokeDashoffset={arcOffset(viewState.cpuUtil)}
                      />
                    </g>
                  </svg>
                </div>
              </div>
              <div className="f-mono flex items-center justify-between gap-2 border-t border-[var(--card-border)] pt-2 text-xs text-[var(--muted-foreground)]">
                <span className="truncate">
                  Plano: <strong className="text-[var(--foreground)]">{viewState.plan}</strong>
                </span>
                {viewState.availablePlans.length > 0 && !offline && (
                  <select
                    aria-label="Trocar plano de energia"
                    value={viewState.plan}
                    onChange={(e) => void handlePowerPlan(e.target.value)}
                    className="rounded border border-[var(--border)] bg-[var(--content)] px-1 text-[10px] text-[var(--foreground)]"
                  >
                    {viewState.availablePlans.map((pl) => (
                      <option key={pl.guid} value={pl.name}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="tilt-surface flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
              <div className="f-hud flex justify-between text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                <span>RAM &amp; VRAM</span>
                <span className="f-mono rounded border border-[var(--border)] bg-[var(--content)] px-2 py-0.5">
                  {viewState.ramUsed.toFixed(1)} GB
                </span>
              </div>
              <div className="depth-pop my-2 flex items-center justify-between">
                <div>
                  <strong className="f-display text-2xl font-extrabold">{viewState.ramPct.toFixed(0)}%</strong>
                  <div className="f-mono whitespace-nowrap text-xs text-[var(--muted-foreground)]">
                    VRAM: <strong className="text-[var(--foreground)]">{viewState.vramUsed} MB</strong>
                  </div>
                </div>
                <div className="relative h-16 w-16">
                  <svg viewBox="0 0 120 120" className="h-full w-full">
                    <circle cx="60" cy="60" r="54" fill="none" stroke="var(--border)" strokeWidth="2" strokeDasharray="6 6" className="orbit-ring" />
                    <g className="-rotate-90 origin-center">
                      <circle cx="60" cy="60" r="44" fill="none" stroke="var(--border)" strokeWidth="10" />
                      <circle
                        cx="60"
                        cy="60"
                        r="44"
                        fill="none"
                        stroke="var(--chart-4)"
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray="276.46"
                        strokeDashoffset={arcOffset(viewState.ramPct)}
                      />
                    </g>
                  </svg>
                </div>
              </div>
              <div className="f-mono flex items-center justify-between gap-2 border-t border-[var(--card-border)] pt-2 text-xs text-[var(--muted-foreground)]">
                <span className="truncate">
                  Disco {primaryDisk.mount}: <strong className="text-[var(--foreground)]">{Math.round(primaryDisk.free_gb)} GB</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("memory")}
                  className="f-hud shrink-0 font-semibold text-[var(--primary)] hover:underline"
                >
                  Filtrar →
                </button>
              </div>
            </div>
          </div>

          {/* Curva Holográfica 60fps + 12 Threads + Diagnóstico J.A.R.V.I.S. */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="tilt-surface space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                    TELEMETRIA STREAMING 60FPS
                  </div>
                  <h3 className="f-hud m-0 text-sm font-bold uppercase">Curva Holográfica Ao Vivo</h3>
                </div>
                <div className="f-mono flex flex-wrap gap-1.5">
                  {SERIES_META.map((s) => {
                    const active = activeSeries.includes(s.key);
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() =>
                          setActiveSeries((prev) =>
                            prev.includes(s.key) && prev.length > 1
                              ? prev.filter((k) => k !== s.key)
                              : prev.includes(s.key)
                              ? prev
                              : [...prev, s.key]
                          )
                        }
                        style={{ opacity: active ? 1 : 0.4 }}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--primary)] bg-[var(--content)] px-2 py-0.5 text-[11px]"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: s.dotVar }} />
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative">
                <canvas
                  ref={chartCanvasRef}
                  width={660}
                  height={190}
                  onMouseMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
                    setHoverIdx(Math.min(seriesRef.current.length - 1, Math.round(frac * (seriesRef.current.length - 1))));
                  }}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="h-44 w-full cursor-crosshair rounded-xl border border-[var(--border)] bg-[var(--content)]"
                />
                {hoverPoint && (
                  <div className="f-mono pointer-events-none absolute right-2 top-2 rounded-lg border border-[var(--primary)] bg-[var(--card)] px-2.5 py-1 text-[11px]">
                    GPU {hoverPoint.g}% · {hoverPoint.t}°C · CPU {hoverPoint.c.toFixed(0)}% · RAM {hoverPoint.r.toFixed(0)}%
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] p-3">
                <div className="f-mono flex items-center justify-between text-xs">
                  <span className="text-[var(--muted-foreground)]">Atividade dos 12 Threads (Ryzen 5 5600)</span>
                  <span className="font-semibold text-[var(--primary)]">Pico Thread: {threadPeak}%</span>
                </div>
                <div className="grid h-9 grid-cols-12 items-end gap-1.5">
                  {Array.from({ length: 12 }, (_, i) => {
                    const wave = Math.sin(i * 0.7 + viewState.cpuUtil * 0.1) * 14;
                    const val = Math.max(8, Math.min(100, Math.round(viewState.cpuUtil + wave)));
                    const color = val > 80 ? "var(--chart-1)" : val > 50 ? "var(--chart-2)" : "var(--chart-3)";
                    return (
                      <div
                        key={i}
                        title={`Thread ${i}: ${val}%`}
                        className="thread-bar w-full rounded-t-sm"
                        style={{ height: `${val}%`, background: color }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Diagnóstico J.A.R.V.I.S. */}
            <div className="tilt-surface flex flex-col justify-between space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                      MORDOMO AUTÔNOMO
                    </div>
                    <h3 className="f-hud m-0 text-sm font-bold uppercase">Diagnóstico J.A.R.V.I.S.</h3>
                    {liveBriefing && isLive && !offline && (
                      <div className="f-ui text-[11px] text-[var(--muted-foreground)]">{liveBriefing.headline}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSpeak}
                      className="f-hud inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-xs font-semibold hover:border-[var(--primary)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Ouvir Voz
                    </button>
                    <span
                      className="f-mono rounded-full px-2.5 py-0.5 text-xs font-bold uppercase"
                      style={{
                        background:
                          viewState.health === "critico"
                            ? "color-mix(in srgb, var(--error) 20%, transparent)"
                            : viewState.health === "atencao"
                            ? "color-mix(in srgb, var(--warning) 20%, transparent)"
                            : "color-mix(in srgb, var(--success) 20%, transparent)",
                        color:
                          viewState.health === "critico"
                            ? "var(--error)"
                            : viewState.health === "atencao"
                            ? "var(--warning)"
                            : "var(--success)",
                      }}
                    >
                      {viewState.health}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--content)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
                    <span className="f-hud text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                      {slot === "manha"
                        ? "Check-in Manhã (08h)"
                        : slot === "tarde"
                        ? "Check-in Tarde (14h)"
                        : slot === "noite"
                        ? "Check-in Noite (21h)"
                        : "Leitura Ao Vivo"}
                    </span>
                    <div className="f-mono flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5">
                        CPU {viewState.cpuUtil.toFixed(0)}%
                      </span>
                      <span className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5">
                        GPU {viewState.gpuTemp}°C
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-2">
                      <span className="f-hud text-[var(--muted-foreground)]">Processador</span>
                      <strong className="f-mono truncate">
                        R5 5600 · {viewState.cpuUtil.toFixed(1)}% · {viewState.cpuMhz} MHz
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] p-2">
                      <span className="f-hud text-[var(--muted-foreground)]">Placa de Vídeo</span>
                      <strong className="f-mono truncate">
                        {viewState.gpuTemp}°C (Hot {viewState.gpuHot}°C) · {viewState.gpuFan} RPM · {viewState.gpuWatts} W
                      </strong>
                    </div>
                  </div>

                  <div className="space-y-1">
                    {viewState.recs.slice(0, 2).map((r, idx) => (
                      <div
                        key={idx}
                        className="f-ui flex items-start gap-2 rounded-lg border border-[var(--warning)]/60 bg-[var(--card)] p-2 text-xs"
                      >
                        <span className="f-hud shrink-0 rounded bg-[var(--warning)]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--warning)]">
                          Dica
                        </span>
                        <span className="leading-snug">{r}</span>
                      </div>
                    ))}
                  </div>

                  <div className="border-t border-[var(--card-border)] pt-2 text-xs text-[var(--muted-foreground)]">
                    <span className="f-hud mr-1 font-semibold uppercase text-[var(--foreground)]">Fala TTS:</span>
                    <span>{speechText}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="f-hud text-[11px] font-semibold uppercase text-[var(--muted-foreground)]">
                  Check-in Diário (3x/Dia):
                </div>
                <div className="f-hud grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      ["manha", "Manhã 08h"],
                      ["tarde", "Tarde 14h"],
                      ["noite", "Noite 21h"],
                    ] as const
                  ).map(([sId, sLabel]) => (
                    <button
                      key={sId}
                      type="button"
                      onClick={() => void handleSlotCheck(sId)}
                      className={`rounded-lg border py-1.5 font-semibold transition ${
                        slot === sId
                          ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                          : "border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)]"
                      }`}
                    >
                      {sLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Armazenamento teto 80% */}
          <div className="tilt-surface space-y-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="f-hud font-bold uppercase tracking-wider">
                Saúde de Armazenamento ({primaryDisk.mount}) · Teto Ideal 80%
              </span>
              <span className="f-display font-bold">
                {primaryDisk.percent.toFixed(1)}% usado · {Math.round(primaryDisk.free_gb)} GB livres
              </span>
            </div>
            <div className="relative pt-4">
              <div className="pointer-events-none absolute bottom-0 left-[80%] top-0 -translate-x-1/2 flex flex-col items-center">
                <span className="f-hud rounded border border-[var(--border)] bg-[var(--card)] px-1.5 text-[10px] font-bold">
                  80% IDEAL
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--content)]">
                <div
                  className="storage-beam h-full rounded-full bg-[var(--chart-4)] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, primaryDisk.percent))}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 2: SENSORES & PALCO 3D ISOMÉTRICO */}
      {activeTab === "metrics" && (
        <div className="anim-enter space-y-4">
          <div className="rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                  ARQUITETURA DE HARDWARE 3D
                </div>
                <h3 className="f-hud m-0 text-sm font-bold uppercase">
                  Placa-Mãe B450M · RX 6600 &amp; Ryzen 5 5600
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsoAngled((v) => !v)}
                className="f-hud rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-xs font-semibold hover:border-[var(--primary)]"
              >
                {isoAngled ? "Vista Frontal" : "Vista 3D Suave"}
              </button>
            </div>

            <div className="iso-stage flex justify-center py-2">
              <div
                className={`tilt-surface iso-board grid w-full grid-cols-1 gap-4 rounded-2xl border border-[var(--primary)] bg-[var(--content)] p-4 sm:grid-cols-2 ${
                  isoAngled ? "iso-angled" : ""
                }`}
              >
                <div className="iso-layer flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5">
                  <div className="grid shrink-0 grid-cols-3 gap-1 rounded-lg border border-[var(--primary)] bg-[var(--content)] p-2">
                    {Array.from({ length: 6 }, (_, i) => (
                      <span key={i} className="core-cell h-3 w-3 rounded-sm bg-[var(--primary)]" />
                    ))}
                  </div>
                  <div className="f-mono min-w-0 text-xs">
                    <div className="f-hud truncate text-sm font-bold">SOCKET AM4 · R5 5600</div>
                    <div className="mt-1 font-semibold text-[var(--primary)]">
                      {viewState.cpuUtil.toFixed(1)}% · {viewState.cpuMhz} MHz
                      {viewState.cpuTemp !== null ? ` · ${viewState.cpuTemp.toFixed(1)}°C` : ""}
                    </div>
                  </div>
                </div>

                <div className="iso-layer flex items-center justify-between gap-3 rounded-xl border border-[var(--chart-1)] bg-[var(--card)] p-3.5">
                  <div className="f-mono min-w-0 text-xs">
                    <div className="f-hud truncate text-sm font-bold">PCIe x8 · RX 6600</div>
                    <div className="mt-1 font-semibold text-[var(--chart-2)]">
                      {viewState.gpuTemp}°C / {viewState.gpuHot}°C · {viewState.gpuWatts} W
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="fan-rotor sm" style={{ ["--fan-dur" as string]: fanDurCss }}>
                      <span className="blade b1" />
                      <span className="blade b2" />
                      <span className="blade b3" />
                    </div>
                    <div className="fan-rotor sm" style={{ ["--fan-dur" as string]: fanDurCss }}>
                      <span className="blade b1" />
                      <span className="blade b2" />
                      <span className="blade b3" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 2 Rich Flip Cards 3D */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipGpu((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFlipGpu((v) => !v);
                }
              }}
              className="flip-scene"
            >
              <div className={`flip-card ${flipGpu ? "flipped" : ""}`}>
                <div className="flip-face flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="f-mono rounded-full border border-[var(--chart-1)] px-2 py-0.5 font-semibold text-[var(--chart-1)]">
                        GPU · AMD ADL2 LIVE
                      </span>
                      <span className="f-mono text-[var(--muted-foreground)]">PCIe Gen4 x8</span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--content)] p-2.5">
                      <div className="flex items-center gap-2 rounded-lg border border-[var(--chart-1)] bg-[var(--card)] px-2 py-1">
                        <div className="fan-rotor sm" style={{ ["--fan-dur" as string]: fanDurCss }}>
                          <span className="blade b1" />
                          <span className="blade b2" />
                          <span className="blade b3" />
                        </div>
                        <span className="f-mono text-xs font-bold text-[var(--chart-1)]">NAVI23</span>
                      </div>
                      <div className="min-w-0">
                        <h4 className="f-hud m-0 truncate text-sm font-bold">AMD Radeon RX 6600</h4>
                        <div className="f-mono text-[11px] text-[var(--muted-foreground)]">8176 MB GDDR6</div>
                      </div>
                    </div>
                    <div className="f-mono grid grid-cols-2 gap-2 text-xs">
                      {[
                        ["Uso GPU", `${viewState.gpuUtil}%`, viewState.gpuUtil, "var(--chart-1)"],
                        ["Temp Edge", `${viewState.gpuTemp}°C`, (viewState.gpuTemp / 95) * 100, "var(--chart-2)"],
                        ["VRAM", `${viewState.vramUsed} MB`, vramPct, "var(--chart-3)"],
                        ["Fan / W", `${viewState.gpuFan} · ${viewState.gpuWatts}W`, viewState.gpuFanPct, "var(--chart-4)"],
                      ].map(([label, val, pct, col]) => (
                        <div key={String(label)} className="rounded-lg border border-[var(--border)] bg-[var(--content)] p-2">
                          <div className="flex justify-between text-[var(--muted-foreground)]">
                            <span>{label}</span>
                            <strong className="text-[var(--foreground)]">{val}</strong>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--card)]">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.max(4, Math.min(100, Number(pct)))}%`, background: String(col) }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="f-mono border-t border-[var(--card-border)] pt-2 text-[11px] text-[var(--primary)]">
                    ↻ Clique para girar 180° · Clocks, Energia &amp; Tensão
                  </div>
                </div>

                <div className="flip-face flip-back flex flex-col justify-between rounded-2xl border border-[var(--primary)] bg-[var(--card)] p-4">
                  <div className="space-y-3">
                    <div className="f-hud text-xs font-semibold uppercase text-[var(--primary)]">
                      RX 6600 · Telemetria Elétrica &amp; Clocks
                    </div>
                    <div className="f-mono grid grid-cols-2 gap-2 text-xs">
                      {[
                        ["Core Clock", `${viewState.gpuCore} MHz`],
                        ["Mem Clock", `${viewState.gpuMem} MHz`],
                        ["Hotspot", `${viewState.gpuHot}°C`],
                        ["Tensão", `${viewState.gpuVolt} mV`],
                      ].map(([k, v]) => (
                        <div key={k} className="rounded-lg border border-[var(--border)] bg-[var(--content)] p-2.5">
                          <div className="text-[var(--muted-foreground)]">{k}</div>
                          <strong className="text-sm text-[var(--foreground)]">{v}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="f-mono border-t border-[var(--card-border)] pt-2 text-[11px] text-[var(--primary)]">
                    ← Clique para voltar
                  </div>
                </div>
              </div>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipCpu((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFlipCpu((v) => !v);
                }
              }}
              className="flip-scene"
            >
              <div className={`flip-card ${flipCpu ? "flipped" : ""}`}>
                <div className="flip-face flex flex-col justify-between rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="f-mono rounded-full border border-[var(--primary)] px-2 py-0.5 font-semibold text-[var(--primary)]">
                        CPU · WIN32 API
                      </span>
                      <span className="f-mono text-[var(--muted-foreground)]">6C / 12T · AM4</span>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--content)] p-2.5">
                      <div className="grid shrink-0 grid-cols-3 gap-1 rounded-lg border border-[var(--primary)] bg-[var(--card)] p-2">
                        {Array.from({ length: 6 }, (_, i) => (
                          <span key={i} className="core-cell h-2.5 w-2.5 rounded-sm bg-[var(--primary)]" />
                        ))}
                      </div>
                      <div className="min-w-0">
                        <h4 className="f-hud m-0 truncate text-sm font-bold">AMD Ryzen 5 5600</h4>
                        <div className="f-mono text-[11px] text-[var(--muted-foreground)]">Zen 3 · Monitoramento contínuo</div>
                      </div>
                    </div>
                    <div className="f-mono grid grid-cols-2 gap-2 text-xs">
                      {[
                        ["Uso CPU", `${viewState.cpuUtil.toFixed(1)}%`, viewState.cpuUtil, "var(--chart-3)"],
                        ["Clock", `${viewState.cpuMhz} MHz`, (viewState.cpuMhz / 4450) * 100, "var(--chart-4)"],
                        ["RAM", `${viewState.ramUsed.toFixed(1)} GB`, viewState.ramPct, "var(--chart-4)"],
                        [
                          "Temp CPU",
                          viewState.cpuTemp !== null ? `${viewState.cpuTemp.toFixed(1)}°C` : "N/D (LHM)",
                          viewState.cpuTemp !== null ? (viewState.cpuTemp / 95) * 100 : 20,
                          "var(--chart-2)",
                        ],
                      ].map(([label, val, pct, col]) => (
                        <div key={String(label)} className="rounded-lg border border-[var(--border)] bg-[var(--content)] p-2">
                          <div className="flex justify-between text-[var(--muted-foreground)]">
                            <span>{label}</span>
                            <strong className="text-[var(--foreground)]">{val}</strong>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--card)]">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${Math.max(4, Math.min(100, Number(pct)))}%`, background: String(col) }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="f-mono border-t border-[var(--card-border)] pt-2 text-[11px] text-[var(--primary)]">
                    ↻ Clique para girar 180° · Ponte J.A.R.V.I.S. &amp; LHM
                  </div>
                </div>

                <div className="flip-face flip-back flex flex-col justify-between rounded-2xl border border-[var(--primary)] bg-[var(--card)] p-4">
                  <div className="space-y-3">
                    <div className="f-hud text-xs font-semibold uppercase text-[var(--primary)]">
                      Ponte de Integração J.A.R.V.I.S.
                    </div>
                    <pre className="f-mono overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--content)] p-3 text-xs">
                      {`GET /api/status\nGET /api/jarvis/briefing\nWS  /ws/telemetry`}
                    </pre>
                    <p className="f-ui text-xs text-[var(--muted-foreground)]">
                      Gigabyte B450M AORUS ELITE · Ponte opcional LHM em :8085 para temperatura CPU e fans do gabinete.
                    </p>
                  </div>
                  <div className="f-mono border-t border-[var(--card-border)] pt-2 text-[11px] text-[var(--primary)]">
                    ← Clique para voltar
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA 3: FILTRO RAM & VRAM */}
      {activeTab === "memory" && (
        <div className="anim-enter space-y-3.5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="tilt-surface rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-3.5">
              <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--chart-4)]">
                Memória RAM Física
              </div>
              <div className="f-display text-xl font-extrabold">
                {viewState.ramUsed.toFixed(1)} / {viewState.ramTotal.toFixed(1)} GB ({viewState.ramPct.toFixed(0)}%)
              </div>
            </div>
            <div className="tilt-surface rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-3.5">
              <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--chart-1)]">
                VRAM Dedicada (RX 6600)
              </div>
              <div className="f-display text-xl font-extrabold">
                {viewState.vramUsed} / {vramTotal} MB ({vramPct.toFixed(1)}%)
              </div>
            </div>
            <div className="tilt-surface rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-3.5">
              <div className="f-hud text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                Resultado do Filtro
              </div>
              <div className="f-display text-xl font-extrabold">{filteredProcesses.length} itens</div>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="hud-card-title">Filtrar o que está usando RAM e VRAM</h3>
              <div className="f-hud inline-flex flex-wrap gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--content)] p-0.5 text-xs font-semibold">
                {(
                  [
                    ["all", "Todos"],
                    ["vram", "Somente VRAM"],
                    ["ram", "Somente RAM"],
                    ["optional", `2º Plano Opcional (${optionalTargets.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMemResource(id)}
                    className={`rounded-md px-2.5 py-1 ${
                      memResource === id ? "bg-[var(--primary)] text-white" : "text-[var(--foreground)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="search"
                value={memQuery}
                onChange={(e) => setMemQuery(e.target.value)}
                placeholder="Buscar app ou PID (ex: chrome, dwm, discord)..."
                className="f-mono rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)] sm:col-span-5"
              />
              <select
                value={memSort}
                onChange={(e) => setMemSort(e.target.value as typeof memSort)}
                className="f-hud rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 text-xs text-[var(--foreground)] sm:col-span-3"
              >
                <option value="ram">Ordenar: Maior RAM</option>
                <option value="vram">Ordenar: Maior VRAM</option>
                <option value="total">Ordenar: RAM + VRAM</option>
                <option value="cpu">Ordenar: Maior CPU %</option>
              </select>
              <select
                value={memMinMb}
                onChange={(e) => setMemMinMb(Number(e.target.value))}
                className="f-mono rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 text-xs text-[var(--foreground)] sm:col-span-2"
              >
                <option value={0}>Mín: Todos</option>
                <option value={50}>Mín: 50 MB</option>
                <option value={150}>Mín: 150 MB</option>
                <option value={500}>Mín: 500 MB</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  setMemResource("all");
                  setMemSort("ram");
                  setMemMinMb(0);
                  setMemQuery("");
                  setDismissedKeys([]);
                }}
                className="f-hud rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--primary)] sm:col-span-2"
              >
                Limpar Filtro
              </button>
            </div>

            <div className="f-hud flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={memGroup}
                    onChange={(e) => setMemGroup(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  Agrupar por App
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={memFreeze}
                    onChange={(e) => setMemFreeze(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  Congelar lista
                </label>
              </div>
              {optionalTargets.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    confirmBatchClose ? void handleCloseTarget(optionalTargets) : setConfirmBatchClose(true)
                  }
                  className="rounded-xl border border-[var(--warning)] bg-[var(--content)] px-3 py-1 font-semibold text-[var(--warning)] hover:border-[var(--error)]"
                >
                  {confirmBatchClose
                    ? `Confirmar fechar ${optionalTargets.length} opcionais?`
                    : `Fechar ${optionalTargets.length} 2º Plano Opcional`}
                </button>
              )}
            </div>

            <div className="f-mono max-h-56 space-y-1.5 overflow-y-auto text-xs">
              {filteredProcesses.slice(0, 20).map((it) => {
                const ramBar = Math.max(3, Math.min(100, (it.ram_mb / totalRamMb) * 250));
                const vramBar = it.vram_mb > 0 ? Math.max(3, Math.min(100, (it.vram_mb / vramTotal) * 250)) : 0;
                const confirming = confirmCloseKey === it.key;
                return (
                  <div
                    key={it.key}
                    className="grid grid-cols-1 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 md:grid-cols-[minmax(0,1fr)_130px_145px_58px_98px]"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <strong className="truncate">{it.name}</strong>
                      {it.category === "optional" && (
                        <span className="rounded border border-[var(--warning)] px-1 text-[10px] text-[var(--warning)]">
                          2º Plano
                        </span>
                      )}
                      {it.category === "protected" && (
                        <span className="rounded border border-[var(--border)] px-1 text-[10px] text-[var(--muted-foreground)]">
                          Sistema
                        </span>
                      )}
                    </div>
                    <div>
                      <strong className="text-[var(--chart-4)]">{formatMb(it.ram_mb)}</strong>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--card)]">
                        <div className="h-full bg-[var(--chart-4)]" style={{ width: `${ramBar}%` }} />
                      </div>
                    </div>
                    <div>
                      <strong className={it.vram_mb > 150 ? "text-[var(--chart-2)]" : "text-[var(--chart-1)]"}>
                        {formatMb(it.vram_mb)}
                      </strong>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--card)]">
                        <div
                          className="h-full"
                          style={{ width: `${vramBar}%`, background: it.vram_mb > 250 ? "var(--chart-2)" : "var(--chart-1)" }}
                        />
                      </div>
                    </div>
                    <div className="text-right font-semibold">{it.cpu_pct.toFixed(1)}%</div>
                    <div className="text-right">
                      {it.canClose ? (
                        <button
                          type="button"
                          onClick={() => (confirming ? void handleCloseTarget([it]) : setConfirmCloseKey(it.key))}
                          className={`rounded-lg border px-2 py-0.5 ${
                            confirming
                              ? "border-[var(--error)] bg-[var(--card)] font-bold text-[var(--error)]"
                              : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--error)]"
                          }`}
                        >
                          {confirming ? "Confirmar?" : "Fechar"}
                        </button>
                      ) : (
                        <span className="text-[var(--muted-foreground)]">Protegido</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ABA 4: VIGIA 3X/DIA */}
      {activeTab === "autonomy" && (
        <div className="anim-enter space-y-4">
          <div className="space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="hud-card-title">Vigia Contínuo 24/7 + Check-ins 3x ao Dia</h3>
              <div className="f-mono flex flex-wrap gap-1.5 text-[11px]">
                {["GPU < 82°C", "Hotspot < 95°C", "Fan Stall", "RAM < 88%"].map((lbl) => (
                  <span
                    key={lbl}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--content)] px-2.5 py-0.5"
                  >
                    <span className="pulse-dot h-2 w-2 rounded-full bg-[var(--success)] text-[var(--success)]" />
                    {lbl}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {(
                [
                  ["manha", "08:00 · MANHÃ", "Partida & Espaço", "Audita discos, RAM e processos abertos sem gastar IA em loop."],
                  ["tarde", "14:00 · TARDE", "Picos Térmicos", "Consolida máxima da RX 6600, Watts e uso de RAM."],
                  ["noite", "21:00 · NOITE", "Fechamento", "Entrega boletim do dia e sugere plano antes do descanso."],
                ] as const
              ).map(([sId, timeLabel, cardTitle, desc]) => (
                <div
                  key={sId}
                  className="tilt-surface flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--content)] p-3.5"
                >
                  <div>
                    <div className="f-mono text-xs font-bold text-[var(--primary)]">{timeLabel}</div>
                    <div className="f-hud mt-1 text-sm font-bold">{cardTitle}</div>
                    <p className="f-ui mt-1 text-xs text-[var(--muted-foreground)]">{desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSlotCheck(sId)}
                    className="f-hud w-full rounded-lg border border-[var(--primary)] bg-[var(--card)] py-1.5 text-xs font-semibold"
                  >
                    Simular {sId}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="f-hud text-sm font-bold uppercase">Timeline de Ocorrências</div>
              <div className="f-mono flex gap-1.5 text-xs">
                {(["all", "alert", "info"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setEvFilter(f)}
                    className={`rounded-lg border px-2.5 py-1 ${
                      evFilter === f ? "border-[var(--primary)] bg-[var(--content)]" : "border-[var(--border)] bg-[var(--content)]"
                    }`}
                  >
                    {f === "all" ? "Todos" : f === "alert" ? "Alertas" : "Check-ins"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              {viewState.alerts
                .filter((a) => evFilter === "all" || a.kind === evFilter)
                .map((a, idx) => (
                  <div key={idx} className="f-mono rounded-xl border border-[var(--border)] bg-[var(--content)] p-3 text-xs">
                    <strong>{a.title}</strong>
                    <div className="mt-0.5 text-[var(--muted-foreground)]">{a.msg}</div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 5: MINI OVERLAY 3D */}
      {activeTab === "overlay" && (
        <div className="anim-enter space-y-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="hud-card-title">Mini Overlay Flutuante 3D Interativo</h3>
            <div className="f-hud flex gap-1.5 text-xs">
              {(
                [
                  ["center", "Centro 3D"],
                  ["top", "Topo"],
                  ["corner", "Canto"],
                ] as const
              ).map(([pId, pLabel]) => (
                <button
                  key={pId}
                  type="button"
                  onClick={() => setOvPos(pId)}
                  className={`rounded-lg border px-2.5 py-1 ${
                    ovPos === pId ? "border-[var(--primary)] bg-[var(--content)]" : "border-[var(--border)] bg-[var(--content)]"
                  }`}
                >
                  {pLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="f-hud flex flex-wrap gap-4 text-xs">
            {(
              [
                ["gpu", "GPU"],
                ["fan", "Fan 3D & Watts"],
                ["cpu", "CPU"],
                ["ram", "RAM & VRAM"],
                ["spark", "Mini Onda Ao Vivo"],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ovOpts.includes(k)}
                  onChange={() =>
                    setOvOpts((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))
                  }
                />
                {lbl}
              </label>
            ))}
          </div>

          <div
            className={`flex min-h-[210px] rounded-2xl border border-dashed border-[var(--border)] bg-[var(--content)] p-5 transition-all duration-300 ${
              ovPos === "center"
                ? "items-center justify-center"
                : ovPos === "top"
                ? "items-start justify-center"
                : "items-end justify-end"
            }`}
          >
            <div className="tilt-surface float-hud-3d f-mono flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--primary)] bg-[var(--card)] px-5 py-3 text-xs shadow-lg">
              <div className="flex items-center gap-2 border-r border-[var(--border)] pr-3">
                <span className="pulse-dot h-2 w-2 rounded-full bg-[var(--success)] text-[var(--success)]" />
                <div className="fan-rotor sm" style={{ ["--fan-dur" as string]: fanDurCss }}>
                  <span className="blade b1" />
                  <span className="blade b2" />
                  <span className="blade b3" />
                </div>
                <span className="font-bold text-[var(--primary)]">J.A.R.V.I.S.</span>
              </div>
              {ovOpts.includes("gpu") && (
                <div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">GPU</div>
                  <strong>
                    {viewState.gpuUtil}% · {viewState.gpuTemp}°C
                  </strong>
                </div>
              )}
              {ovOpts.includes("fan") && (
                <div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">FAN / W</div>
                  <strong>
                    {viewState.gpuFan} RPM · {viewState.gpuWatts}W
                  </strong>
                </div>
              )}
              {ovOpts.includes("cpu") && (
                <div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">CPU</div>
                  <strong>
                    {viewState.cpuUtil.toFixed(1)}% · {viewState.cpuMhz} MHz
                  </strong>
                </div>
              )}
              {ovOpts.includes("ram") && (
                <div>
                  <div className="text-[10px] text-[var(--muted-foreground)]">RAM</div>
                  <strong>{viewState.ramPct.toFixed(0)}%</strong>
                </div>
              )}
              {ovOpts.includes("spark") && (
                <div className="flex h-6 items-end gap-0.5 border-l border-[var(--border)] pl-2">
                  {seriesRef.current.slice(-10).map((pt, i) => (
                    <span
                      key={i}
                      className="w-1.5 rounded-t-sm bg-[var(--primary)]"
                      style={{ height: `${Math.max(18, pt.g)}%` }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </ModuleShell>
  );
};
