import React, { useState } from "react";
import type { MonitorViewState } from "@/components/modules/monitorData";

interface MonitorMetricsTabProps {
  viewState: MonitorViewState;
  fanDurCss: string;
  vramPct: number;
}

export const MonitorMetricsTab: React.FC<MonitorMetricsTabProps> = ({
  viewState,
  fanDurCss,
  vramPct,
}) => {
  const [isoAngled, setIsoAngled] = useState(false);
  const [flipGpu, setFlipGpu] = useState(false);
  const [flipCpu, setFlipCpu] = useState(false);

  return (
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
  );
};
