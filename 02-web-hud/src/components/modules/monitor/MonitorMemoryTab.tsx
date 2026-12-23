import React, { useMemo, useState } from "react";
import { monitorApi, type MonitorProcessesResponse } from "@/api/monitor";
import { extractErrorMessage } from "@/components/modules/ModuleShell";
import {
  classifyProcessClient,
  formatMb,
  type MonitorViewState,
} from "@/components/modules/monitorData";
import type { FilteredProcessItem } from "@/components/modules/monitor/monitorTypes";

interface MonitorMemoryTabProps {
  viewState: MonitorViewState;
  liveProcData: MonitorProcessesResponse | null;
  isLive: boolean;
  offline: boolean;
  manualLab: boolean;
  vramTotal: number;
  vramPct: number;
  onRefreshLive: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const MonitorMemoryTab: React.FC<MonitorMemoryTabProps> = ({
  viewState,
  liveProcData,
  isLive,
  offline,
  manualLab,
  vramTotal,
  vramPct,
  onRefreshLive,
  onNotice,
  onError,
}) => {
  const [memResource, setMemResource] = useState<"all" | "vram" | "ram" | "optional">("all");
  const [memSort, setMemSort] = useState<"ram" | "vram" | "total" | "cpu">("ram");
  const [memMinMb, setMemMinMb] = useState(0);
  const [memQuery, setMemQuery] = useState("");
  const [memGroup, setMemGroup] = useState(true);
  const [memFreeze, setMemFreeze] = useState(false);
  const [confirmCloseKey, setConfirmCloseKey] = useState<string | null>(null);
  const [confirmBatchClose, setConfirmBatchClose] = useState(false);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);

  const filteredProcesses = useMemo(() => {
    const liveData = isLive && !offline && !manualLab && memGroup ? liveProcData : null;
    let items: FilteredProcessItem[] = [];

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
        const grouped = new Map<string, FilteredProcessItem>();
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

  async function handleCloseTarget(targets: FilteredProcessItem[]) {
    if (!targets.length) return;
    if (!isLive || offline) {
      setDismissedKeys((prev) => [
        ...prev,
        ...targets.map((t) => (memGroup ? t.name.toLowerCase() : `pid:${t.pids[0]}`)),
      ]);
      setConfirmCloseKey(null);
      setConfirmBatchClose(false);
      onNotice(`Simulação Preview: ${targets.length} item(ns) removido(s) da lista visual.`);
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
      onNotice(`Encerrado (${closed} PIDs): ~${formatMb(freedRam)} RAM e ~${formatMb(freedVram)} VRAM liberados.`);
      await onRefreshLive();
    } catch (err) {
      onError(extractErrorMessage(err, "Não foi possível encerrar o processo."));
    }
  }

  const totalRamMb = Math.max(1024, (viewState.ramTotal || 15.9) * 1024);

  return (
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
            className="f-mono w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)] sm:col-span-5"
          />
          <select
            value={memSort}
            onChange={(e) => setMemSort(e.target.value as typeof memSort)}
            className="f-hud w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 text-xs text-[var(--foreground)] sm:col-span-3"
          >
            <option value="ram">Ordenar: Maior RAM</option>
            <option value="vram">Ordenar: Maior VRAM</option>
            <option value="total">Ordenar: RAM + VRAM</option>
            <option value="cpu">Ordenar: Maior CPU %</option>
          </select>
          <select
            value={memMinMb}
            onChange={(e) => setMemMinMb(Number(e.target.value))}
            className="f-mono w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 text-xs text-[var(--foreground)] sm:col-span-2"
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
            className="f-hud w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--primary)] sm:col-span-2"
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
  );
};
