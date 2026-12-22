import React, { useMemo, useState } from "react";
import type {
  OrganizerAppsResponse,
  OrganizerConfig,
  OrganizerDiskTelemetry,
  OrganizerEnvAudit,
  OrganizerHistoryBatch,
  OrganizerPreviewResult,
  OrganizerWatcherStatus,
  OrganizerXrayResponse,
} from "@/api/organizer";
import {
  CATEGORY_COLORS,
  POLICY_LABELS,
  formatBytes,
  formatMb,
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

/* ── TAB 4: DUPLICADOS & VERSOES PARECIDAS ───────────────────────────────── */
export const OrganizerDuplicatesTab: React.FC<{
  preview: OrganizerPreviewResult | null;
  onRequestTrash: (paths: string[]) => void;
}> = ({ preview, onRequestTrash }) => {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "exact" | "empty">("all");
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);

  const exactItems = useMemo(() => {
    const out: Array<{ kind: "exact"; path: string; keeper: string; size_bytes: number }> = [];
    for (const grp of preview?.exact_duplicates ?? []) {
      for (const dupPath of grp.duplicates ?? []) {
        out.push({ kind: "exact", path: dupPath, keeper: grp.keeper, size_bytes: grp.size_bytes });
      }
    }
    return out;
  }, [preview]);

  const emptyItems = useMemo(
    () =>
      (preview?.empty_files ?? []).map((em) => ({
        kind: "empty" as const,
        path: em.path,
        keeper: null as string | null,
        size_bytes: 0,
      })),
    [preview],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const combined =
      filterMode === "all"
        ? [...exactItems, ...emptyItems]
        : filterMode === "exact"
          ? exactItems
          : emptyItems;
    return combined.filter(
      (it) =>
        !q ||
        it.path.toLowerCase().includes(q) ||
        String(it.keeper || "").toLowerCase().includes(q),
    );
  }, [exactItems, emptyItems, filterMode, search]);

  const nearGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (preview?.near_duplicate_groups ?? []).filter(
      (n) =>
        !q ||
        n.normalized_name.toLowerCase().includes(q) ||
        n.files.some((f) => f.toLowerCase().includes(q)),
    );
  }, [preview, search]);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((it) => selectedPaths.includes(it.path));

  function toggleOne(path: string) {
    setSelectedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  }

  function toggleAll(checked: boolean) {
    setSelectedPaths(checked ? filtered.map((it) => it.path) : []);
  }

  return (
    <div className="space-y-3">
      <div className="org-card space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar duplicados por nome do arquivo ou pasta..."
            className="min-w-[220px] flex-1 rounded-xl border border-zinc-700 bg-[#0e0e12] px-3.5 py-2 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
          />
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtro de duplicados">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`org-btn ${filterMode === "all" ? "org-btn-primary" : ""}`}
            >
              Todos ({exactItems.length + emptyItems.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("exact")}
              className={`org-btn ${filterMode === "exact" ? "org-btn-primary" : ""}`}
            >
              Copias SHA-256 ({exactItems.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("empty")}
              className={`org-btn ${filterMode === "empty" ? "org-btn-primary" : ""}`}
            >
              Vazios 0 B ({emptyItems.length})
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12px]">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={(e) => toggleAll(e.target.checked)}
              className="accent-red-500"
            />
            <span>Selecionar duplicados verificados</span>
          </label>
          <button
            type="button"
            disabled={selectedPaths.length === 0}
            onClick={() => onRequestTrash(selectedPaths)}
            className="org-btn org-btn-warning"
          >
            Enviar Selecionados p/ Lixeira ({selectedPaths.length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="org-card space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="org-card-title border-l-red-500 text-red-400">
              Duplicados Exatos (SHA-256) -&gt; 99_Duplicados
            </h3>
            <span className="font-mono text-[11.5px] text-zinc-400">{filtered.length} itens</span>
          </div>
          <div className="org-scroll-list">
            {filtered.length === 0 ? (
              <div className="text-[12px] text-zinc-400">
                Nenhum duplicado ou arquivo vazio para este filtro.
              </div>
            ) : (
              filtered.map((it) => {
                const src = parsePathParts(it.path);
                const orig = it.keeper ? parsePathParts(it.keeper) : null;
                const isEmpty = it.kind === "empty";
                return (
                  <div
                    key={it.path}
                    className={`org-subcard border-l-[3px] ${
                      isEmpty ? "border-l-cyan-400" : "border-l-red-500"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selectedPaths.includes(it.path)}
                          onChange={() => toggleOne(it.path)}
                          className="accent-red-500"
                        />
                        <span className="rounded-md bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-red-400">
                          {src.ext}
                        </span>
                        <strong className="truncate text-[12px]">{src.fileName}</strong>
                      </label>
                      <span className="rounded-full bg-red-500/15 px-2 py-0.5 font-hud text-[10px] font-bold uppercase text-red-400">
                        {isEmpty ? "Arquivo Vazio (0 B)" : `Copia SHA-256 · ${formatBytes(it.size_bytes)}`}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-1 items-center gap-1.5 text-[11px] sm:grid-cols-11">
                      <div className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-2.5 py-1.5 sm:col-span-5">
                        <div className="font-hud text-[9.5px] uppercase text-zinc-400">
                          Sai de: {src.parent}
                        </div>
                        <div className="font-mono truncate">{src.fileName}</div>
                      </div>
                      <div className="text-center font-mono font-bold text-red-400 sm:col-span-1">
                        -&gt;
                      </div>
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 sm:col-span-5">
                        <div className="font-hud text-[9.5px] uppercase text-emerald-400">
                          {orig ? "Original fica seguro em" : "Isolado com seguranca em"}
                        </div>
                        <div className="font-mono truncate text-emerald-300">
                          {orig ? `${orig.parent}\\${orig.fileName}` : "Arquivos_Vazios_0B"}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="org-card space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="org-card-title border-l-amber-400 text-amber-400">
              Versoes Parecidas (Mantidas Juntas)
            </h3>
            <span className="font-mono text-[11.5px] text-zinc-400">
              {nearGroups.length} grupos
            </span>
          </div>
          <div className="org-scroll-list">
            {nearGroups.length === 0 ? (
              <div className="text-[12px] text-zinc-400">Nenhuma versao parecida detectada.</div>
            ) : (
              nearGroups.map((n) => (
                <div key={n.group_key} className="org-subcard border-l-[3px] border-l-amber-400">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-mono truncate text-[12px]">{n.normalized_name}</strong>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-hud text-[10px] font-bold uppercase text-amber-400">
                      Mantidos juntos ({n.files.length})
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                    <span className="font-hud">Mesma pasta ({n.category}):</span>
                    <span className="font-mono truncate">
                      {n.files.map((f) => parsePathParts(f).fileName).join(" · ")}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ── TAB 5: NUVEM & GUARDAS ──────────────────────────────────────────────── */
export const OrganizerWatcherTab: React.FC<{
  config: OrganizerConfig | null;
  preview: OrganizerPreviewResult | null;
  envAudit: OrganizerEnvAudit | null;
  watcher: OrganizerWatcherStatus | null;
  onToggleCloudMode: () => void;
  onToggleWatcher: () => void;
}> = ({ config, preview, envAudit, watcher, onToggleCloudMode, onToggleWatcher }) => {
  const roots = config?.allowed_roots ?? [];
  const moves = preview?.planned_moves ?? [];
  const protectedItems = preview?.protected_items ?? [];
  const cloudMode = envAudit?.cloud_mode || config?.cloud_mode || "in_place";
  const running = Boolean(watcher?.running);
  const govPaused = watcher?.paused_by_governor;

  return (
    <div className="space-y-3">
      <div className="org-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="org-card-title">Protecao de Nuvem (OneDrive) &amp; Ambiente Windows</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleCloudMode}
              className="org-btn org-btn-primary text-[11px]"
            >
              {cloudMode === "in_place" ? "Mudar p/ protect_skip" : "Mudar p/ in_place (Nuvem)"}
            </button>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-400">
              STUBS ONLINE PROTEGIDOS · REDE/UNC BLOQUEADA · RETRY WINERROR32/33 3X
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          <div className="org-subcard">
            <div className="org-kpi-label text-[10px]">OneDrive.exe</div>
            <div
              className={`font-display mt-1 text-base font-bold ${
                envAudit?.onedrive_running ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              {envAudit ? (envAudit.onedrive_running ? "Ativo" : "Offline") : "--"}
            </div>
            <div className="text-[11px] text-zinc-400">Monitorado via psutil</div>
          </div>
          <div className="org-subcard">
            <div className="org-kpi-label text-[10px]">Modo Nuvem</div>
            <div className="font-display mt-1 text-base font-bold text-blue-400">{cloudMode}</div>
            <div className="text-[11px] text-zinc-400">Organizado_Nuvem vs skip</div>
          </div>
          <div className="org-subcard">
            <div className="org-kpi-label text-[10px]">Stubs Cloud-Only</div>
            <div className="font-display mt-1 text-base font-bold text-amber-400">
              {envAudit?.total_cloud_placeholders ?? 0}
            </div>
            <div className="text-[11px] text-zinc-400">Nunca abertos/baixados</div>
          </div>
          <div className="org-subcard">
            <div className="org-kpi-label text-[10px]">Alvos .lnk Protegidos</div>
            <div className="font-display mt-1 text-base font-bold">
              {envAudit?.shortcut_targets_protected ?? 0}
            </div>
            <div className="text-[11px] text-zinc-400">Startup PC nao alterado</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="org-subcard">
            <div className="font-hud text-[12px] font-bold text-blue-400">
              Nuvem OneDrive Organizada com Seguranca (in_place)
            </div>
            <p className="mt-1.5 text-[12px] text-zinc-400">
              Pastas OneDrive sao organizadas na propria nuvem em{" "}
              <code>Organizado_Nuvem</code> (<code>in_place_onedrive</code>), ignorando
              placeholders cloud-only (<code>0x1000</code>, <code>0x40000</code>,{" "}
              <code>0x400000</code>), metadados (<code>desktop.ini</code>, <code>thumbs.db</code>,{" "}
              <code>.849C9593-*</code>, <code>~$*</code>) e falhas transitorias (
              <code>WinError 32/33</code> 3x).
            </p>
          </div>
          <div className="org-subcard">
            <div className="font-hud text-[12px] font-bold text-emerald-400">
              Vigia Cooperativa 24/7 (Governador 503)
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[11.5px] text-zinc-400">
                {running ? (govPaused ? `Pausada (${govPaused})` : "Ativa 24/7") : "Inativa"} ·
                ciclos: {watcher?.cycles ?? 0} · auto-movidos: {watcher?.auto_moved_count ?? 0}
              </span>
              <button
                type="button"
                onClick={onToggleWatcher}
                className={`org-btn text-[11px] ${running ? "org-btn-warning" : "org-btn-primary"}`}
              >
                {running ? "Pausar Vigia" : "Ativar Vigia"}
              </button>
            </div>
            <pre className="font-mono mt-2 max-h-20 overflow-y-auto whitespace-pre-wrap text-[10.5px] text-zinc-400">
              {watcher?.logs?.length
                ? watcher.logs.join("\n")
                : "Nenhum evento de vigia registrado nesta sessao."}
            </pre>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {roots.length === 0 ? (
          <div className="org-card text-[12px] text-zinc-400">
            Nenhuma raiz em ALLOWED_ROOTS configurada.
          </div>
        ) : (
          roots.map((root) => {
            const isCloud = root.toLowerCase().includes("onedrive");
            const count = moves.filter((m) =>
              String(m.source || "").toLowerCase().startsWith(root.toLowerCase()),
            ).length;
            const parts = parsePathParts(root);
            return (
              <div key={root} className="org-card space-y-1.5">
                <div
                  className={`font-mono text-[12px] font-bold ${
                    isCloud ? "text-emerald-400" : "text-blue-400"
                  }`}
                >
                  {parts.fileName} ({count} {isCloud ? "in_place" : "Local"})
                </div>
                <div className="font-mono break-all text-[11px] text-zinc-400">{root}</div>
                <div className="text-[12px] text-zinc-300">
                  {isCloud
                    ? "Organiza na propria nuvem em Organizado_Nuvem, ignorando placeholders online-only."
                    : "Pasta local organizada em Organizado por ordem A-Z e maior -> menor."}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="org-card space-y-2.5">
        <h3 className="org-card-title">Itens Ignorados &amp; Protegidos na Ultima Simulacao</h3>
        <div className="org-scroll-list">
          {protectedItems.length === 0 ? (
            <div className="text-[12px] text-zinc-400">
              Nenhum item protegido listado na ultima simulacao.
            </div>
          ) : (
            protectedItems.slice(0, 100).map((it) => (
              <div key={it.path} className="org-subcard">
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-mono truncate text-[12px]">{it.name}</strong>
                  <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                    {it.category_tag}
                  </span>
                </div>
                <div className="font-mono mt-1 truncate text-[11px] text-zinc-400">
                  {it.reason} · {it.path}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ── TAB 6: APPS INSTALADOS ──────────────────────────────────────────────── */
export const OrganizerAppsTab: React.FC<{ appsReport: OrganizerAppsResponse | null }> = ({
  appsReport,
}) => {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");

  const allApps = appsReport?.apps ?? [];
  const totalMb = useMemo(
    () => allApps.reduce((acc, a) => acc + (Number(a.estimated_size_mb) || 0), 0),
    [allApps],
  );
  const topApp = useMemo(
    () =>
      allApps.reduce(
        (best, cur) => ((cur.estimated_size_mb || 0) > (best?.estimated_size_mb || 0) ? cur : best),
        allApps[0] ?? null,
      ),
    [allApps],
  );
  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allApps.filter((a) => {
      if (catFilter && a.category !== catFilter) return false;
      if (!q) return true;
      return a.name.toLowerCase().includes(q) || a.publisher.toLowerCase().includes(q);
    });
  }, [allApps, catFilter, search]);

  const maxMb = Math.max(1, topApp?.estimated_size_mb || 1);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <div className="org-card">
          <div className="org-kpi-label">Apps Detectados</div>
          <div className="org-kpi-value">{appsReport?.total_count ?? 0}</div>
          <div className="org-kpi-sub">Registro Windows</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Espaco Ocupado</div>
          <div className="org-kpi-value text-amber-400">
            {totalMb >= 1024 ? `${(totalMb / 1024).toFixed(1)} GB` : `${totalMb.toFixed(0)} MB`}
          </div>
          <div className="org-kpi-sub">Soma estimada</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Maior Consumo</div>
          <div className="org-kpi-value text-red-400">{formatMb(topApp?.estimated_size_mb)}</div>
          <div className="org-kpi-sub truncate">{topApp?.name || "--"}</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Inventario</div>
          <div className="org-kpi-value text-lg text-emerald-400">Somente Leitura</div>
          <div className="org-kpi-sub">Seguro · Nao altera PC</div>
        </div>
      </div>

      <div className="org-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="org-card-title">Aplicativos Instalados no Windows (Registro Read-Only)</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar app ou fabricante..."
              className="w-52 rounded-xl border border-zinc-700 bg-[#0e0e12] px-3 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
            />
            <select
              aria-label="Categoria de app"
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="w-48 rounded-xl border border-zinc-700 bg-[#0e0e12] px-3 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
            >
              <option value="">Todas as categorias ({appsReport?.total_count ?? 0})</option>
              {(appsReport?.categories ?? []).map((c) => (
                <option key={c.category} value={c.category}>
                  {c.category} ({c.count})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="org-scroll-list">
          {filteredApps.length === 0 ? (
            <div className="text-[12px] text-zinc-400">
              Nenhum app encontrado no Registro Uninstall.
            </div>
          ) : (
            filteredApps.map((a) => {
              const pct = Math.max(
                2,
                Math.min(100, Math.round(((a.estimated_size_mb || 0) / maxMb) * 100)),
              );
              return (
                <div
                  key={`${a.name}-${a.publisher}`}
                  className="org-subcard flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="text-[12.5px]">{a.name}</strong>
                      <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-blue-400">
                        {a.category}
                      </span>
                      <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                        {a.app_source || "Desktop"}
                      </span>
                    </div>
                    <div className="font-mono mt-0.5 truncate text-[11px] text-zinc-400">
                      {a.publisher}
                      {a.version ? ` · v${a.version}` : ""}
                    </div>
                  </div>
                  <div className="w-28 shrink-0 text-right">
                    <div className="font-display text-[13px] font-bold text-amber-400">
                      {formatMb(a.estimated_size_mb)}
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                      <span
                        className="block h-full rounded-full bg-blue-500"
                        style={{ width: `${a.estimated_size_mb > 0 ? pct : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ── TAB 7: DISCO C: (RAIO-X) ────────────────────────────────────────────── */
export const OrganizerDiskTab: React.FC<{
  disk: OrganizerDiskTelemetry | null;
  xray: OrganizerXrayResponse | null;
  onRunXrayScan: () => void;
}> = ({ disk, xray, onRunXrayScan }) => {
  const [search, setSearch] = useState("");
  const [secFilter, setSecFilter] = useState("");

  const sections = xray?.sections ?? [];
  const items = xray?.items ?? [];
  const secMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of sections) m[s.section] = Number(s.size_bytes || 0);
    return m;
  }, [sections]);

  const devBytes = secMap["Programacao & Dev"] || 0;
  const plugBytes = secMap["Plugins, IA & Extensoes"] || 0;
  const sysBytes = secMap["Configuracao & Sistema"] || 0;
  const gamesBytes = secMap["Jogos & Plataformas"] || 0;
  const totalDisk = Math.max(1, Number(xray?.disk_total_bytes) || 1);
  const maxItemBytes = Math.max(1, Number(items[0]?.size_bytes || 1));

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (secFilter && it.section !== secFilter) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.path.toLowerCase().includes(q) ||
        it.section.toLowerCase().includes(q)
      );
    });
  }, [items, secFilter, search]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <div className="org-card">
          <div className="org-kpi-label">Disco C:\ Ocupado</div>
          <div className="org-kpi-value">{disk ? `${disk.used_gb.toFixed(1)} GB` : "--"}</div>
          <div className="org-kpi-sub">
            {disk ? `De ${disk.total_gb.toFixed(1)} GB no SSD` : "De -- GB no SSD"}
          </div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Mapeado p/ Secoes</div>
          <div className="org-kpi-value text-emerald-400">
            {xray?.mapped_bytes ? formatBytes(xray.mapped_bytes) : "--"}
          </div>
          <div className="org-kpi-sub">
            {xray?.scanning
              ? "Mapeando C:\\..."
              : xray?.needs_scan
                ? "Aguardando varredura..."
                : `${items.length} pastas >= 30 MB`}
          </div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Prog. &amp; Plugins</div>
          <div className="org-kpi-value text-amber-400">
            {devBytes + plugBytes > 0 ? formatBytes(devBytes + plugBytes) : "--"}
          </div>
          <div className="org-kpi-sub">
            {formatBytes(devBytes)} Dev + {formatBytes(plugBytes)} Plugins
          </div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Sistema &amp; Jogos</div>
          <div className="org-kpi-value text-red-400">
            {sysBytes + gamesBytes > 0 ? formatBytes(sysBytes + gamesBytes) : "--"}
          </div>
          <div className="org-kpi-sub">
            {formatBytes(sysBytes)} Sis + {formatBytes(gamesBytes)} Jogos
          </div>
        </div>
      </div>

      <div className="org-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="org-card-title">
            Secoes do Disco C:\ (Configuracao, Programacao, Plugins, Jogos &amp; Pessoal)
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[10.5px] text-zinc-400">
              {xray?.scanning
                ? "Escaneando C:\\ (read-only)..."
                : xray?.scanned_at && !xray.needs_scan
                  ? xray.cached
                    ? "Cache atualizado"
                    : "Scan concluido"
                  : "Cache read-only"}
            </span>
            <button
              type="button"
              disabled={Boolean(xray?.scanning)}
              onClick={onRunXrayScan}
              className="org-btn org-btn-primary"
            >
              {xray?.scanning ? "Escaneando..." : "Reescanear C:\\"}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {sections.length === 0 ? (
            <div className="org-subcard text-[12px] text-zinc-400">
              Escaneando secoes reais do Disco C:\ em segundo plano (somente leitura)...
            </div>
          ) : (
            sections.map((s) => {
              const pct = Math.max(1, Math.round((Number(s.size_bytes || 0) / totalDisk) * 100));
              const active = secFilter === s.section;
              return (
                <button
                  key={s.section}
                  type="button"
                  onClick={() => setSecFilter((prev) => (prev === s.section ? "" : s.section))}
                  className={`org-subcard text-left transition ${
                    active ? "border-blue-500" : "hover:border-blue-500/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="font-hud truncate text-[12px] text-blue-400">
                      {s.section}
                    </strong>
                    <span className="font-mono whitespace-nowrap text-[11.5px]">
                      {formatBytes(s.size_bytes)} · {pct}%
                    </span>
                  </div>
                  <div className="font-mono mt-1 truncate text-[11px] text-zinc-400">
                    {s.count} blocos · {(s.top_items ?? []).join(", ")}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div className="org-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="org-card-title">Maiores Blocos no SSD (Protegidos contra quebra)</h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar pasta ou secao..."
              className="w-48 rounded-xl border border-zinc-700 bg-[#0e0e12] px-3 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
            />
            <select
              aria-label="Filtrar secao"
              value={secFilter}
              onChange={(e) => setSecFilter(e.target.value)}
              className="w-48 rounded-xl border border-zinc-700 bg-[#0e0e12] px-3 py-1.5 text-[12px] text-zinc-100 outline-none focus:border-blue-500"
            >
              <option value="">Todas as secoes</option>
              {sections.map((s) => (
                <option key={s.section} value={s.section}>
                  {s.section} ({formatBytes(s.size_bytes)})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="org-scroll-list">
          {filteredItems.length === 0 ? (
            <div className="text-[12px] text-zinc-400">
              Nenhum bloco para exibir nesta secao.
            </div>
          ) : (
            filteredItems.slice(0, 120).map((it) => {
              const pct = Math.max(2, Math.round((Number(it.size_bytes || 0) / maxItemBytes) * 100));
              const polLabel =
                POLICY_LABELS[it.safety_policy || ""] || it.safety_policy || "Protegido";
              const polTone =
                it.safety_policy === "cache_dev_revisavel"
                  ? "text-amber-400"
                  : it.safety_policy === "organizavel_local"
                    ? "text-blue-400"
                    : "text-emerald-400";
              return (
                <div key={it.path} className="org-subcard flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong className="text-[12.5px]">{it.name}</strong>
                      <span className="rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] text-blue-400">
                        {it.section}
                      </span>
                      <span
                        className={`rounded-full border border-zinc-700 px-2 py-0.5 font-mono text-[10px] ${polTone}`}
                      >
                        {polLabel}
                      </span>
                    </div>
                    <div className="font-mono mt-0.5 truncate text-[11px] text-zinc-400">
                      {it.path}
                    </div>
                  </div>
                  <div className="w-28 shrink-0 text-right">
                    <div className="font-display text-[13px] font-bold text-blue-400">
                      {formatBytes(it.size_bytes)}
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                      <span className="block h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        {disk && (
          <div className="org-subcard font-mono text-[11.5px]">
            Unidade: <strong>{disk.drive}</strong> · Zona: <strong>{disk.zone}</strong> · Teto ideal
            (80%): {disk.ideal_ceiling_gb} GB · Folga:{" "}
            {disk.headroom_gb >= 0 ? "+" : ""}
            {disk.headroom_gb} GB · Alerta 80%:{" "}
            <strong>{disk.alert_80 ? "ATIVO" : "OK"}</strong>
          </div>
        )}
      </div>
    </div>
  );
};

/* ── TAB 8: J.A.R.V.I.S. FLIP CARDS 3D ───────────────────────────────────── */
export const OrganizerJarvisBridgeTab: React.FC = () => {
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  const cards = [
    {
      title: "1. 02-web-hud (React)",
      subtitle: "OrganizerPage.tsx",
      desc: "Aba HUD com tema escuro, JWT Bearer e confirmacao ADR-019.",
      back: "POST /api/organizer/preview\nPOST /api/organizer/apply\nPOST /api/organizer/undo\nBearer JWT + trata HTTP 503",
      tone: "text-blue-400",
      border: "border-blue-500/60",
    },
    {
      title: "2. 01-cloud-core (Java)",
      subtitle: "OrganizerBridgeController.java",
      desc: "Rotas /api/organizer/* ROLE_ADMIN com trava confirmed=true.",
      back: '@RequestMapping("/api/organizer")\nHeader: X-API-Key -> Worker\nconfirmed == true (ADR-019)',
      tone: "text-emerald-400",
      border: "border-emerald-500/60",
    },
    {
      title: "3. 03-local-worker (Python)",
      subtitle: "organizer_router.py",
      desc: "Router porta 8000 com trava GAMING/ECO -> HTTP 503.",
      back: "mode in (GAMING, ECO) -> 503\nSHA-256 exact + near-dup\nRollback em undo_log.jsonl",
      tone: "text-amber-400",
      border: "border-amber-500/60",
    },
  ];

  return (
    <div className="org-card space-y-3">
      <div>
        <h3 className="org-card-title text-blue-400">Arquitetura Pronta em jarvis_bridge/</h3>
        <p className="mt-1 text-[12px] text-zinc-400">
          Adaptadores prontos para integracao futura sem modificar C:\JARVIS-ULTRO-VISAO. Clique nos
          cards para girar em 3D.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {cards.map((c, idx) => {
          const isFlipped = Boolean(flipped[idx]);
          return (
            <div
              key={c.title}
              role="button"
              tabIndex={0}
              onClick={() => setFlipped((prev) => ({ ...prev, [idx]: !prev[idx] }))}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFlipped((prev) => ({ ...prev, [idx]: !prev[idx] }));
                }
              }}
              className="org-flip-scene"
            >
              <div className={`org-flip-card ${isFlipped ? "flipped" : ""}`}>
                <div className="org-flip-face org-subcard flex flex-col justify-between">
                  <div>
                    <div className={`font-mono text-[12px] font-bold ${c.tone}`}>{c.title}</div>
                    <div className="font-mono mt-0.5 text-[11px] text-zinc-400">{c.subtitle}</div>
                    <p className="mt-2 text-[12px] text-zinc-200">{c.desc}</p>
                  </div>
                  <div className={`font-mono text-[11px] ${c.tone}`}>Clique · girar card 3D</div>
                </div>
                <div
                  className={`org-flip-face org-flip-back org-subcard flex flex-col justify-between ${c.border}`}
                >
                  <div className="font-mono whitespace-pre-wrap text-[11px] text-zinc-300">
                    {c.back}
                  </div>
                  <div className={`font-mono text-[11px] ${c.tone}`}>Clique · voltar</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ── TAB 9: HISTORICO & ROLLBACK ─────────────────────────────────────────── */
export const OrganizerHistoryTab: React.FC<{
  batches: OrganizerHistoryBatch[];
  onRefresh: () => void;
  onRequestUndoBatch: (batchId: string) => void;
}> = ({ batches, onRefresh, onRequestUndoBatch }) => (
  <div className="org-card space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h3 className="org-card-title">Historico de Lotes (state/undo_log.jsonl)</h3>
      <button type="button" onClick={onRefresh} className="org-btn">
        Atualizar
      </button>
    </div>
    <div className="org-scroll-list">
      {batches.length === 0 ? (
        <div className="text-[12px] text-zinc-400">
          Nenhum lote registrado em undo_log.jsonl ainda.
        </div>
      ) : (
        batches.map((b) => (
          <div
            key={b.batch_id}
            className="org-subcard flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="font-mono text-[12px]">
                <strong>{b.batch_id}</strong> · <span className="text-blue-400">{b.status}</span>
              </div>
              <div className="font-mono mt-0.5 text-[11px] text-zinc-400">
                Movidos: {b.moved_count} · Revertidos: {b.reverted_count} · Pendentes:{" "}
                {b.pending_undo_count} · {formatBytes(b.total_bytes)}
              </div>
            </div>
            {b.pending_undo_count > 0 && (
              <button
                type="button"
                onClick={() => onRequestUndoBatch(b.batch_id)}
                className="org-btn org-btn-warning"
              >
                Desfazer Lote
              </button>
            )}
          </div>
        ))
      )}
    </div>
  </div>
);
