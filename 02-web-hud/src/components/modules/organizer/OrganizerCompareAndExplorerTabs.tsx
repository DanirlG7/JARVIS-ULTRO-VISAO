import React, { useMemo, useState } from "react";
import type { OrganizerPreviewResult } from "@/api/organizer";
import {
  CATEGORY_COLORS,
  formatBytes,
  parsePathParts,
  prettyGroupName,
} from "./organizerHelpers";

/* ── TAB 2: ANTES × DEPOIS ───────────────────────────────────────────────── */
export const OrganizerCompareTab: React.FC<{ preview: OrganizerPreviewResult | null }> = ({
  preview,
}) => {
  const [originFilter, setOriginFilter] = useState<"all" | "local" | "cloud">("all");
  const summary = preview?.summary ?? {};

  const beforeItems = useMemo(() => {
    return (preview?.before_top_files ?? []).filter(
      (it) => originFilter === "all" || it.origin === originFilter,
    );
  }, [preview, originFilter]);

  const afterCategories = useMemo(() => {
    const moves = (preview?.planned_moves ?? []).filter(
      (m) => originFilter === "all" || m.origin === originFilter,
    );
    const byCat: Record<string, { count: number; bytes: number; samples: string[] }> = {};
    for (const m of moves) {
      if (!byCat[m.category]) byCat[m.category] = { count: 0, bytes: 0, samples: [] };
      byCat[m.category].count += 1;
      byCat[m.category].bytes += m.size_bytes || 0;
      if (byCat[m.category].samples.length < 3) {
        const parts = String(m.destination).split(/[\\/]/);
        byCat[m.category].samples.push(parts[parts.length - 1]);
      }
    }
    return Object.keys(byCat)
      .sort()
      .map((cat) => ({ category: cat, ...byCat[cat] }));
  }, [preview, originFilter]);

  return (
    <div className="space-y-3">
      <div className="org-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="org-card-title">Antes × Depois — Como Vai Ficar</h3>
          <p className="font-mono mt-1 text-[11.5px] text-zinc-400">
            Esquerda: arquivos soltos (maior -&gt; menor). Direita: pastas organizadas em ordem A-Z.
          </p>
        </div>
        <select
          aria-label="Filtrar origem"
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value as "all" | "local" | "cloud")}
          className="rounded-xl border border-zinc-700 bg-[#0e0e12] px-3 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
        >
          <option value="all">Todas as origens (Local + Nuvem)</option>
          <option value="local">So Local (Organizado)</option>
          <option value="cloud">So OneDrive (Organizado_Nuvem)</option>
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="org-card space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="org-card-title border-l-amber-400">
              Antes · Solto (Maior -&gt; Menor)
            </h4>
            <span className="font-mono text-[11.5px] text-amber-400">
              {beforeItems.length} maiores itens
            </span>
          </div>
          <div className="org-scroll-list">
            {beforeItems.length === 0 ? (
              <div className="text-[12px] text-zinc-400">Nenhum item nesta origem.</div>
            ) : (
              beforeItems.map((it) => (
                <div key={it.source} className="org-subcard">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-mono truncate text-[12px]">{it.name}</strong>
                    <span
                      className={`rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] ${
                        it.origin === "cloud" ? "text-blue-400" : "text-amber-400"
                      }`}
                    >
                      {it.category}
                    </span>
                  </div>
                  <div className="font-mono mt-1 truncate text-[11px] text-zinc-400">
                    {it.origin} · {formatBytes(it.size_bytes)} · {it.source}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="org-card space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="org-card-title border-l-emerald-500">
              Depois · Pastas A-Z (Como Vai Ficar)
            </h4>
            <span className="font-mono text-[11.5px] text-emerald-400">
              {afterCategories.length} pastas A-Z · in_place OK
            </span>
          </div>
          <div className="org-scroll-list">
            {afterCategories.length === 0 ? (
              <div className="text-[12px] text-zinc-400">Sem movimentos planejados.</div>
            ) : (
              afterCategories.map((cat) => (
                <div key={cat.category} className="org-subcard border-l-[3px] border-l-emerald-500">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-hud text-[12.5px] text-blue-400">{cat.category}</strong>
                    <span className="font-mono whitespace-nowrap text-[11.5px] text-emerald-400">
                      {cat.count} arq(s) · {formatBytes(cat.bytes)}
                    </span>
                  </div>
                  <div className="font-mono mt-1 truncate text-[11px] text-zinc-400">
                    {cat.samples.join(", ")}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="org-card space-y-2.5">
        <h3 className="org-card-title">Resumo do Que Vai Ser Organizado</h3>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <div className="org-subcard">
            <div className="font-mono text-[11px] text-zinc-400">Organizados (A-Z)</div>
            <div className="font-display mt-1 text-base font-bold text-blue-400">
              {summary.organizable_count ?? 0} arqs ({formatBytes(summary.total_organizable_bytes)})
            </div>
          </div>
          <div className="org-subcard">
            <div className="font-mono text-[11px] text-zinc-400">Duplicados + 0 B</div>
            <div className="font-display mt-1 text-base font-bold text-red-400">
              {summary.duplicate_count ?? 0} + {summary.empty_count ?? 0} isolados
            </div>
          </div>
          <div className="org-subcard">
            <div className="font-mono text-[11px] text-zinc-400">Local + Nuvem</div>
            <div className="font-display mt-1 text-base font-bold text-emerald-400">
              {summary.local_count ?? 0} Local · {summary.cloud_count ?? 0} Nuvem
            </div>
          </div>
          <div className="org-subcard">
            <div className="font-mono text-[11px] text-zinc-400">Protegidos Intactos</div>
            <div className="font-display mt-1 text-base font-bold text-amber-400">
              {summary.protected_count ?? 0} itens
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── TAB 3: EXPLORADOR DE PASTAS ─────────────────────────────────────────── */
export const OrganizerExplorerTab: React.FC<{
  preview: OrganizerPreviewResult | null;
  catFilter: string;
  onCatFilterChange: (cat: string) => void;
  activeGroupName: string | null;
  onSelectGroupName: (name: string | null) => void;
}> = ({ preview, catFilter, onCatFilterChange, activeGroupName, onSelectGroupName }) => {
  const [search, setSearch] = useState("");
  const categories = preview?.categories ?? [];
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (preview?.groups ?? []).filter((g) => {
      if (catFilter && g.category !== catFilter) return false;
      if (!q) return true;
      return (
        g.group_name.toLowerCase().includes(q) ||
        prettyGroupName(g.group_name).toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.files.some((f) => f.name.toLowerCase().includes(q))
      );
    });
  }, [preview, catFilter, search]);

  const selected = groups.find((g) => g.group_name === activeGroupName) ?? groups[0] ?? null;
  const maxGroupCount = Math.max(1, ...groups.map((g) => g.count || 1));

  return (
    <div className="org-card space-y-3">
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar grupo, categoria ou arquivo..."
          className="rounded-xl border border-zinc-700 bg-[#0e0e12] px-3.5 py-2 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
        />
        <select
          aria-label="Filtrar categoria"
          value={catFilter}
          onChange={(e) => onCatFilterChange(e.target.value)}
          className="rounded-xl border border-zinc-700 bg-[#0e0e12] px-3.5 py-2 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
        >
          <option value="">Todas as categorias</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="org-subcard org-scroll-list lg:col-span-5">
          {groups.length === 0 ? (
            <div className="text-[12px] text-zinc-400">Nenhum grupo encontrado.</div>
          ) : (
            groups.map((g) => {
              const color = CATEGORY_COLORS[g.category] || "var(--primary)";
              const isActive = selected?.group_name === g.group_name;
              const pct = Math.max(10, Math.round(((g.count || 1) / maxGroupCount) * 100));
              return (
                <button
                  key={g.group_name}
                  type="button"
                  onClick={() => onSelectGroupName(g.group_name)}
                  className={`org-subcard w-full text-left transition ${
                    isActive ? "border-blue-500 bg-blue-500/10" : "hover:border-blue-500/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-hud truncate text-[12px] font-bold ${
                        isActive ? "text-blue-400" : ""
                      }`}
                    >
                      {prettyGroupName(g.group_name)}
                    </span>
                    <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10.5px] text-zinc-300">
                      {g.count} · {formatBytes(g.total_bytes)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                      <span className="truncate">{g.category}</span>
                    </span>
                    <span className="h-1 w-16 overflow-hidden rounded-full bg-zinc-800">
                      <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="org-subcard org-scroll-list lg:col-span-7">
          {!selected ? (
            <div className="text-[12px] text-zinc-400">Selecione um grupo a esquerda.</div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: CATEGORY_COLORS[selected.category] || "var(--primary)" }}
                    />
                    <span className="font-hud text-[13px] font-bold">
                      {prettyGroupName(selected.group_name)}
                    </span>
                  </div>
                  <div className="font-mono mt-0.5 text-[11px] text-zinc-400">
                    {selected.category}\{selected.group_name}
                  </div>
                </div>
                <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[11px] text-blue-400">
                  {selected.count} arqs · {formatBytes(selected.total_bytes)}
                </span>
              </div>
              {selected.files.map((f) => {
                const parts = parsePathParts(f.name || f.source);
                return (
                  <div key={f.source} className="org-card py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded-md border border-blue-500/40 bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-400">
                          {parts.ext}
                        </span>
                        <strong className="truncate text-[12px]">{f.name}</strong>
                      </div>
                      <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                        {f.origin} · {formatBytes(f.size_bytes)}
                      </span>
                    </div>
                    <div className="font-mono mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-md border border-zinc-700 bg-zinc-900/70 px-2 py-0.5">
                        {parts.parent}
                      </span>
                      <span className="font-bold text-blue-400">-&gt;</span>
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-400">
                        {selected.category} / {selected.group_name}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
