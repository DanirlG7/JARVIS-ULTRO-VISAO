import React, { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { QuotasResponse, TelegramStatusSnapshot, WorkerTaskView } from "@/api/client";
import {
  DEMO_ASSET_CLASSES,
  DEMO_GOALS,
  formatBRL,
  formatCompactBRL,
  projectGoalDate,
} from "@/components/modules/ultron/openFinanceMockData";
import {
  DonutChartSvg,
  FinOpsGaugeSvg,
  MoneyText,
} from "@/components/modules/ultron/OpenFinanceCharts";

export const OpenFinanceInvestmentsTab: React.FC<{ hideValues: boolean }> = ({ hideValues }) => {
  const [selectedClass, setSelectedClass] = useState<string | null>(null);
  const [goalMonthly, setGoalMonthly] = useState<Record<string, number>>(() =>
    DEMO_GOALS.reduce((acc, g) => ({ ...acc, [g.id]: g.monthlyContribution }), {})
  );

  const totalInvested = DEMO_ASSET_CLASSES.reduce((s, a) => s + a.value, 0);
  const visibleItems = selectedClass
    ? DEMO_ASSET_CLASSES.filter((a) => a.id === selectedClass)
    : DEMO_ASSET_CLASSES;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-6 px-1 pt-2">
        <div>
          <p className="text-xs text-zinc-400">Carteira total investida</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="text-[36px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[44px]">
              <MoneyText
                value={totalInvested}
                hideValues={hideValues}
                decimalsClassName="font-normal text-zinc-500"
              />
            </span>
            <span className="of-num rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] px-2.5 py-0.5 text-[11.5px] font-medium text-emerald-300">
              +11,8% em 12 meses
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-8 text-xs">
          <div>
            <div className="text-zinc-400">Rendimento no mês</div>
            <div className="mt-0.5 text-[18px] font-semibold text-emerald-300">
              <MoneyText
                value={412.6}
                hideValues={hideValues}
                showPlus
                decimalsClassName="font-normal text-emerald-400/70"
              />
            </div>
          </div>
          <div>
            <div className="text-zinc-400">Renda passiva</div>
            <div className="mt-0.5 text-[18px] font-semibold text-zinc-100">
              <MoneyText
                value={286.4}
                hideValues={hideValues}
                decimalsClassName="font-normal text-zinc-500"
              />
              <span className="ml-0.5 text-xs font-normal text-zinc-400">/mês</span>
            </div>
          </div>
        </div>
      </section>

      {/* Side-by-side at lg (>=1024px) with thin monochrome allocation ring */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="of-glass rounded-3xl p-5 sm:p-6 lg:col-span-5">
          <div className="mb-5 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Alocação</h2>
            {selectedClass ? (
              <button
                type="button"
                onClick={() => setSelectedClass(null)}
                className="text-xs text-zinc-400 underline-offset-4 transition hover:text-white hover:underline"
              >
                Limpar filtro
              </button>
            ) : (
              <span className="text-[11px] text-zinc-400">Clique para filtrar</span>
            )}
          </div>

          <div className="flex flex-col items-center gap-6">
            <DonutChartSvg
              size={156}
              strokeWidth={6}
              centerEyebrow="Carteira"
              centerValue={formatCompactBRL(totalInvested, hideValues)}
              activeId={selectedClass}
              onSelect={(id) => setSelectedClass((prev) => (prev === id ? null : id))}
              segments={DEMO_ASSET_CLASSES.map((a) => ({
                id: a.id,
                label: a.name,
                percent: a.percent,
                color: a.color,
              }))}
            />
            <div className="w-full divide-y divide-white/[0.06]">
              {DEMO_ASSET_CLASSES.map((cls) => {
                const active = selectedClass === cls.id;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClass((prev) => (prev === cls.id ? null : cls.id))}
                    className={`flex w-full items-center gap-3 py-2.5 text-left text-xs transition-opacity ${
                      selectedClass && !active ? "opacity-35 hover:opacity-100" : "opacity-100"
                    }`}
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cls.color }} />
                    <span className="flex-1 truncate text-zinc-200">{cls.name}</span>
                    <span className="of-num font-semibold text-white">{cls.percent}%</span>
                    <MoneyText
                      value={cls.value}
                      hideValues={hideValues}
                      className="w-[88px] text-right text-zinc-400"
                      decimalsClassName="text-zinc-500"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="of-glass flex flex-col rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Metas e simulador de aporte</h2>
              <p className="text-xs text-zinc-400">Ajuste o aporte mensal para recalcular o prazo</p>
            </div>
            <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-zinc-300">
              {DEMO_GOALS.length} ativas
            </span>
          </div>

          <div className="flex flex-1 flex-col justify-between divide-y divide-white/[0.06]">
            {DEMO_GOALS.map((g) => {
              const monthly = goalMonthly[g.id] ?? g.monthlyContribution;
              const pct = Math.min(100, Math.round((g.current / g.target) * 100));
              return (
                <div key={g.id} className="space-y-3 py-4 first:pt-1 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold text-zinc-100">{g.name}</div>
                      <div className="mt-0.5 text-[11px] text-zinc-400">{g.note}</div>
                    </div>
                    <span
                      className="of-num shrink-0 text-sm font-semibold"
                      style={{ color: pct >= 75 ? "#6ee7b7" : "#f4f4f5" }}
                    >
                      {pct}%
                    </span>
                  </div>

                  <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: g.color }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="of-num text-zinc-400">
                      <span className="font-medium text-zinc-200">{formatBRL(g.current, hideValues)}</span>
                      <span className="mx-1.5 text-zinc-600">/</span>
                      {formatBRL(g.target, hideValues)}
                    </span>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-0.5">
                        <button
                          type="button"
                          aria-label={`Reduzir aporte de ${g.name}`}
                          onClick={() =>
                            setGoalMonthly((prev) => ({ ...prev, [g.id]: Math.max(100, monthly - 100) }))
                          }
                          className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="of-num min-w-[82px] text-center text-[11.5px] font-medium text-zinc-100">
                          {hideValues ? "••••" : `R$ ${monthly.toLocaleString("pt-BR")}/mês`}
                        </span>
                        <button
                          type="button"
                          aria-label={`Aumentar aporte de ${g.name}`}
                          onClick={() => setGoalMonthly((prev) => ({ ...prev, [g.id]: monthly + 100 }))}
                          className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="of-num min-w-[92px] text-right text-[11px] text-zinc-400">
                        prev. {projectGoalDate(g.current, g.target, monthly)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Balanced-density Positions table with inline % bar */}
      <section className="of-glass rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Posições {selectedClass ? "(filtradas)" : ""}
          </h2>
          <span className="text-xs text-zinc-400">
            {visibleItems.reduce((s, c) => s + c.items.length, 0)} ativos
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] text-zinc-400">
                <th className="py-2.5 pr-4 font-medium">Ativo</th>
                <th className="py-2.5 pr-4 font-medium">Classe</th>
                <th className="w-[140px] py-2.5 pr-4 font-medium">Peso</th>
                <th className="py-2.5 pr-4 font-medium">Liquidez</th>
                <th className="py-2.5 pr-4 text-right font-medium">Renda mensal</th>
                <th className="py-2.5 text-right font-medium">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.045]">
              {visibleItems.flatMap((cls) =>
                cls.items.map((item) => (
                  <tr key={item.ticker} className="transition hover:bg-white/[0.025]">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-md border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] font-medium text-zinc-200">
                          {item.ticker}
                        </span>
                        <span className="font-medium text-zinc-100">{item.name}</span>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-zinc-400">{cls.name}</td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, item.sharePct * 2)}%`,
                              backgroundColor: cls.color,
                            }}
                          />
                        </div>
                        <span className="of-num w-9 text-right text-[11px] text-zinc-400">
                          {item.sharePct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-[11px] text-zinc-300">{cls.liquidity}</td>
                    <td className="py-3.5 pr-4 text-right">
                      {item.monthlyIncome > 0 ? (
                        <MoneyText
                          value={item.monthlyIncome}
                          hideValues={hideValues}
                          className="text-emerald-300"
                          decimalsClassName="text-emerald-400/65"
                        />
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                    <td className="py-3.5 text-right">
                      <MoneyText
                        value={item.value}
                        hideValues={hideValues}
                        className="font-semibold text-white"
                        decimalsClassName="font-normal text-zinc-500"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

interface RealFinOpsTabProps {
  quotasData: QuotasResponse | null;
  telegramStatus: TelegramStatusSnapshot | null;
  workerTasks: WorkerTaskView[];
  loading: boolean;
}

export const OpenFinanceRealFinOpsTab: React.FC<RealFinOpsTabProps> = ({
  quotasData,
  telegramStatus,
  workerTasks,
  loading,
}) => {
  const [windowMode, setWindowMode] = useState<"24h" | "7d">("24h");
  const providers = quotasData?.providers || [];
  const nodes = quotasData?.nodes || [];
  const primaryNode = nodes.find((n) => n.online) || nodes[0] || null;
  const activeCount = providers.filter((p) => p.status === "ACTIVE").length;
  const burnAlerts = providers.filter((p) => p.burnRateAlert).length;
  const peakProvider = providers.reduce<(typeof providers)[number] | null>((best, curr) => {
    if (!best || (curr.utilizationRatio || 0) > (best.utilizationRatio || 0)) return curr;
    return best;
  }, null);
  const peakPct = Math.min(100, Math.round((peakProvider?.utilizationRatio || 0) * 100));
  const activeLedger = windowMode === "24h" ? quotasData?.ledger24h : quotasData?.ledger7d;

  return (
    <div className="space-y-6">
      <section className="of-glass rounded-3xl p-6">
        <div className="flex flex-col items-center gap-6 lg:flex-row">
          <div className="flex shrink-0 items-center justify-center px-2">
            <FinOpsGaugeSvg
              peakPct={peakPct}
              providerLabel={peakProvider?.providerName || "Sem pico registrado"}
            />
          </div>

          <div className="w-full min-w-0 flex-1 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">FinOps de IA e cotas em tempo real</h2>
                <p className="text-xs text-zinc-400">
                  {primaryNode
                    ? `${primaryNode.nodeName} conectado em estado ${primaryNode.state}`
                    : loading
                    ? "Carregando telemetria do núcleo..."
                    : "PC local offline"}
                </p>
              </div>
              <span
                className={`of-num rounded-full border px-3 py-1 text-xs font-medium ${
                  burnAlerts > 0
                    ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
                    : "border-emerald-400/20 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {burnAlerts > 0 ? `Alerta de consumo (${peakPct}%)` : `Folga operacional (${peakPct}%)`}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400">Teto de segurança (80%)</span>
                <span className="of-num text-zinc-200">
                  {activeLedger
                    ? `${activeLedger.totalTokensIn.toLocaleString("pt-BR")} entrada · ${activeLedger.totalTokensOut.toLocaleString("pt-BR")} saída · ${activeLedger.total429} erro 429`
                    : "Sem chamadas na janela"}
                </span>
              </div>
              <div className="relative h-[3px] w-full rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full transition-all duration-700"
                  style={{
                    width: `${Math.max(peakPct > 0 ? 2 : 0, peakPct)}%`,
                    backgroundColor: peakPct >= 80 ? "#e11d48" : "#34d399",
                  }}
                />
                <span className="absolute -top-[3px] bottom-[-3px] left-[80%] w-[1.5px] rounded-full bg-rose-400" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-white/[0.06] pt-4 text-xs sm:grid-cols-4">
              <div>
                <div className="text-zinc-400">Inferência local</div>
                <div className="mt-0.5 font-medium text-emerald-300">
                  {quotasData?.localOnline ? "RX 6600 ativa" : "Indisponível"}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Pool ativo</div>
                <div className="of-num mt-0.5 font-medium text-zinc-100">
                  {activeCount} / {providers.length}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Telegram</div>
                <div className="mt-0.5 text-zinc-200">
                  {telegramStatus?.configured ? "Configurado" : "Desativado"}
                </div>
              </div>
              <div>
                <div className="text-zinc-400">Fila do worker</div>
                <div className="of-num mt-0.5 font-medium text-zinc-100">{workerTasks.length} itens</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="of-glass rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Consumo por provedor</h3>
            <p className="font-mono text-[10.5px] text-zinc-400">Registro ai_token_ledger</p>
          </div>
          <div className="inline-flex rounded-full border border-white/[0.09] bg-black/50 p-0.5">
            {(["24h", "7d"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setWindowMode(m)}
                className={`rounded-full px-3 py-1 font-mono text-[11px] font-medium transition ${
                  windowMode === m ? "bg-white/14 text-white" : "text-zinc-400 hover:text-zinc-100"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {activeLedger && activeLedger.byProvider.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Provedor</th>
                  <th className="py-2 pr-3 text-right font-medium">Chamadas</th>
                  <th className="py-2 pr-3 text-right font-medium">Entrada</th>
                  <th className="py-2 pr-3 text-right font-medium">Saída</th>
                  <th className="py-2 pr-3 text-right font-medium">Latência média</th>
                  <th className="py-2 text-right font-medium">Erros 429</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.045]">
                {activeLedger.byProvider.map((bp) => (
                  <tr key={bp.providerName} className="hover:bg-white/[0.025]">
                    <td className="py-3 pr-3 font-mono font-medium text-zinc-100">{bp.providerName}</td>
                    <td className="of-num py-3 pr-3 text-right text-zinc-300">{bp.calls}</td>
                    <td className="of-num py-3 pr-3 text-right text-zinc-200">{bp.tokensIn.toLocaleString("pt-BR")}</td>
                    <td className="of-num py-3 pr-3 text-right text-zinc-300">{bp.tokensOut.toLocaleString("pt-BR")}</td>
                    <td className="of-num py-3 pr-3 text-right text-zinc-300">{bp.avgLatencyMs} ms</td>
                    <td className={`of-num py-3 text-right font-medium ${bp.rateLimited429 > 0 ? "text-rose-400" : "text-emerald-300"}`}>
                      {bp.rateLimited429}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-xs text-zinc-400">
            Sem consumo registrado na janela de {windowMode}.
          </p>
        )}
      </section>

      <section className="of-glass rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Provedores de IA disponíveis</h3>
            <p className="font-mono text-[10.5px] text-zinc-400">Pool ai_providers_pool</p>
          </div>
          {quotasData?.serverTimeCuiaba && (
            <span className="of-num text-[11px] text-zinc-400">
              Cuiabá:{" "}
              {Number.isNaN(Date.parse(quotasData.serverTimeCuiaba))
                ? quotasData.serverTimeCuiaba
                : new Date(quotasData.serverTimeCuiaba).toLocaleString("pt-BR")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
          {providers.map((p) => {
            const pct = Math.min(100, Math.round((p.utilizationRatio || 0) * 100));
            const color =
              p.status === "DISABLED"
                ? "#52525b"
                : p.burnRateAlert
                ? "#f59e0b"
                : p.tier === "LOCAL"
                ? "#34d399"
                : "#e4e4e7";
            return (
              <div key={p.providerName} className="space-y-2 border-b border-white/[0.06] pb-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs text-zinc-100">{p.providerName}</span>
                  <span className="shrink-0 text-[10.5px] font-medium" style={{ color }}>
                    {p.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
                  <span>
                    RPD {p.requestsUsedToday}/{p.dailyRequestLimit ?? "N/A"}
                  </span>
                  <span>
                    {p.tier === "LOCAL"
                      ? `${p.tokensUsedToday} local`
                      : p.dailyTokenLimitInformed
                      ? `${p.tokensUsedToday}/${p.dailyTokenLimit}`
                      : `${p.tokensUsedToday} tok`}
                  </span>
                </div>
                <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(pct > 0 ? 3 : 0, pct)}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
