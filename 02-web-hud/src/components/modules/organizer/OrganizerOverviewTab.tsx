import React, { useMemo, useState } from "react";
import type { OrganizerDiskTelemetry, OrganizerPreviewResult } from "@/api/organizer";
import {
  CATEGORY_COLORS,
  ZONE_MESSAGES,
  formatBytes,
  prettyGroupName,
  type OrganizerTabId,
} from "./organizerHelpers";

interface OrganizerOverviewTabProps {
  preview: OrganizerPreviewResult | null;
  disk: OrganizerDiskTelemetry | null;
  simDedup: boolean;
  onToggleSimDedup: () => void;
  onRunPreview: () => void;
  onJumpTab: (tab: OrganizerTabId) => void;
  onSelectCategory: (category: string) => void;
  onSelectGroup: (groupName: string) => void;
}

export const OrganizerOverviewTab: React.FC<OrganizerOverviewTabProps> = ({
  preview,
  disk,
  simDedup,
  onToggleSimDedup,
  onRunPreview,
  onJumpTab,
  onSelectCategory,
  onSelectGroup,
}) => {
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);
  const [activeZone, setActiveZone] = useState<string>("ideal");

  const summary = preview?.summary ?? {};
  const categories = preview?.categories ?? [];
  const totalCatFiles = useMemo(
    () => categories.reduce((acc, c) => acc + (c.count || 0), 0),
    [categories],
  );
  const quickGroups = (preview?.groups ?? []).slice(0, 6);

  const donutRadius = 56;
  const donutCirc = 2 * Math.PI * donutRadius;

  const donutSegments = useMemo(() => {
    let offset = 0;
    return categories.map((cat) => {
      const dash = totalCatFiles > 0 ? (cat.count / totalCatFiles) * donutCirc : 0;
      const seg = {
        ...cat,
        dash,
        dashOffset: -offset,
        color: CATEGORY_COLORS[cat.category] || "var(--primary)",
      };
      offset += dash;
      return seg;
    });
  }, [categories, donutCirc, totalCatFiles]);

  const hoveredCat = hoveredSlice !== null ? donutSegments[hoveredSlice] : null;

  // Telemetria SSD & Teto Ideal 80%
  const dupBytes = Number(summary.duplicate_bytes || 0);
  const orgBytes = Number(summary.total_organizable_bytes || 0);
  const dupGb = simDedup && dupBytes > 0 ? dupBytes / 1073741824 : 0;
  const usedGb = disk ? Math.max(0, disk.used_gb - dupGb) : 0;
  const freeGb = disk ? Math.min(disk.total_gb, disk.free_gb + dupGb) : 0;
  const pct = disk && disk.total_gb > 0 ? Number(((usedGb / disk.total_gb) * 100).toFixed(1)) : 0;
  const headroomGb = disk ? Number((disk.ideal_ceiling_gb - usedGb).toFixed(2)) : 0;
  const maxArc = 226.19;
  const gaugeFill = disk ? ((Math.min(100, pct) / 100) * maxArc).toFixed(2) : "0";
  const liveFreePct =
    disk && disk.total_gb > 0 ? ((freeGb / disk.total_gb) * 100).toFixed(1) : disk?.free_pct?.toFixed(1) ?? "--";
  const minFree80 = disk ? Math.max(0, disk.total_gb - disk.ideal_ceiling_gb).toFixed(2) : "--";
  const zoneMessage = ZONE_MESSAGES[activeZone] || disk?.message || "Lendo telemetria somente leitura...";

  return (
    <div className="space-y-3">
      {/* Guide Strip 3 passos */}
      <div className="org-guide-strip">
        <button type="button" className="org-guide-step" onClick={onRunPreview}>
          <span className="org-step-num">1</span>
          <div>
            <div className="font-hud text-[12px] font-bold">Simular (Dry-Run)</div>
            <div className="text-[11px] text-zinc-400">
              Le pastas permitidas + OneDrive sem mover nenhum arquivo real.
            </div>
          </div>
        </button>
        <button type="button" className="org-guide-step" onClick={() => onJumpTab("compare")}>
          <span
            className="org-step-num"
            style={{
              color: "var(--success)",
              borderColor: "color-mix(in srgb, var(--success) 45%, transparent)",
              background: "color-mix(in srgb, var(--success) 15%, transparent)",
            }}
          >
            2
          </span>
          <div>
            <div className="font-hud text-[12px] font-bold">Ver Antes × Depois</div>
            <div className="text-[11px] text-zinc-400">
              Compara soltos (maior -&gt; menor) e pastas finais (A-Z).
            </div>
          </div>
        </button>
        <button type="button" className="org-guide-step" onClick={() => onJumpTab("watcher")}>
          <span
            className="org-step-num"
            style={{
              color: "var(--warning)",
              borderColor: "color-mix(in srgb, var(--warning) 45%, transparent)",
              background: "color-mix(in srgb, var(--warning) 15%, transparent)",
            }}
          >
            3
          </span>
          <div>
            <div className="font-hud text-[12px] font-bold">Nuvem Segura &amp; 100% Undo</div>
            <div className="text-[11px] text-zinc-400">
              OneDrive vai p/ Organizado_Nuvem c/ reversao total.
            </div>
          </div>
        </button>
      </div>

      {/* 5 KPIs */}
      <div className="org-kpi-grid">
        <div className="org-card">
          <div className="org-kpi-label">Organizaveis (A-Z)</div>
          <div className="org-kpi-value">{summary.organizable_count ?? 0}</div>
          <div className="org-kpi-sub">
            {summary.local_count ?? 0} Local · {summary.cloud_count ?? 0} Nuvem
          </div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Duplicados SHA-256</div>
          <div className="org-kpi-value text-red-400">{summary.duplicate_count ?? 0}</div>
          <div className="org-kpi-sub">{formatBytes(dupBytes)} -&gt; 99_Duplicados</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Versoes Parecidas</div>
          <div className="org-kpi-value text-amber-400">{summary.near_duplicate_groups_count ?? 0}</div>
          <div className="org-kpi-sub">Juntas no grupo</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Vazios (0 B)</div>
          <div className="org-kpi-value">{summary.empty_count ?? 0}</div>
          <div className="org-kpi-sub">Downloads quebrados</div>
        </div>
        <div className="org-card">
          <div className="org-kpi-label">Protegidos</div>
          <div className="org-kpi-value text-emerald-400">{summary.protected_count ?? 0}</div>
          <div className="org-kpi-sub">Stubs · .lnk · .git · .exe</div>
        </div>
      </div>

      {/* Donut Categorias + Pastas em Destaque */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="org-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="org-card-title">Pastas por Categoria (Ordem A-Z)</h3>
            <span className="font-hud text-[11px] font-semibold text-blue-400">
              Hover 3D · Clique filtra
            </span>
          </div>
          <div className="org-donut-wrap">
            <div className="org-donut-box">
              <div className="org-donut-orbit" />
              <svg viewBox="0 0 160 160" width="156" height="156" aria-label="Grafico de categorias">
                {totalCatFiles === 0 ? (
                  <circle
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth="18"
                  />
                ) : (
                  donutSegments.map((seg, idx) => (
                    <circle
                      key={seg.category}
                      className={`org-donut-slice ${
                        hoveredSlice === idx
                          ? "active-slice"
                          : hoveredSlice !== null
                            ? "dim-slice"
                            : ""
                      }`}
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={`${seg.dash.toFixed(2)} ${donutCirc.toFixed(2)}`}
                      strokeDashoffset={seg.dashOffset}
                      transform="rotate(-90 80 80)"
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={() => onSelectCategory(seg.category)}
                    />
                  ))
                )}
              </svg>
              <div className="org-donut-center">
                <span className="font-display text-2xl font-extrabold leading-tight">
                  {hoveredCat ? hoveredCat.count : totalCatFiles}
                </span>
                <span className="font-hud max-w-[100px] truncate text-[10px] uppercase tracking-wider text-zinc-400">
                  {hoveredCat ? hoveredCat.category : "arquivos"}
                </span>
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {categories.length === 0 ? (
                <div className="text-[12px] text-zinc-400">
                  Nenhum arquivo organizavel encontrado ainda.
                </div>
              ) : (
                categories.map((cat, idx) => {
                  const color = CATEGORY_COLORS[cat.category] || "var(--primary)";
                  const catPct = totalCatFiles > 0 ? Math.round((cat.count / totalCatFiles) * 100) : 0;
                  return (
                    <button
                      key={cat.category}
                      type="button"
                      className={`org-legend-row ${hoveredSlice === idx ? "active" : ""}`}
                      onMouseEnter={() => setHoveredSlice(idx)}
                      onMouseLeave={() => setHoveredSlice(null)}
                      onClick={() => onSelectCategory(cat.category)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                          style={{ background: color }}
                        />
                        <span className="font-mono truncate">{cat.category}</span>
                      </span>
                      <span className="font-mono shrink-0 whitespace-nowrap text-zinc-400">
                        {cat.count} ({catPct}%) ·{" "}
                        <strong className="text-zinc-100">{formatBytes(cat.total_bytes)}</strong>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="org-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="org-card-title">Pastas em Destaque (Ordem A-Z)</h3>
            <span className="font-mono text-[11px] text-zinc-400">Clique para abrir</span>
          </div>
          {quickGroups.length === 0 ? (
            <div className="text-[12px] text-zinc-400">
              Rode uma simulacao para ver os grupos detectados.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {quickGroups.map((g) => (
                <button
                  key={g.group_name}
                  type="button"
                  className="org-quick-group-card"
                  onClick={() => onSelectGroup(g.group_name)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-hud truncate text-[12px] font-bold text-blue-400">
                      {prettyGroupName(g.group_name)}
                    </span>
                    <span className="font-mono shrink-0 whitespace-nowrap text-[11px]">
                      {g.count} · {formatBytes(g.total_bytes)}
                    </span>
                  </div>
                  <div className="font-mono mt-0.5 truncate text-[11px] text-zinc-400">
                    {g.category}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Telemetria SSD & Teto Ideal */}
      <div className="org-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
          <div className="flex items-center gap-2.5">
            <h3 className="org-card-title">Telemetria SSD &amp; Teto Ideal (Disco C:\)</h3>
            <span className="org-pulse-dot" title="Leitura em tempo real" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="org-btn org-btn-primary rounded-full px-3 py-1 text-[11px]"
              onClick={onToggleSimDedup}
            >
              {simDedup ? "Voltar medicao real" : `Simular sem ${formatBytes(dupBytes)} dup`}
            </button>
            <span
              className={`rounded-full border border-zinc-700 px-2.5 py-0.5 font-mono text-[10.5px] ${
                disk?.alert_80 ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {disk
                ? `${simDedup ? "POS-DEDUP" : disk.zone} · ${pct.toFixed(1)}%${disk.alert_80 ? " (ALERTA >=80%)" : ""}`
                : "--"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          {/* Gauge */}
          <div className="org-subcard flex flex-col items-center justify-center py-2.5">
            <div className="relative h-[126px] w-[160px]">
              <svg viewBox="0 0 160 132" width="160" height="132" className="overflow-visible">
                <defs>
                  <linearGradient id="orgGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="var(--success)" />
                    <stop offset="78%" stopColor="var(--primary)" />
                    <stop offset="100%" stopColor="var(--warning)" />
                  </linearGradient>
                </defs>
                <circle
                  cx="80"
                  cy="78"
                  r="64"
                  fill="none"
                  stroke="color-mix(in srgb, var(--primary) 22%, transparent)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <circle
                  cx="80"
                  cy="78"
                  r="54"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray="226.19 339.29"
                  transform="rotate(150 80 78)"
                />
                <circle
                  className="org-gauge-arc"
                  cx="80"
                  cy="78"
                  r="54"
                  fill="none"
                  stroke="url(#orgGaugeGrad)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={`${gaugeFill} 339.29`}
                  transform="rotate(150 80 78)"
                />
                <line
                  x1="130"
                  y1="62"
                  x2="142"
                  y2="58"
                  stroke="var(--primary)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <text
                  x="145"
                  y="61"
                  fill="var(--primary)"
                  fontSize="9"
                  fontFamily="Oxanium, sans-serif"
                  fontWeight="700"
                >
                  80%
                </text>
              </svg>
              <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex flex-col items-center">
                <span className="font-display text-[1.35rem] font-extrabold leading-tight">
                  {disk ? `${pct.toFixed(1)}%` : "--%"}
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  {disk ? `${usedGb.toFixed(1)} / ${disk.total_gb.toFixed(1)} GB` : "-- / -- GB"}
                </span>
              </div>
            </div>
          </div>

          {/* Track + Ceiling 80% */}
          <div className="org-storage-track-wrap">
            <div className="org-ceiling-marker">
              <span className="org-ceiling-tag">
                {disk ? `TETO IDEAL 80% · ${disk.ideal_ceiling_gb.toFixed(1)} GB` : "TETO IDEAL 80%"}
              </span>
              <span className="org-ceiling-line" />
            </div>
            <div className="org-storage-track">
              <div
                className="org-storage-beam"
                style={{
                  width: `${Math.min(100, pct)}%`,
                  background: "linear-gradient(90deg, var(--success), var(--primary))",
                }}
              />
            </div>
          </div>

          {/* Zone buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "opt", label: "0-70%", title: "Otimo", cls: "text-emerald-400" },
                { key: "ideal", label: "70-80%", title: "Ideal", cls: "text-blue-400" },
                { key: "warn", label: "80-90%", title: "Atencao", cls: "text-amber-400" },
                { key: "crit", label: ">90%", title: "Critico", cls: "text-red-400" },
              ].map((z) => (
                <button
                  key={z.key}
                  type="button"
                  className={`org-zone-btn ${activeZone === z.key ? "active" : ""}`}
                  onMouseEnter={() => setActiveZone(z.key)}
                  onClick={() => setActiveZone(z.key)}
                >
                  <strong className={z.cls}>{z.label}</strong> {z.title}
                </button>
              ))}
            </div>
            <span className="font-mono min-w-0 max-w-full break-words text-[11px] text-zinc-400">
              {zoneMessage}
            </span>
          </div>

          {/* 4 Disk Stat Tiles */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="org-subcard border-t-2 border-t-zinc-400">
              <div className="org-kpi-label text-[10px]">Ocupado / Total</div>
              <div className="font-display mt-1 text-base font-extrabold">
                {disk ? `${usedGb.toFixed(2)} GB` : "--"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                {disk ? `de ${disk.total_gb.toFixed(2)} GB` : "de -- GB"}
              </div>
            </div>
            <div className="org-subcard border-t-2 border-t-emerald-500">
              <div className="org-kpi-label text-[10px]">Livre Agora</div>
              <div className="font-display mt-1 text-base font-extrabold text-emerald-400">
                {disk ? `${freeGb.toFixed(2)} GB` : "--"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{liveFreePct}% livre</div>
            </div>
            <div className="org-subcard border-t-2 border-t-blue-500">
              <div className="org-kpi-label text-[10px]">Ideal Max (80%)</div>
              <div className="font-display mt-1 text-base font-extrabold text-blue-400">
                {disk ? `<= ${disk.ideal_ceiling_gb.toFixed(2)} GB` : "--"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">Deixar {minFree80} GB livres</div>
            </div>
            <div className="org-subcard border-t-2 border-t-amber-500">
              <div className="org-kpi-label text-[10px]">Folga &amp; Scan</div>
              <div className="font-display mt-1 text-base font-extrabold text-amber-400">
                {disk ? `${headroomGb >= 0 ? "+" : ""}${headroomGb.toFixed(2)} GB` : "--"}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400">
                {simDedup
                  ? `Sem ${formatBytes(dupBytes)} de duplicados`
                  : `${formatBytes(orgBytes)} org · ${formatBytes(dupBytes)} dup`}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
