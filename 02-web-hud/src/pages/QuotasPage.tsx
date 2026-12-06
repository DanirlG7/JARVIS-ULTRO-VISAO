import React, { useCallback, useEffect, useState } from "react";
import {
  CACHE_KEYS,
  fetchQuotas,
  HudApiError,
  readCachedSnapshot,
  type QuotaSummary,
  type QuotasResponse,
} from "../api/client";

interface QuotasPageProps {
  onNetworkStatus: (offline: boolean) => void;
  onUnauthorized: () => void;
}

const STATE_BADGE: Record<string, string> = {
  IDLE: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  ACTIVE: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  WORK: "border-blue-500/40 bg-blue-500/15 text-blue-300",
  GAMING: "border-red-500/40 bg-red-500/15 text-red-300",
  ECO: "border-amber-500/40 bg-amber-500/15 text-amber-300",
};

export const QuotasPage: React.FC<QuotasPageProps> = ({ onNetworkStatus, onUnauthorized }) => {
  const [data, setData] = useState<QuotasResponse | null>(() =>
    readCachedSnapshot<QuotasResponse>(CACHE_KEYS.quotas),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuotas = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchQuotas();
      setData(res);
      onNetworkStatus(false);
    } catch (err) {
      if (err instanceof HudApiError) {
        if (err.status === 401) {
          onUnauthorized();
          return;
        }
        onNetworkStatus(err.offline);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Erro ao carregar cotas");
      }
    } finally {
      setLoading(false);
    }
  }, [onNetworkStatus, onUnauthorized]);

  useEffect(() => {
    void loadQuotas();
  }, [loadQuotas]);

  const renderProviderCard = (p: QuotaSummary) => {
    const pct = Math.min(100, Math.round(p.utilizationRatio * 100));
    return (
      <div
        key={p.providerName}
        className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-slate-100">{p.providerName}</div>
          <div className="flex items-center gap-1.5">
            {p.burnRateAlert && (
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                ALERTA 80%
              </span>
            )}
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                p.status === "ACTIVE"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : p.status === "COOLDOWN"
                    ? "bg-amber-500/20 text-amber-300"
                    : "bg-slate-800 text-slate-400"
              }`}
            >
              {p.status}
            </span>
          </div>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-400">
          <div>
            RPD:{" "}
            <span className="text-slate-200">
              {p.requestsUsedToday ?? 0} / {p.dailyRequestLimit ?? "N/A"}
            </span>
          </div>
          <div>
            Tokens:{" "}
            <span className="text-slate-200">
              {p.tokensUsedToday ?? 0} /{" "}
              {p.dailyTokenLimitInformed ? p.dailyTokenLimit : "Nao informado"}
            </span>
          </div>
          <div>RPM: {p.rpmLimit ?? "N/A"}</div>
          <div>TPM: {p.tpmLimit ?? "N/A"}</div>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full ${
              pct >= 80 ? "bg-amber-400" : "bg-cyan-400"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">Estado do PC &amp; Worker Local</h2>
            <p className="text-xs text-slate-400">
              Horario Cuiaba: {data?.serverTimeCuiaba ?? "—"} • TTL de heartbeat: 90s
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadQuotas()}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:opacity-50"
          >
            {loading ? "Atualizando..." : "Atualizar"}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data?.nodes && data.nodes.length > 0 ? (
            data.nodes.map((node) => {
              const badgeClass = node.online
                ? STATE_BADGE[node.state] ?? "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
                : "border-slate-700 bg-slate-800 text-slate-400";
              return (
                <div
                  key={node.nodeName}
                  className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-100">{node.nodeName}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                      {node.online ? node.state : "OFFLINE"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    Ultimo heartbeat: {node.lastSeen}
                  </p>
                </div>
              );
            })
          ) : (
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-400">
              Nenhum heartbeat recebido do worker Windows ainda (`node_heartbeat` vazio).
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <h2 className="text-base font-bold text-white">FinOps // Pool de Provedores</h2>
        <p className="mt-1 text-xs text-slate-400">
          Dados sensiveis usam estritamente LOCAL; PAID permanece DISABLED (meta R$ 0,00).
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data?.providers?.map(renderProviderCard)}
        </div>
      </section>
    </div>
  );
};
