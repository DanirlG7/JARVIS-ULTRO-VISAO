import React, { useMemo, useState } from "react";
import type {
  OrganizerAppsResponse,
  OrganizerDiskTelemetry,
  OrganizerHistoryBatch,
  OrganizerXrayResponse,
} from "@/api/organizer";
import { POLICY_LABELS, formatBytes, formatMb } from "./organizerHelpers";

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
