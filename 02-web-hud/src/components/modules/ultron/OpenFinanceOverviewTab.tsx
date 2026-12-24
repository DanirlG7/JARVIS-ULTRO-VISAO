import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Cpu,
  CreditCard,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  DEMO_CARDS,
  DEMO_CASHFLOW,
  DEMO_CATEGORIES,
  DEMO_INSTITUTIONS,
  DEMO_TRANSACTIONS,
  formatBRL,
  formatCompactBRL,
  type OpenFinanceTabId,
} from "@/components/modules/ultron/openFinanceMockData";
import {
  CashflowBarLineChart,
  DonutChartSvg,
  MoneyText,
  SparklineSvg,
} from "@/components/modules/ultron/OpenFinanceCharts";

interface OverviewTabProps {
  hideValues: boolean;
  periodLabel: string;
  burnRatePct: number;
  total429: number;
  potentialSavingsMonthly: number;
  onNavigateTab: (tab: OpenFinanceTabId) => void;
  onSelectTransaction: (txId: string) => void;
  onAskUltron: (prompt: string) => void;
}

export const OpenFinanceOverviewTab: React.FC<OverviewTabProps> = ({
  hideValues,
  periodLabel,
  burnRatePct,
  total429,
  potentialSavingsMonthly,
  onNavigateTab,
  onSelectTransaction,
  onAskUltron,
}) => {
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const totalBalance = DEMO_INSTITUTIONS.reduce((s, i) => s + i.balance, 0);
  const totalInvoice = DEMO_CARDS.reduce((s, c) => s + c.invoice, 0);
  const totalLimit = DEMO_CARDS.reduce((s, c) => s + c.limit, 0);
  const netWorth = 48720.4;
  const availableLimit = totalLimit - totalInvoice;
  const activeCat = DEMO_CATEGORIES.find((c) => c.id === selectedCat) ?? DEMO_CATEGORIES[0];

  const secondaryMetrics = [
    {
      label: "Saldo em contas",
      value: totalBalance,
      showPlus: false,
      note: "3 bancos conectados",
      color: "#d4d4d8",
      points: [9800, 8900, 11400, 10900, 13100, 12840],
    },
    {
      label: "Faturas abertas",
      value: totalInvoice,
      showPlus: false,
      note: `${Math.round((totalInvoice / totalLimit) * 100)}% do limite`,
      color: "#fb7185",
      points: [3200, 2650, 2900, 2100, 1980, 2386],
    },
    {
      label: "Resultado do mês",
      value: 2950,
      showPlus: true,
      note: "35% da renda poupada",
      color: "#34d399",
      points: [1930, 2010, 1420, 2670, 2530, 2950],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Hero Balance Strip — pure obsidian whitespace & crisp tabular-nums */}
      <section className="flex flex-col gap-5 px-1 pt-2 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 shrink-0">
          <p className="text-xs font-medium text-zinc-400">
            Patrimônio líquido em {periodLabel}
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2.5 lg:flex-nowrap">
            <h1 className="text-[36px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[42px]">
              <MoneyText
                value={netWorth}
                hideValues={hideValues}
                decimalsClassName="font-normal text-zinc-500"
              />
            </h1>
            <span className="of-num shrink-0 whitespace-nowrap rounded-full border border-emerald-400/20 bg-emerald-500/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              +7,5% no mês
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            {hideValues
              ? "Valores ocultados pelo modo privacidade."
              : "Ativos consolidados menos faturas em aberto."}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-white/[0.07]">
          {secondaryMetrics.map((m) => (
            <div key={m.label} className="sm:px-4 first:sm:pl-0 last:sm:pr-0">
              <div className="text-[11.5px] text-zinc-400">{m.label}</div>
              <div className="mt-1 flex items-center gap-2.5">
                <MoneyText
                  value={m.value}
                  hideValues={hideValues}
                  showPlus={m.showPlus}
                  className="text-[17px] font-semibold text-zinc-100"
                  decimalsClassName="font-normal text-zinc-500"
                />
                <SparklineSvg points={m.points} color={m.color} />
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{m.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Stage: side-by-side at lg (>=1024px) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="of-glass flex flex-col justify-between rounded-3xl p-5 sm:p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold tracking-[-0.01em] text-white">Fluxo de caixa</h2>
              <p className="text-xs text-zinc-400">Últimos 6 meses consolidados</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-zinc-200" />
                Entradas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[2px] bg-zinc-600" />
                Saídas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[1.5px] w-3.5 rounded-full bg-white/85" />
                Saldo
              </span>
            </div>
          </div>
          <CashflowBarLineChart data={DEMO_CASHFLOW} hideValues={hideValues} />
        </section>

        <aside className="of-glass flex flex-col justify-between gap-5 rounded-3xl p-5 sm:p-6 lg:col-span-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-[-0.01em] text-white">
                <Sparkles className="h-4 w-4 text-rose-400" />
                Análise do Ultron
              </span>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] font-medium tracking-wide text-zinc-300">
                Mark II
              </span>
            </div>

            <p className="text-[12.5px] leading-relaxed text-zinc-300">
              Três assinaturas se sobrepõem neste ciclo. Cortar o excesso devolve fôlego mensal sem tocar na reserva.
            </p>

            <div className="divide-y divide-white/[0.06]">
              <button
                type="button"
                onClick={() => onNavigateTab("subscriptions")}
                className="group flex w-full items-center gap-3 py-3 text-left transition"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-100 group-hover:text-white">
                    Economia de {formatBRL(potentialSavingsMonthly, hideValues)}/mês
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Serviços parados ou duplicados
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-200" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("finops")}
                className="group flex w-full items-center gap-3 py-3 text-left transition"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                  <Cpu className="h-3.5 w-3.5 text-emerald-300" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-100 group-hover:text-white">
                    APIs de IA em {burnRatePct}% do teto
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Custo extra zero · {total429} limite 429
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-200" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("investments")}
                className="group flex w-full items-center gap-3 py-3 text-left transition"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03]">
                  <TrendingUp className="h-3.5 w-3.5 text-zinc-200" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-100 group-hover:text-white">
                    Reserva de 6 meses em 78%
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Previsão de fechamento em abr/2027
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-200" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onAskUltron(
                `Audite meu cenário Open Finance (dados fictícios de ${periodLabel}): patrimônio R$ 48.720,40, resultado +R$ 2.950,00, assinaturas com economia potencial de R$ ${potentialSavingsMonthly.toFixed(2)}/mês, burn rate de APIs em ${burnRatePct}%. Entregue a OPÇÃO B enxuta.`
              )
            }
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-rose-600/90 text-xs font-semibold text-white shadow-[0_8px_28px_-8px_rgba(225,29,72,0.65)] transition hover:bg-rose-500 active:scale-[0.985]"
          >
            <span>Gerar Opção B no Chat</span>
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </aside>
      </div>

      {/* Open 3-Column Editorial Floor */}
      <div className="grid grid-cols-1 gap-8 px-1 pt-2 lg:grid-cols-3">
        {/* Categories */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Gastos por categoria</h2>
            <MoneyText
              value={5450}
              hideValues={hideValues}
              className="text-xs font-medium text-zinc-300"
              decimalsClassName="text-zinc-500"
            />
          </div>

          <div className="flex items-center gap-5">
            <DonutChartSvg
              size={108}
              strokeWidth={6}
              centerEyebrow={periodLabel.split(" ")[0]}
              centerValue={formatCompactBRL(5450, hideValues)}
              activeId={selectedCat}
              onSelect={(id) => setSelectedCat((prev) => (prev === id ? null : id))}
              segments={DEMO_CATEGORIES.map((c) => ({
                id: c.id,
                label: c.name,
                percent: c.percent,
                color: c.color,
              }))}
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[11px] text-zinc-400">
                {selectedCat ? "Selecionada" : "Maior peso"}
              </div>
              <div className="truncate text-sm font-semibold text-white">{activeCat.name}</div>
              <div className="of-num text-xs text-zinc-300">
                <span className="font-semibold text-white">{activeCat.percent}%</span>
                <span className="mx-1.5 text-zinc-600">·</span>
                {formatBRL(activeCat.amount, hideValues)}
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {DEMO_CATEGORIES.slice(0, 5).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat((prev) => (prev === cat.id ? null : cat.id))}
                className={`block w-full text-left transition-opacity duration-200 ${
                  selectedCat && selectedCat !== cat.id ? "opacity-35 hover:opacity-100" : "opacity-100"
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-zinc-300">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: cat.color }} />
                    {cat.name}
                  </span>
                  <span className="of-num text-[11.5px] text-zinc-400">
                    {formatBRL(cat.amount, hideValues)}
                  </span>
                </div>
                <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${cat.percent}%`, backgroundColor: cat.color }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Cards — Brushed Titanium Obsidian */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Cartões</h2>
            <button
              type="button"
              onClick={() => onNavigateTab("cards")}
              className="text-xs text-zinc-400 transition hover:text-white"
            >
              Ver detalhes
            </button>
          </div>

          <div className="space-y-3">
            {DEMO_CARDS.map((card) => {
              const pct = Math.min(100, Math.round((card.invoice / card.limit) * 100));
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigateTab("cards")}
                  className="w-full rounded-2xl border border-white/[0.08] p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl transition hover:border-white/20"
                  style={{
                    background: `linear-gradient(140deg, ${card.gradientFrom} 0%, rgba(10,10,13,0.92) 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-200">{card.name}</span>
                    <span className="font-mono text-[11px] text-zinc-400">•••• {card.last4}</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-baseline gap-2">
                    <MoneyText
                      value={card.invoice}
                      hideValues={hideValues}
                      className="text-xl font-semibold text-white"
                      decimalsClassName="font-normal text-zinc-500"
                    />
                    <span className="of-num text-[11px] text-zinc-400">
                      de {formatBRL(card.limit, hideValues)}
                    </span>
                  </div>
                  <div className="mt-3 h-[2.5px] w-full overflow-hidden rounded-full bg-white/[0.09]">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: card.accent }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Fecha {card.closingDay}</span>
                    <span>Vence {card.dueDay}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
            <span className="text-zinc-400">Limite livre total</span>
            <MoneyText
              value={availableLimit}
              hideValues={hideValues}
              className="font-semibold text-emerald-300"
              decimalsClassName="font-normal text-emerald-400/70"
            />
          </div>
        </section>

        {/* Recent Movements */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Movimentos recentes</h2>
            <button
              type="button"
              onClick={() => onNavigateTab("ledger")}
              className="text-xs text-zinc-400 transition hover:text-white"
            >
              Ver extrato
            </button>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {DEMO_TRANSACTIONS.slice(0, 6).map((tx) => {
              const cls = tx.amount > 0 ? "text-emerald-300" : tx.alertNote ? "text-amber-300" : "text-zinc-100";
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    onSelectTransaction(tx.id);
                    onNavigateTab("ledger");
                  }}
                  className="group flex w-full items-center gap-3 py-2.5 text-left transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-200 transition group-hover:text-white">
                      {tx.description}
                    </div>
                    <div className="truncate text-[11px] text-zinc-400">
                      {tx.category} · {tx.date}
                    </div>
                  </div>
                  <MoneyText
                    value={tx.amount}
                    hideValues={hideValues}
                    showPlus
                    className={`shrink-0 text-xs font-medium ${cls}`}
                    decimalsClassName="font-normal opacity-65"
                  />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

export const OpenFinanceAccountsTab: React.FC<{
  hideValues: boolean;
  onSyncDemo: () => void;
  partialBankId?: string | null;
  revokedBankIds: string[];
  onRevokeBank: (bankId: string) => void;
  onReconnectBank: (bankId: string) => void;
}> = ({
  hideValues,
  onSyncDemo,
  partialBankId = null,
  revokedBankIds,
  onRevokeBank,
  onReconnectBank,
}) => {
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const activeBanks = DEMO_INSTITUTIONS.filter((i) => !revokedBankIds.includes(i.id));
  const totalBalance = activeBanks.reduce((s, i) => s + i.balance, 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4 px-1 pt-2">
        <div>
          <p className="text-xs text-zinc-400">Saldo consolidado em contas ativas</p>
          <div className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[40px]">
            <MoneyText
              value={totalBalance}
              hideValues={hideValues}
              decimalsClassName="font-normal text-zinc-500"
            />
          </div>
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Modo demonstração — nenhuma credencial bancária real está conectada. Revogar é tão simples quanto conectar.
          </p>
        </div>
        <button
          type="button"
          onClick={onSyncDemo}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 text-xs font-medium text-white backdrop-blur-md transition hover:border-emerald-400/40 hover:bg-emerald-500/[0.08]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-emerald-300" />
          Simular sincronização
        </button>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {DEMO_INSTITUTIONS.map((bank) => {
          const isRevoked = revokedBankIds.includes(bank.id);
          const isPartial = !isRevoked && partialBankId === bank.id;
          const isConfirming = confirmRevokeId === bank.id;
          return (
            <article
              key={bank.id}
              className={`of-glass rounded-3xl p-6 transition hover:border-white/15 ${
                isRevoked ? "opacity-75" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04]">
                    <Landmark className={`h-4 w-4 ${isRevoked ? "text-zinc-500" : "text-zinc-200"}`} />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{bank.name}</h3>
                    <p className="text-xs text-zinc-400">{bank.accountType}</p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                    isRevoked
                      ? "border border-rose-400/20 bg-rose-500/10 text-rose-200"
                      : isPartial
                      ? "border border-amber-400/20 bg-amber-500/10 text-amber-200"
                      : "border border-emerald-400/20 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  {isRevoked ? "Revogado" : isPartial ? "Indisponível" : "Ativo"}
                </span>
              </div>

              <div className="mt-6 text-2xl font-semibold text-white">
                {isRevoked ? (
                  <span className="text-zinc-500">—</span>
                ) : (
                  <MoneyText
                    value={bank.balance}
                    hideValues={hideValues}
                    decimalsClassName="font-normal text-zinc-500"
                  />
                )}
              </div>

              <div className="mt-4 divide-y divide-white/[0.06] border-t border-white/[0.06] text-xs">
                <div className="flex justify-between py-2">
                  <span className="text-zinc-400">Agência e conta</span>
                  <span className="font-mono text-zinc-200">{bank.branchAccount}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-zinc-400">Finalidade</span>
                  <span className="text-zinc-200">Saldo e extrato</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-zinc-400">Atualização</span>
                  <span className={isRevoked ? "text-rose-300" : isPartial ? "text-amber-300" : "text-emerald-300"}>
                    {isRevoked ? "Interrompida" : isPartial ? "Salvo há 4h" : bank.lastSync}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-1">
                {isRevoked ? (
                  <button
                    type="button"
                    onClick={() => onReconnectBank(bank.id)}
                    className="h-9 w-full rounded-full border border-white/15 bg-white/[0.06] text-xs font-medium text-white transition hover:border-emerald-400/45 hover:bg-emerald-500/12"
                  >
                    Reconectar
                  </button>
                ) : isConfirming ? (
                  <div className="space-y-2 rounded-2xl border border-rose-400/25 bg-rose-500/[0.08] p-3 text-xs">
                    <p className="text-zinc-200">
                      Revogar acesso a {bank.shortName}? Novas coletas serão pausadas imediatamente.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onRevokeBank(bank.id);
                          setConfirmRevokeId(null);
                        }}
                        className="h-8 flex-1 rounded-full bg-rose-600 font-semibold text-white transition hover:bg-rose-500"
                      >
                        Confirmar revogação
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeId(null)}
                        className="h-8 rounded-full border border-white/15 px-3 text-zinc-200 hover:border-white/30"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeId(bank.id)}
                    className="h-9 w-full rounded-full border border-white/10 bg-white/[0.025] text-xs font-medium text-zinc-300 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200"
                  >
                    Revogar acesso
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

export const OpenFinanceCardsTab: React.FC<{ hideValues: boolean }> = ({ hideValues }) => {
  const [selectedId, setSelectedId] = useState(DEMO_CARDS[0].id);
  const selected = DEMO_CARDS.find((c) => c.id === selectedId) ?? DEMO_CARDS[0];
  const totalLimit = DEMO_CARDS.reduce((s, c) => s + c.limit, 0);
  const totalInvoice = DEMO_CARDS.reduce((s, c) => s + c.invoice, 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-6 px-1 pt-2">
        <div>
          <p className="text-xs text-zinc-400">Total em faturas abertas</p>
          <div className="mt-1 text-[34px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[40px]">
            <MoneyText
              value={totalInvoice}
              hideValues={hideValues}
              decimalsClassName="font-normal text-zinc-500"
            />
          </div>
        </div>
        <div className="flex gap-8 text-xs">
          <div>
            <div className="text-zinc-400">Limite total</div>
            <div className="mt-0.5 text-base font-medium text-zinc-200">
              <MoneyText value={totalLimit} hideValues={hideValues} decimalsClassName="text-zinc-500" />
            </div>
          </div>
          <div>
            <div className="text-zinc-400">Disponível</div>
            <div className="mt-0.5 text-base font-medium text-emerald-300">
              <MoneyText
                value={totalLimit - totalInvoice}
                hideValues={hideValues}
                decimalsClassName="text-emerald-400/70"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          {DEMO_CARDS.map((card) => {
            const pct = Math.round((card.invoice / card.limit) * 100);
            const active = card.id === selected.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setSelectedId(card.id)}
                className={`w-full rounded-3xl border p-6 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl transition ${
                  active ? "border-white/25 opacity-100" : "border-white/[0.07] opacity-60 hover:opacity-95"
                }`}
                style={{
                  background: `linear-gradient(140deg, ${card.gradientFrom} 0%, rgba(9,9,12,0.95) 100%)`,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-white">
                    <CreditCard className="h-4 w-4 text-zinc-300" />
                    {card.name}
                  </span>
                  <span className="font-mono text-xs text-zinc-400">•••• {card.last4}</span>
                </div>
                <div className="mt-1 text-xs text-zinc-400">{card.brand}</div>
                <div className="mt-5 text-2xl font-semibold text-white">
                  <MoneyText
                    value={card.invoice}
                    hideValues={hideValues}
                    decimalsClassName="font-normal text-zinc-500"
                  />
                </div>
                <div className="mt-3 h-[2.5px] w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: card.accent }} />
                </div>
                <div className="mt-2.5 flex justify-between text-[11px] text-zinc-400">
                  <span>Fecha {card.closingDay}</span>
                  <span>Vence {card.dueDay}</span>
                </div>
              </button>
            );
          })}
        </div>

        <section className="of-glass rounded-3xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Fatura de {selected.name}</h3>
            <span className="text-xs text-zinc-400">Vence {selected.dueDay}</span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {selected.recentItems.map((item) => (
              <div key={`${selected.id}-${item.desc}`} className="flex items-center justify-between gap-4 py-3.5">
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-zinc-100">{item.desc}</div>
                  <div className="text-[11px] text-zinc-400">
                    {item.category} · {item.date}
                  </div>
                </div>
                <MoneyText
                  value={-item.amount}
                  hideValues={hideValues}
                  className="shrink-0 text-xs font-medium text-zinc-200"
                  decimalsClassName="font-normal text-zinc-500"
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
