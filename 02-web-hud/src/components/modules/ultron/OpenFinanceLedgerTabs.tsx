import React, { useMemo, useState } from "react";
import { Download, Minus, Plus, Search, SlidersHorizontal, Sparkles, Tag } from "lucide-react";
import {
  DEMO_CATEGORIES,
  DEMO_INSTITUTIONS,
  type DemoSubscription,
  type DemoTransaction,
  exportTransactionsCsv,
  formatBRL,
} from "@/components/modules/ultron/openFinanceMockData";
import { MoneyText } from "@/components/modules/ultron/OpenFinanceCharts";

interface LedgerTabProps {
  transactions: DemoTransaction[];
  selectedTxId: string;
  onSelectTx: (id: string) => void;
  globalSearch: string;
  hideValues: boolean;
  onAskUltron: (prompt: string) => void;
  onAddTag: (txId: string, tag: string) => void;
}

export const OpenFinanceLedgerTab: React.FC<LedgerTabProps> = ({
  transactions,
  selectedTxId,
  onSelectTx,
  globalSearch,
  hideValues,
  onAskUltron,
  onAddTag,
}) => {
  const [query, setQuery] = useState(globalSearch);
  const [bankFilter, setBankFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense" | "recurring">("all");
  const [newTag, setNewTag] = useState("");

  const effectiveQuery = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (bankFilter !== "all" && tx.institutionId !== bankFilter) return false;
      if (typeFilter === "income" && tx.amount <= 0) return false;
      if (typeFilter === "expense" && tx.amount >= 0) return false;
      if (typeFilter === "recurring" && !tx.recurring) return false;
      if (effectiveQuery) {
        const hay = `${tx.description} ${tx.merchant} ${tx.category} ${tx.method} ${tx.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(effectiveQuery)) return false;
      }
      return true;
    });
  }, [transactions, bankFilter, typeFilter, effectiveQuery]);

  const totalFiltered = filtered.reduce((s, t) => s + t.amount, 0);
  const selected = filtered.find((t) => t.id === selectedTxId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Clean floating filter strip */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.03] px-3.5 py-2 backdrop-blur-md">
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          <input
            type="text"
            aria-label="Filtrar extrato"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar descrição, loja ou tag..."
            className="w-full bg-transparent text-xs text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filtrar banco"
          value={bankFilter}
          onChange={(e) => setBankFilter(e.target.value)}
          className="rounded-full border border-white/[0.09] bg-white/[0.03] px-3.5 py-2 text-xs text-zinc-200 backdrop-blur-md focus:border-white/30 focus:outline-none"
        >
          <option value="all" className="bg-[#0b0b0f]">Todos os bancos</option>
          {DEMO_INSTITUTIONS.map((b) => (
            <option key={b.id} value={b.id} className="bg-[#0b0b0f]">
              {b.shortName}
            </option>
          ))}
        </select>

        {(
          [
            ["all", "Todos"],
            ["expense", "Despesas"],
            ["income", "Receitas"],
            ["recurring", "Recorrentes"],
          ] as const
        ).map(([val, lbl]) => (
          <button
            key={val}
            type="button"
            onClick={() => setTypeFilter(val)}
            className={`rounded-full border px-3.5 py-2 text-xs transition ${
              typeFilter === val
                ? "border-white/25 bg-white/[0.1] font-medium text-white"
                : "border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:text-zinc-100"
            }`}
          >
            {lbl}
          </button>
        ))}

        <button
          type="button"
          onClick={() => exportTransactionsCsv(filtered)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-3.5 py-2 text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
      </div>

      {/* Table + Inspector side-by-side at lg (>=1024px) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="of-glass overflow-hidden rounded-3xl p-4 sm:p-5 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between text-xs text-zinc-400">
            <span>{filtered.length} lançamentos exibidos</span>
            <MoneyText
              value={totalFiltered}
              hideValues={hideValues}
              showPlus
              className="font-medium text-zinc-200"
              decimalsClassName="text-zinc-500"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] text-[11px] font-medium text-zinc-400">
                  <th className="py-2.5 pr-3 font-medium">Data</th>
                  <th className="py-2.5 pr-3 font-medium">Descrição</th>
                  <th className="py-2.5 pr-3 font-medium">Categoria</th>
                  <th className="py-2.5 pr-3 font-medium">Conta</th>
                  <th className="py-2.5 pr-3 font-medium">Tag</th>
                  <th className="py-2.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.045]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs text-zinc-400">
                      Nenhum lançamento corresponde aos filtros. Tente limpar a busca.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx) => {
                    const isSel = selected?.id === tx.id;
                    const amtCls =
                      tx.amount > 0 ? "text-emerald-300" : tx.alertNote ? "text-amber-300" : "text-zinc-100";
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => onSelectTx(tx.id)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? "bg-white/[0.065]" : "hover:bg-white/[0.025]"
                        }`}
                      >
                        <td className="of-num py-3 pr-3 text-[11.5px] text-zinc-400">{tx.date}</td>
                        <td className="py-3 pr-3 font-medium text-zinc-100">{tx.description}</td>
                        <td className="py-3 pr-3">
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-zinc-300">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tx.categoryColor }} />
                            {tx.category}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-[11.5px] text-zinc-400">{tx.method}</td>
                        <td className="py-3 pr-3">
                          <span className="font-mono text-[10.5px] text-zinc-400">
                            {tx.tags[0] ? `#${tx.tags[0]}` : "—"}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <MoneyText
                            value={tx.amount}
                            hideValues={hideValues}
                            showPlus
                            className={`text-xs font-medium ${amtCls}`}
                            decimalsClassName="font-normal opacity-65"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="of-glass flex flex-col rounded-3xl p-5 sm:p-6 lg:col-span-4">
          {!selected ? (
            <p className="m-auto text-center text-xs text-zinc-400">Escolha um lançamento ao lado.</p>
          ) : (
            <div className="flex h-full flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400">Detalhes do Lançamento</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium ${
                    selected.alertNote
                      ? "border border-amber-400/20 bg-amber-500/10 text-amber-300"
                      : "border border-emerald-400/20 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  {selected.alertNote ? "Atenção" : selected.status}
                </span>
              </div>

              <div>
                <h3 className="text-base font-semibold text-white">{selected.description}</h3>
                <div className="mt-1.5 text-[30px] font-semibold leading-none tracking-[-0.03em]">
                  <MoneyText
                    value={selected.amount}
                    hideValues={hideValues}
                    showPlus
                    className={
                      selected.amount > 0
                        ? "text-emerald-300"
                        : selected.alertNote
                        ? "text-amber-300"
                        : "text-white"
                    }
                    decimalsClassName="font-normal opacity-60"
                  />
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {selected.merchant} · {selected.date}/2026
                </p>
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.06] text-xs">
                <div className="flex justify-between py-2.5">
                  <span className="text-zinc-400">Categoria</span>
                  <span className="text-zinc-200">{selected.category}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-zinc-400">Meio</span>
                  <span className="text-zinc-200">{selected.method}</span>
                </div>
                <div className="flex justify-between py-2.5">
                  <span className="text-zinc-400">Recorrência</span>
                  <span className="text-zinc-200">{selected.recurring ? "Mensal" : "Avulso"}</span>
                </div>
                {selected.yearlyTotal && (
                  <div className="flex justify-between py-2.5">
                    <span className="text-zinc-400">Impacto em 12 meses</span>
                    <MoneyText
                      value={selected.yearlyTotal}
                      hideValues={hideValues}
                      className="text-zinc-200"
                      decimalsClassName="text-zinc-500"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-zinc-400" />
                  {selected.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full border border-white/[0.06] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10.5px] text-zinc-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = newTag.trim().replace(/^#/, "");
                    if (!cleaned) return;
                    onAddTag(selected.id, cleaned);
                    setNewTag("");
                  }}
                >
                  <input
                    type="text"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    placeholder="Adicionar tag..."
                    className="flex-1 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-400 focus:border-white/25 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
                  >
                    Salvar
                  </button>
                </form>
              </div>

              {selected.alertNote && (
                <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.06] p-3.5 text-xs leading-relaxed text-amber-200/90">
                  {selected.alertNote}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onAskUltron(
                    `Analise este lançamento fictício do Open Finance: "${selected.description}" (${formatBRL(selected.amount)} em ${selected.date}/2026, categoria ${selected.category}, meio ${selected.method}). Vale manter, renegociar ou cortar? Dê a Opção B.`
                  )
                }
                className="mt-auto inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-rose-600/90 text-xs font-semibold text-white shadow-[0_8px_24px_-8px_rgba(225,29,72,0.55)] transition hover:bg-rose-500 active:scale-[0.985]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Auditar com Ultron
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

/**
 * Refined Luxury Obsidian Budgets Grid:
 * - Zero double-stacked bars / zero raw unstyled browser range tracks
 * - Calm 2-column grid of smoked-glass tiles with a single hairline progress rail
 * - Inline stepper pill + optional custom-styled .of-range slider on demand
 */
export const OpenFinanceBudgetsTab: React.FC<{ hideValues: boolean }> = ({ hideValues }) => {
  const [caps, setCaps] = useState<Record<string, number>>(() =>
    DEMO_CATEGORIES.reduce((acc, c) => ({ ...acc, [c.id]: c.budget }), {})
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const over80Count = DEMO_CATEGORIES.filter((c) => c.amount / (caps[c.id] || c.budget) >= 0.8).length;
  const totalBudget = DEMO_CATEGORIES.reduce((s, c) => s + (caps[c.id] || c.budget), 0);
  const totalSpent = DEMO_CATEGORIES.reduce((s, c) => s + c.amount, 0);
  const totalPct = Math.round((totalSpent / totalBudget) * 100);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-6 px-1 pt-2">
        <div>
          <p className="text-xs text-zinc-400">Consumo acumulado no mês</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="text-[36px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[42px]">
              <MoneyText
                value={totalSpent}
                hideValues={hideValues}
                decimalsClassName="font-normal text-zinc-500"
              />
            </span>
            <span className="of-num text-sm text-zinc-400">
              de {formatBRL(totalBudget, hideValues)} · {totalPct}%
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            Saldo disponível no orçamento:{" "}
            <span className="of-num font-medium text-zinc-200">
              {formatBRL(totalBudget - totalSpent, hideValues)}
            </span>
          </p>
        </div>

        <span className="rounded-full border border-amber-400/20 bg-amber-500/[0.08] px-3 py-1 text-xs font-medium text-amber-200">
          {over80Count} categoria(s) acima do aviso de 80%
        </span>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {DEMO_CATEGORIES.map((cat) => {
          const cap = caps[cat.id] || cat.budget;
          const pct = Math.round((cat.amount / cap) * 100);
          const remaining = cap - cat.amount;
          const isCritical = pct >= 95;
          const isWarn = pct >= 80 && !isCritical;
          const barCol = isCritical ? "#e11d48" : isWarn ? "#f59e0b" : "#e4e4e7";
          const statusCls = isCritical
            ? "border-rose-400/25 bg-rose-500/10 text-rose-200"
            : isWarn
            ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
            : "border-white/[0.08] bg-white/[0.03] text-zinc-300";
          const statusLabel = isCritical
            ? `${pct}% · Crítico`
            : isWarn
            ? `${pct}% · Atenção`
            : `${pct}%`;
          const minCap = Math.max(400, Math.round(cat.amount * 0.6));
          const maxCap = 3200;
          const sliderPct = Math.max(0, Math.min(100, ((cap - minCap) / (maxCap - minCap)) * 100));
          const isExpanded = expandedId === cat.id;

          return (
            <article key={cat.id} className="of-glass flex flex-col justify-between gap-4 rounded-3xl p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-white">{cat.name}</h3>
                  <p className="of-num mt-0.5 text-xs text-zinc-400">
                    {remaining >= 0
                      ? `${formatBRL(remaining, hideValues)} livres`
                      : `${formatBRL(Math.abs(remaining), hideValues)} acima do teto`}
                  </p>
                </div>
                <span className={`of-num shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusCls}`}>
                  {statusLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <MoneyText
                    value={cat.amount}
                    hideValues={hideValues}
                    className="text-xl font-semibold text-white"
                    decimalsClassName="font-normal text-zinc-500"
                  />
                  <span className="of-num text-xs text-zinc-400">
                    teto {formatBRL(cap, hideValues)}
                  </span>
                </div>

                {/* Single crisp hairline progress rail with 80% warning tick */}
                <div className="relative h-[3px] w-full rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, pct)}%`, backgroundColor: barCol }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -top-[3px] bottom-[-3px] left-[80%] w-[1px] bg-white/55"
                    title="Aviso em 80%"
                  />
                </div>
              </div>

              {/* Clean inline stepper pill + optional styled hairline range slider */}
              <div className="space-y-3 border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => setExpandedId((prev) => (prev === cat.id ? null : cat.id))}
                    className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-400 transition hover:text-zinc-100"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    {isExpanded ? "Ocultar ajuste fino" : "Ajustar teto"}
                  </button>

                  <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-0.5">
                    <button
                      type="button"
                      aria-label={`Reduzir teto de ${cat.name}`}
                      onClick={() =>
                        setCaps((prev) => ({
                          ...prev,
                          [cat.id]: Math.max(minCap, cap - 50),
                        }))
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="of-num min-w-[78px] text-center text-[11.5px] font-medium text-zinc-200">
                      {hideValues ? "••••" : `R$ ${cap.toLocaleString("pt-BR")}`}
                    </span>
                    <button
                      type="button"
                      aria-label={`Aumentar teto de ${cat.name}`}
                      onClick={() =>
                        setCaps((prev) => ({
                          ...prev,
                          [cat.id]: Math.min(maxCap, cap + 50),
                        }))
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-1">
                    <input
                      type="range"
                      min={minCap}
                      max={maxCap}
                      step={50}
                      value={cap}
                      onChange={(e) =>
                        setCaps((prev) => ({ ...prev, [cat.id]: Number(e.target.value) }))
                      }
                      aria-label={`Teto de ${cat.name}`}
                      className="of-range"
                      style={
                        {
                          "--of-range-pct": `${sliderPct}%`,
                          "--of-range-col": barCol,
                        } as React.CSSProperties
                      }
                    />
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};

interface SubscriptionsTabProps {
  subscriptions: DemoSubscription[];
  cancelledIds: string[];
  onToggleCancel: (id: string) => void;
  hideValues: boolean;
  onAskUltron: (prompt: string) => void;
}

export const OpenFinanceSubscriptionsTab: React.FC<SubscriptionsTabProps> = ({
  subscriptions,
  cancelledIds,
  onToggleCancel,
  hideValues,
  onAskUltron,
}) => {
  const monthlyActive = subscriptions
    .filter((s) => !cancelledIds.includes(s.id))
    .reduce((acc, s) => acc + s.monthlyCost, 0);
  const monthlySaved = subscriptions
    .filter((s) => cancelledIds.includes(s.id))
    .reduce((acc, s) => acc + s.monthlyCost, 0);
  const suggestedSavings = subscriptions
    .filter((s) => s.canCancelDemo && !cancelledIds.includes(s.id))
    .reduce((acc, s) => acc + s.monthlyCost, 0);

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-6 px-1 pt-2">
        <div>
          <p className="text-xs text-zinc-400">Custo mensal recorrente ativo</p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
            <span className="text-[36px] font-semibold leading-none tracking-[-0.03em] text-white sm:text-[42px]">
              <MoneyText
                value={monthlyActive}
                hideValues={hideValues}
                decimalsClassName="font-normal text-zinc-500"
              />
            </span>
            {monthlySaved > 0 && (
              <span className="of-num rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs text-emerald-300">
                −{formatBRL(monthlySaved * 12, hideValues)}/ano simulados
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            Potencial restante de corte:{" "}
            <span className="of-num text-zinc-200">{formatBRL(suggestedSavings, hideValues)}</span> por mês
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onAskUltron(
              `Monte um plano de corte de assinaturas (dados fictícios): total ativo R$ ${monthlyActive.toFixed(2)}/mês, desperdício sugerido R$ ${suggestedSavings.toFixed(2)}/mês.`
            )
          }
          className="inline-flex h-9 items-center gap-2 rounded-full bg-rose-600/90 px-4 text-xs font-semibold text-white shadow-[0_8px_24px_-8px_rgba(225,29,72,0.55)] transition hover:bg-rose-500"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Gerar plano de corte
        </button>
      </section>

      <section className="of-glass divide-y divide-white/[0.06] rounded-3xl px-5 py-1 sm:px-7">
        {subscriptions.map((sub) => {
          const isCancelled = cancelledIds.includes(sub.id);
          const tagCls = isCancelled
            ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
            : sub.tag === "Duplicada"
            ? "border-rose-400/25 bg-rose-500/10 text-rose-200"
            : sub.tag === "Sem uso 28d" || sub.tag === "Subutilizada"
            ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
            : "border-white/[0.08] bg-white/[0.03] text-zinc-300";
          return (
            <div
              key={sub.id}
              className={`flex flex-col gap-3 py-4 transition-opacity sm:flex-row sm:items-center ${
                isCancelled ? "opacity-55" : "opacity-100"
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-medium ${isCancelled ? "text-zinc-400 line-through" : "text-white"}`}>
                    {sub.name}
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium ${tagCls}`}>
                    {isCancelled ? "Corte simulado" : sub.tag}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {sub.reason} · {sub.nextCharge}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <MoneyText
                  value={sub.monthlyCost}
                  hideValues={hideValues}
                  className="text-sm font-semibold text-zinc-100"
                  decimalsClassName="font-normal text-zinc-500"
                />
                {sub.canCancelDemo && (
                  <button
                    type="button"
                    onClick={() => onToggleCancel(sub.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      isCancelled
                        ? "border-white/15 bg-white/[0.04] text-zinc-200 hover:border-white/30"
                        : "border-rose-400/35 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
                    }`}
                  >
                    {isCancelled ? "Restaurar" : "Simular corte"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
