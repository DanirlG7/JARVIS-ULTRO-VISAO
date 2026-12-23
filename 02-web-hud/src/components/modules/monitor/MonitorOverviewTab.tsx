import React, { useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import type { MonitorBriefing, MonitorDiskMetrics } from "@/api/monitor";
import type { MonitorViewState } from "@/components/modules/monitorData";
import {
  arcOffset,
  SERIES_META,
  type SeriesKey,
  type SeriesPoint,
} from "@/components/modules/monitor/monitorTypes";

interface MonitorOverviewTabProps {
  viewState: MonitorViewState;
  fanDurCss: string;
  primaryDisk: MonitorDiskMetrics;
  seriesRef: React.MutableRefObject<SeriesPoint[]>;
  liveBriefing: MonitorBriefing | null;
  isLive: boolean;
  offline: boolean;
  slot: "sob_demanda" | "manha" | "tarde" | "noite";
  speechText: string;
  onPowerPlan: (planName: string) => void;
  onNavigateMemory: () => void;
  onSpeak: () => void;
  onSlotCheck: (slot: "manha" | "tarde" | "noite") => void;
}

export const MonitorOverviewTab: React.FC<MonitorOverviewTabProps> = ({
  viewState,
  fanDurCss,
  primaryDisk,
  seriesRef,
  liveBriefing,
  isLive,
  offline,
  slot,
  speechText,
  onPowerPlan,
  onNavigateMemory,
  onSpeak,
  onSlotCheck,
}) => {
  const [activeSeries, setActiveSeries] = useState<SeriesKey[]>(["g", "t", "c", "r"]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chartCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoverIdxRef = useRef<number | null>(null);
  hoverIdxRef.current = hoverIdx;
  const activeSeriesRef = useRef<SeriesKey[]>(activeSeries);
  activeSeriesRef.current = activeSeries;

  // Curva Holográfica 60fps Canvas (#proto-chart do jarvis-pc-monitor)
  useEffect(() => {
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
  }, [seriesRef]);

  const hoverPoint = hoverIdx !== null ? seriesRef.current[hoverIdx] : null;
  const threadPeak = Math.min(99, Math.max(8, Math.round(viewState.cpuUtil + 14)));

  return (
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
                onChange={(e) => onPowerPlan(e.target.value)}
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
              onClick={onNavigateMemory}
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
                  onClick={onSpeak}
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
                  onClick={() => onSlotCheck(sId)}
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
  );
};
