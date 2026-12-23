import React, { useMemo, useState } from "react";
import type {
  OrganizerConfig,
  OrganizerEnvAudit,
  OrganizerPreviewResult,
  OrganizerWatcherStatus,
} from "@/api/organizer";
import { formatBytes, parsePathParts } from "./organizerHelpers";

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
