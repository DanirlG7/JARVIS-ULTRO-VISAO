import React, { useState } from "react";
import type { MonitorViewState } from "@/components/modules/monitorData";
import type { SeriesPoint } from "@/components/modules/monitor/monitorTypes";

export const MonitorAutonomyTab: React.FC<{
  viewState: MonitorViewState;
  onSlotCheck: (slot: "manha" | "tarde" | "noite") => void;
}> = ({ viewState, onSlotCheck }) => {
  const [evFilter, setEvFilter] = useState<"all" | "alert" | "info">("all");

  return (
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
                onClick={() => onSlotCheck(sId)}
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
  );
};

export const MonitorOverlayTab: React.FC<{
  viewState: MonitorViewState;
  fanDurCss: string;
  seriesRef: React.MutableRefObject<SeriesPoint[]>;
}> = ({ viewState, fanDurCss, seriesRef }) => {
  const [ovPos, setOvPos] = useState<"center" | "top" | "corner">("center");
  const [ovOpts, setOvOpts] = useState<string[]>(["gpu", "fan", "cpu", "ram", "spark"]);

  return (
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
  );
};
