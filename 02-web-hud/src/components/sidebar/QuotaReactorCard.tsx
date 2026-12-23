import React, { Suspense, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, Cpu, RefreshCw } from "lucide-react";
import type { QuotasResponse } from "@/api/client";
import { usePersona } from "@/context/PersonaThemeContext";

const LazyHoloCube = React.lazy(() =>
  import("@/components/cockpit/HoloCube").then((m) => ({ default: m.HoloCube }))
);

interface QuotaReactorCardProps {
  quotas: QuotasResponse | null;
  loadingQuotas: boolean;
  onRefreshQuotas: () => void;
  username: string;
}

function formatTokenCount(total: number): string {
  if (total >= 1_000_000) return `${(total / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (total >= 10_000) return `${(total / 1_000).toFixed(1).replace(".", ",")}k`;
  return total.toLocaleString("pt-BR");
}

function formatResetTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function handleReactorPointerMove(e: React.PointerEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const px = (e.clientX - rect.left) / rect.width;
  const py = (e.clientY - rect.top) / rect.height;
  e.currentTarget.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
  e.currentTarget.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  e.currentTarget.style.setProperty("--rx", `${((0.5 - py) * 7).toFixed(2)}deg`);
  e.currentTarget.style.setProperty("--ry", `${((px - 0.5) * 9).toFixed(2)}deg`);
  e.currentTarget.style.setProperty("--spot-opacity", "1");
}

function handleReactorPointerLeave(e: React.PointerEvent<HTMLDivElement>) {
  e.currentTarget.style.setProperty("--rx", "0deg");
  e.currentTarget.style.setProperty("--ry", "0deg");
  e.currentTarget.style.setProperty("--spot-opacity", "0");
}

export const QuotaReactorCard: React.FC<QuotaReactorCardProps> = ({
  quotas,
  loadingQuotas,
  onRefreshQuotas,
  username,
}) => {
  const { theme } = usePersona();
  const [expanded, setExpanded] = useState(true);
  const [showAllProviders, setShowAllProviders] = useState(false);
  const [openProvider, setOpenProvider] = useState<string | null>(null);

  const primaryNode = quotas?.nodes?.[0];
  const localOnline = quotas?.localOnline ?? false;
  const [pr, pg, pb] = theme.particleColors.primary;

  const sortedProviders = useMemo(() => {
    const visible = (quotas?.providers ?? []).filter((p) => p.status !== "DISABLED");
    return [...visible].sort((a, b) => {
      const aAlert = a.status === "COOLDOWN" ? 3 : a.burnRateAlert ? 2 : a.requestsUsedToday > 0 ? 1 : 0;
      const bAlert = b.status === "COOLDOWN" ? 3 : b.burnRateAlert ? 2 : b.requestsUsedToday > 0 ? 1 : 0;
      if (bAlert !== aAlert) return bAlert - aAlert;
      if ((b.utilizationRatio || 0) !== (a.utilizationRatio || 0)) {
        return (b.utilizationRatio || 0) - (a.utilizationRatio || 0);
      }
      return b.requestsUsedToday - a.requestsUsedToday;
    });
  }, [quotas?.providers]);

  const burnAlerts = useMemo(
    () => sortedProviders.filter((p) => p.burnRateAlert),
    [sortedProviders]
  );

  const maxLoadPct = useMemo(() => {
    let top = 0;
    for (const p of sortedProviders) {
      top = Math.max(top, Math.round((p.utilizationRatio || 0) * 100));
    }
    return Math.min(100, top);
  }, [sortedProviders]);

  const displayedProviders = showAllProviders ? sortedProviders : sortedProviders.slice(0, 4);
  const hiddenProvidersCount = Math.max(0, sortedProviders.length - displayedProviders.length);

  const totalTokens24h = quotas?.ledger24h
    ? quotas.ledger24h.totalTokensIn + quotas.ledger24h.totalTokensOut
    : 0;

  const ringRadius = 15;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringStroke =
    burnAlerts.length > 0 ? "#f59e0b" : localOnline ? `rgb(${pr}, ${pg}, ${pb})` : "#71717a";

  return (
    <div className="border-t border-white/[0.08] bg-black/45 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg px-1 py-1 text-left text-xs font-medium text-neutral-200 transition hover:bg-white/[0.05]"
        >
          <Cpu className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
          <span className="truncate">PC &amp; Cotas</span>
          {!expanded && (
            <span className="ml-1 inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-neutral-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  localOnline ? "bg-emerald-400" : "bg-neutral-500"
                }`}
              />
              {localOnline ? primaryNode?.state || "ONLINE" : "OFFLINE"}
            </span>
          )}
          {!expanded && burnAlerts.length > 0 && (
            <AlertTriangle
              aria-label="Há alertas de consumo"
              className="h-3.5 w-3.5 shrink-0 text-amber-400"
            />
          )}
          <ChevronDown
            aria-hidden="true"
            className={`ml-auto h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform duration-200 ${
              expanded ? "" : "-rotate-90"
            }`}
          />
        </button>
        <button
          type="button"
          onClick={onRefreshQuotas}
          disabled={loadingQuotas}
          aria-label="Atualizar status e cotas"
          title="Atualizar status e cotas"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingQuotas ? "animate-spin" : ""}`} />
        </button>
      </div>

      {expanded && (
        <div className="mt-2 space-y-2.5">
          {/* Reactor Card 3D tilt-reactive com mini célula orbital */}
          <div
            onPointerMove={handleReactorPointerMove}
            onPointerLeave={handleReactorPointerLeave}
            className="sidebar-reactor-tilt rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-xs"
          >
            <div className="relative z-10 flex items-center gap-2.5">
              <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                <svg
                  viewBox="0 0 36 36"
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1 h-11 w-11 -rotate-90 opacity-85"
                >
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r={ringRadius}
                    fill="none"
                    stroke={ringStroke}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringCirc * (1 - Math.max(maxLoadPct, localOnline ? 8 : 0) / 100)}
                    className="transition-all duration-500"
                  />
                </svg>
                <Suspense
                  fallback={
                    <div className="h-9 w-9 rounded-xl border border-white/10 bg-white/[0.04]" />
                  }
                >
                  <LazyHoloCube />
                </Suspense>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-neutral-200">
                    {primaryNode?.nodeName || "pc-local"}
                  </span>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] font-medium ${
                      localOnline ? "text-emerald-400" : "text-neutral-400"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        localOnline ? "pulse-dot bg-emerald-400 text-emerald-400" : "bg-neutral-500"
                      }`}
                    />
                    {localOnline ? primaryNode?.state || "ONLINE" : "OFFLINE"}
                  </span>
                </div>
                {quotas?.ledger24h ? (
                  <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-neutral-400">
                    24h: {quotas.ledger24h.totalCalls} chamadas · {formatTokenCount(totalTokens24h)} tok
                    {quotas.ledger24h.total429 > 0 ? ` · ${quotas.ledger24h.total429}× 429` : ""}
                  </p>
                ) : (
                  <p className="mt-0.5 font-mono text-[10px] text-neutral-500">
                    Pico de cota: {maxLoadPct}%
                  </p>
                )}
              </div>
            </div>
          </div>

          {burnAlerts.length > 0 && (
            <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Alerta de consumo (&ge;80%): {burnAlerts.map((b) => b.providerName).join(", ")}
              </span>
            </div>
          )}

          {sortedProviders.length > 0 && (
            <div className="space-y-1">
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1.5">
                {displayedProviders.map((p) => {
                  const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
                  const isCooling = p.status === "COOLDOWN";
                  const isOpen = openProvider === p.providerName;
                  const fillColor = isCooling
                    ? "bg-red-500"
                    : p.burnRateAlert
                    ? "bg-amber-400"
                    : undefined;

                  return (
                    <div
                      key={p.providerName}
                      className={`rounded-lg border transition ${
                        isOpen
                          ? "border-white/15 bg-white/[0.045]"
                          : "border-transparent hover:bg-white/[0.03]"
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenProvider((prev) =>
                            prev === p.providerName ? null : p.providerName
                          )
                        }
                        className="w-full space-y-1 px-1.5 py-1 text-left"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                          <span className="truncate text-neutral-300" title={p.providerName}>
                            {p.providerName}
                          </span>
                          <span
                            className={`shrink-0 tabular-nums ${
                              isCooling
                                ? "text-red-400"
                                : p.burnRateAlert
                                ? "text-amber-300"
                                : p.requestsUsedToday > 0
                                ? "text-neutral-200"
                                : "text-neutral-500"
                            }`}
                          >
                            {isCooling
                              ? "COOLDOWN"
                              : p.dailyRequestLimit
                              ? `${p.requestsUsedToday}/${p.dailyRequestLimit}`
                              : `${p.requestsUsedToday} req`}
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${fillColor || ""}`}
                            style={{
                              width: `${Math.max(pct, p.requestsUsedToday > 0 ? 3 : 0)}%`,
                              backgroundColor: fillColor ? undefined : `rgb(${pr}, ${pg}, ${pb})`,
                            }}
                          />
                        </div>
                      </button>

                      {isOpen && (
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-white/[0.06] px-2 py-1.5 font-mono text-[9.5px] tabular-nums text-neutral-400">
                          <span>Tier: {p.tier}</span>
                          <span className="text-right">Reset: {formatResetTime(p.resetAt)}</span>
                          <span>RPM: {p.rpmLimit ?? "—"}</span>
                          <span className="text-right">
                            Tok: {formatTokenCount(p.tokensUsedToday || 0)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {(hiddenProvidersCount > 0 || showAllProviders) && sortedProviders.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllProviders((prev) => !prev)}
                  className="w-full rounded-lg py-1 text-center text-[11px] text-neutral-400 transition hover:bg-white/[0.05] hover:text-neutral-200"
                >
                  {showAllProviders
                    ? "Mostrar menos provedores"
                    : hiddenProvidersCount === 1
                    ? "Ver mais 1 provedor"
                    : `Ver mais ${hiddenProvidersCount} provedores`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-2 text-xs">
        <span className="truncate font-mono text-[11px] text-neutral-400">{username}</span>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-neutral-400">
          Acesso direto · 127.0.0.1
        </span>
      </div>
    </div>
  );
};
