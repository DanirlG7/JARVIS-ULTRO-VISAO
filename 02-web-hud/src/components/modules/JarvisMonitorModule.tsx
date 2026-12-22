import React, { useCallback, useEffect, useState } from "react";
import { Activity, Bell, Check, Flame, HardDrive, Power, RefreshCw, WifiOff, XCircle } from "lucide-react";
import {
  monitorApi,
  type MonitorBriefing,
  MonitorOfflineError,
  type MonitorProcessesResponse,
  type MonitorTelemetrySnapshot,
  type MonitorWatcherAlert,
} from "@/api/monitor";
import { extractErrorMessage, MetricTile, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";

interface JarvisMonitorModuleProps {
  onClose: () => void;
}

type ProcessFilter = "all" | "ram" | "vram" | "optional";

function tempTone(temp: number | null): "default" | "good" | "warn" | "danger" {
  if (temp === null) return "default";
  if (temp >= 85) return "danger";
  if (temp >= 72) return "warn";
  return "good";
}

function pctTone(pct: number | null): "default" | "good" | "warn" | "danger" {
  if (pct === null) return "default";
  if (pct >= 90) return "danger";
  if (pct >= 75) return "warn";
  return "good";
}

function formatTemp(value: number | null): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(0)} °C` : "n/d";
}

export const JarvisMonitorModule: React.FC<JarvisMonitorModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:monitor");
  const [status, setStatus] = useState<MonitorTelemetrySnapshot | null>(null);
  const [processes, setProcesses] = useState<MonitorProcessesResponse | null>(null);
  const [events, setEvents] = useState<MonitorWatcherAlert[]>([]);
  const [briefing, setBriefing] = useState<MonitorBriefing | null>(null);
  const [filter, setFilter] = useState<ProcessFilter>("all");
  const [sortBy, setSortBy] = useState<"ram" | "vram" | "cpu">("ram");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmCloseKey, setConfirmCloseKey] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [snap, proc, evs, brief] = await Promise.all([
          monitorApi.getStatus(),
          monitorApi.getProcesses(filter, sortBy),
          monitorApi.getEvents(),
          monitorApi.getBriefing(),
        ]);
        setStatus(snap);
        setProcesses(proc);
        setEvents(evs);
        setBriefing(brief);
        setOffline(false);
        setError(null);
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
    [filter, sortBy]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    if (!autoRefresh || offline) return;
    const id = window.setInterval(() => {
      void loadAll(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, offline, loadAll]);

  async function handlePowerPlan(planName: string) {
    setBusyAction(`plan:${planName}`);
    setError(null);
    setNotice(null);
    try {
      const res = await monitorApi.changePowerPlan(planName);
      setNotice(res.message || `Plano alterado para ${planName}.`);
      await loadAll(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Falha ao trocar plano de energia."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCloseProcess(appName: string) {
    setBusyAction(`proc:${appName}`);
    setError(null);
    setNotice(null);
    try {
      const res = await monitorApi.closeApp(appName);
      setConfirmCloseKey(null);
      setNotice(
        `${res.message} (RAM liberada: ${res.freed_ram_mb.toFixed(0)} MB, VRAM: ${res.freed_vram_mb.toFixed(0)} MB)`
      );
      await loadAll(true);
    } catch (err) {
      setError(extractErrorMessage(err, `Não foi possível encerrar ${appName}.`));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAckEvents() {
    setBusyAction("ack-events");
    try {
      const res = await monitorApi.ackEvents();
      setNotice(`${res.acknowledged} alerta(s) de hardware reconhecido(s).`);
      await loadAll(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Falha ao reconhecer alertas."));
    } finally {
      setBusyAction(null);
    }
  }

  const unackedEvents = events.filter((e) => !e.acknowledged);

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void loadAll(false)}
      onClose={onClose}
      badge={
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
            offline
              ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          <Activity className="h-2.5 w-2.5" />
          {offline ? "127.0.0.1:8765 offline" : status?.lhm_connected ? "LHM ao vivo" : "Telemetria básica"}
        </span>
      }
      headerExtra={
        !offline && (
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] transition ${
              autoRefresh
                ? "border-cyan-500/35 bg-cyan-500/10 text-cyan-200"
                : "border-white/10 bg-white/[0.03] text-neutral-400 hover:text-white"
            }`}
          >
            <RefreshCw className={`h-3 w-3 ${autoRefresh ? "animate-spin" : ""}`} />
            <span>{autoRefresh ? "Auto 5s" : "Pausado"}</span>
          </button>
        )
      }
    >
      {offline ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-4 text-xs text-amber-100">
          <div className="flex items-center gap-2 font-semibold text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>jarvis-pc-monitor não respondeu em 127.0.0.1:8765</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-neutral-300">
            Para leitura ao vivo de temperaturas (CPU/GPU Edge & Hotspot), fan RPM, processos e planos de energia,
            execute <code className="font-mono text-amber-200">jarvis-pc-monitor\iniciar_monitor.bat</code> no Windows
            e clique em <strong>Tentar novamente</strong>.
          </p>
          <button
            type="button"
            onClick={() => void loadAll(false)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          {status && (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <MetricTile
                  label={`CPU · ${status.cpu.logical_cores} threads`}
                  value={`${status.cpu.utilization_pct.toFixed(1)}% · ${formatTemp(status.cpu.temp_c)}`}
                  detail={`${status.cpu.current_mhz ?? "n/d"} MHz${
                    status.cpu.power_watts !== null ? ` · ${status.cpu.power_watts.toFixed(1)} W` : ""
                  } · ${status.cpu.name}`}
                  tone={tempTone(status.cpu.temp_c)}
                  progressPct={status.cpu.utilization_pct}
                />

                <MetricTile
                  label={`GPU · ${status.gpu.available ? status.gpu.name : "Indisponível"}`}
                  value={
                    status.gpu.available
                      ? `${status.gpu.utilization_pct?.toFixed(0) ?? "0"}% · ${formatTemp(status.gpu.temp_edge_c)}`
                      : "Sem GPU"
                  }
                  detail={
                    status.gpu.available
                      ? `Hotspot ${formatTemp(status.gpu.temp_hotspot_c)} · VRAM ${
                          status.gpu.vram_used_mb?.toFixed(0) ?? 0
                        }/${status.gpu.vram_total_mb?.toFixed(0) ?? 0} MB · Fan ${status.gpu.fan_rpm ?? 0} RPM`
                      : status.gpu.source
                  }
                  tone={tempTone(status.gpu.temp_hotspot_c ?? status.gpu.temp_edge_c)}
                  progressPct={status.gpu.vram_percent}
                />

                <MetricTile
                  label="Memória RAM"
                  value={`${status.memory.used_gb.toFixed(1)} / ${status.memory.total_gb.toFixed(1)} GB`}
                  detail={`${status.memory.percent.toFixed(0)}% em uso · ${status.memory.available_gb.toFixed(1)} GB livres`}
                  tone={pctTone(status.memory.percent)}
                  progressPct={status.memory.percent}
                />

                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                    <Power className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Plano de Energia</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-white">
                    {status.power_plan.name}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {status.power_plan.available_plans.slice(0, 3).map((plan) => {
                      const isCurrent = plan.guid === status.power_plan.guid || plan.name === status.power_plan.name;
                      return (
                        <button
                          key={plan.guid}
                          type="button"
                          disabled={isCurrent || busyAction !== null}
                          onClick={() => void handlePowerPlan(plan.name)}
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] transition ${
                            isCurrent
                              ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-100"
                              : "border-white/10 bg-black/40 text-neutral-300 hover:border-white/25 hover:text-white disabled:opacity-50"
                          }`}
                        >
                          {plan.name.replace("Alto desempenho", "Alto").replace("Equilibrado", "Equil.")}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {status.disks.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                  <span className="text-[11px] font-medium text-neutral-300">Discos:</span>
                  {status.disks.map((d) => (
                    <span
                      key={d.mount}
                      className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 font-mono text-[11px] text-neutral-200"
                    >
                      {d.mount} {d.used_gb.toFixed(0)}/{d.total_gb.toFixed(0)} GB ({d.percent.toFixed(0)}%)
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          {briefing && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium text-white">
                  <Flame className="h-3.5 w-3.5 text-cyan-300" />
                  <span>{briefing.headline}</span>
                </div>
                <span className="rounded-full border border-white/10 bg-black/40 px-2 py-0.5 text-[10px] uppercase text-neutral-300">
                  {briefing.health_status}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-neutral-300">{briefing.speech_summary}</p>
            </div>
          )}

          {unackedEvents.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-medium text-amber-200">
                  <Bell className="h-3.5 w-3.5" />
                  <span>{unackedEvents.length} alerta(s) de fiscalização pendente(s)</span>
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleAckEvents()}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-black/40 px-2 py-0.5 text-[11px] text-amber-100 hover:bg-black/70"
                >
                  <Check className="h-3 w-3" />
                  Reconhecer
                </button>
              </div>
              <ul className="mt-1.5 space-y-1 text-[11px] text-amber-100/90">
                {unackedEvents.slice(0, 3).map((ev) => (
                  <li key={ev.id}>
                    <strong>{ev.title}:</strong> {ev.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {processes && (
            <div className="rounded-xl border border-white/10 bg-black/35">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ["all", "Todos"],
                      ["ram", "RAM"],
                      ["vram", "VRAM"],
                      ["optional", `Fecháveis (${processes.optional_count})`],
                    ] as Array<[ProcessFilter, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={`rounded-lg px-2 py-1 text-[11px] transition ${
                        filter === id
                          ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/35"
                          : "text-neutral-400 hover:bg-white/5 hover:text-white border border-transparent"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                  <span>Ordenar:</span>
                  {(["ram", "vram", "cpu"] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setSortBy(col)}
                      className={`rounded px-1.5 py-0.5 uppercase ${
                        sortBy === col ? "bg-white/15 text-white" : "hover:text-neutral-200"
                      }`}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-52 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-[#0b0d16] text-neutral-400">
                    <tr>
                      <th className="px-3 py-1.5 font-medium">Processo</th>
                      <th className="px-2 py-1.5 text-right font-medium">RAM</th>
                      <th className="px-2 py-1.5 text-right font-medium">VRAM</th>
                      <th className="px-2 py-1.5 text-right font-medium">CPU</th>
                      <th className="px-3 py-1.5 text-right font-medium">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {processes.items.slice(0, 12).map((item) => {
                      const canClose = item.can_close && item.category !== "protected";
                      const isConfirming = confirmCloseKey === item.key;
                      return (
                        <tr key={item.key} className="hover:bg-white/[0.03]">
                          <td className="px-3 py-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-neutral-100">{item.name}</span>
                              {item.process_count > 1 && (
                                <span className="text-[10px] text-neutral-500">×{item.process_count}</span>
                              )}
                              <span
                                className={`rounded px-1 py-0.5 text-[9px] uppercase ${
                                  item.category === "optional"
                                    ? "bg-cyan-500/15 text-cyan-300"
                                    : item.category === "protected"
                                    ? "bg-neutral-800 text-neutral-400"
                                    : "bg-white/10 text-neutral-300"
                                }`}
                              >
                                {item.category}
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-neutral-300">
                            {item.ram_mb.toFixed(0)} MB
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-neutral-300">
                            {item.vram_mb.toFixed(0)} MB
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-neutral-300">
                            {item.cpu_pct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            {canClose ? (
                              isConfirming ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => void handleCloseProcess(item.name)}
                                    className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-red-500"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCloseKey(null)}
                                    className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-neutral-300"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCloseKey(item.key)}
                                  className="inline-flex items-center gap-1 rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-200"
                                >
                                  <XCircle className="h-3 w-3" />
                                  Encerrar
                                </button>
                              )
                            ) : (
                              <span className="text-[10px] text-neutral-600">Protegido</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </ModuleShell>
  );
};
