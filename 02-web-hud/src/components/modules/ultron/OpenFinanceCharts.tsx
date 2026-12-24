import React, { useState } from "react";
import {
  type DemoCashflowPoint,
  formatBRL,
  splitBRLParts,
} from "@/components/modules/ultron/openFinanceMockData";

/**
 * Editorial tabular-nums currency display:
 * crisp integer head + softer grey decimals while preserving a single sr-only text node
 * so screen readers and testing assertions read the exact formatted string cleanly.
 */
export const MoneyText: React.FC<{
  value: number;
  hideValues?: boolean;
  showPlus?: boolean;
  className?: string;
  decimalsClassName?: string;
}> = ({
  value,
  hideValues = false,
  showPlus = false,
  className = "",
  decimalsClassName = "text-zinc-400 font-normal",
}) => {
  const { full, head, decimals } = splitBRLParts(value, hideValues, showPlus);
  return (
    <span className={`of-num whitespace-nowrap ${className}`}>
      <span className="sr-only">{full}</span>
      <span aria-hidden="true">
        {head}
        {decimals && <span className={decimalsClassName}>{decimals}</span>}
      </span>
    </span>
  );
};

export const SparklineSvg: React.FC<{ points: number[]; color: string }> = ({ points, color }) => {
  const w = 58;
  const h = 22;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const span = max - min || 1;
  const coords = points.map((v, i) => {
    const x = (i / Math.max(1, points.length - 1)) * (w - 8) + 4;
    const y = h - 4 - ((v - min) / span) * (h - 8);
    return [x, y] as const;
  });
  const d = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = coords[coords.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[22px] w-[58px] shrink-0 overflow-visible" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.82"
        className="of-line-draw"
      />
      <circle cx={last[0]} cy={last[1]} r="2" fill={color} />
    </svg>
  );
};

interface CashflowChartProps {
  data: DemoCashflowPoint[];
  hideValues: boolean;
}

function buildSmoothPath(coords: Array<readonly [number, number]>): string {
  if (coords.length < 2) return "";
  let path = `M${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const [x0, y0] = coords[i];
    const [x1, y1] = coords[i + 1];
    const mx = (x0 + x1) / 2;
    path += ` C${mx.toFixed(1)} ${y0.toFixed(1)}, ${mx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return path;
}

export const CashflowBarLineChart: React.FC<CashflowChartProps> = ({ data, hideValues }) => {
  const [hoverIdx, setHoverIdx] = useState<number>(data.length - 1);
  const maxVal = 9400;
  const chartTop = 34;
  const chartBottom = 194;
  const chartHeight = chartBottom - chartTop;
  const plotLeft = 40;
  const plotRight = 668;
  const step = (plotRight - plotLeft) / data.length;

  const yOf = (val: number) => chartBottom - (Math.max(0, val) / maxVal) * chartHeight;
  const activePoint = data[hoverIdx] ?? data[data.length - 1];

  const netCoords = data.map((pt, idx) => {
    const cx = plotLeft + idx * step + step / 2;
    return [cx, yOf(pt.net)] as const;
  });
  const netLinePath = buildSmoothPath(netCoords);
  const netAreaPath = `${netLinePath} L${netCoords[netCoords.length - 1][0].toFixed(1)} ${chartBottom} L${netCoords[0][0].toFixed(1)} ${chartBottom} Z`;

  const activeCx = plotLeft + hoverIdx * step + step / 2;
  const tooltipWidth = 178;
  const tooltipX = Math.min(Math.max(activeCx - tooltipWidth / 2, plotLeft), plotRight - tooltipWidth);

  return (
    <div className="w-full min-w-0">
      <svg
        viewBox="0 0 684 220"
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Evolução do fluxo de caixa de 6 meses"
      >
        <defs>
          <linearGradient id="ofArchIncome" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e4e4e7" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#a1a1aa" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="ofArchExpense" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#52525b" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#27272a" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="ofArchIncomeActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.36" />
          </linearGradient>
          <linearGradient id="ofArchExpenseActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fda4af" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#e11d48" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="ofNetArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f4f4f5" stopOpacity="0.11" />
            <stop offset="100%" stopColor="#f4f4f5" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[9000, 6000, 3000].map((tick) => {
          const y = yOf(tick);
          return (
            <g key={tick}>
              <line
                x1={plotLeft}
                y1={y}
                x2={plotRight}
                y2={y}
                stroke="rgba(255,255,255,0.05)"
                strokeDasharray="2 4"
                strokeWidth="1"
              />
              <text
                x="2"
                y={y + 3.5}
                fill="#71717a"
                fontSize="10"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {hideValues ? "••" : `${tick / 1000}k`}
              </text>
            </g>
          );
        })}

        {/* Soft vertical guideline on active column */}
        <line
          x1={activeCx}
          y1={chartTop - 4}
          x2={activeCx}
          y2={chartBottom}
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />

        <path d={netAreaPath} fill="url(#ofNetArea)" className="pointer-events-none" />

        <line
          x1={plotLeft}
          y1={chartBottom}
          x2={plotRight}
          y2={chartBottom}
          stroke="rgba(255,255,255,0.09)"
          strokeWidth="1"
        />

        {data.map((pt, idx) => {
          const centerX = plotLeft + idx * step + step / 2;
          const isHovered = idx === hoverIdx;
          const incH = chartBottom - yOf(pt.income);
          const expH = chartBottom - yOf(pt.expense);
          const barW = 12;
          const gap = 4;
          return (
            <g
              key={pt.month}
              tabIndex={0}
              role="button"
              aria-label={`${pt.fullLabel}: entradas ${formatBRL(pt.income, hideValues)}, saídas ${formatBRL(pt.expense, hideValues)}, saldo ${formatBRL(pt.net, hideValues, true)}`}
              className="cursor-pointer focus:outline-none"
              onMouseEnter={() => setHoverIdx(idx)}
              onFocus={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(idx)}
            >
              <rect
                x={centerX - 38}
                y={chartTop - 6}
                width="76"
                height={chartHeight + 12}
                rx="10"
                fill="transparent"
              />
              {/* Slender architectural income bar */}
              <path
                d={`M${centerX - gap / 2 - barW} ${chartBottom} V${yOf(pt.income) + 3} Q${centerX - gap / 2 - barW} ${yOf(pt.income)} ${centerX - gap / 2 - barW + 3} ${yOf(pt.income)} H${centerX - gap / 2 - 3} Q${centerX - gap / 2} ${yOf(pt.income)} ${centerX - gap / 2} ${yOf(pt.income) + 3} V${chartBottom} Z`}
                fill={isHovered ? "url(#ofArchIncomeActive)" : "url(#ofArchIncome)"}
                opacity={incH > 0 ? (isHovered ? 1 : 0.72) : 0}
                className="of-bar-grow transition-opacity duration-200"
                style={{ animationDelay: `${idx * 45}ms` }}
              />
              {/* Slender architectural expense bar */}
              <path
                d={`M${centerX + gap / 2} ${chartBottom} V${yOf(pt.expense) + 3} Q${centerX + gap / 2} ${yOf(pt.expense)} ${centerX + gap / 2 + 3} ${yOf(pt.expense)} H${centerX + gap / 2 + barW - 3} Q${centerX + gap / 2 + barW} ${yOf(pt.expense)} ${centerX + gap / 2 + barW} ${yOf(pt.expense) + 3} V${chartBottom} Z`}
                fill={isHovered ? "url(#ofArchExpenseActive)" : "url(#ofArchExpense)"}
                opacity={expH > 0 ? (isHovered ? 1 : 0.78) : 0}
                className="of-bar-grow transition-opacity duration-200"
                style={{ animationDelay: `${idx * 45 + 35}ms` }}
              />
              <text
                x={centerX}
                y={213}
                textAnchor="middle"
                fill={isHovered ? "#fafafa" : "#71717a"}
                fontWeight={isHovered ? "600" : "500"}
                fontSize="11"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {pt.month}
              </text>
            </g>
          );
        })}

        <path
          d={netLinePath}
          fill="none"
          stroke="rgba(250,250,250,0.88)"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="of-line-draw pointer-events-none"
        />
        {netCoords.map(([cx, cy], idx) => {
          const isHovered = idx === hoverIdx;
          return (
            <g key={`dot-${data[idx].month}`} className="pointer-events-none">
              {isHovered && (
                <circle cx={cx} cy={cy} r="7.5" fill="rgba(250,250,250,0.12)" />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 3.5 : 2.25}
                fill={isHovered ? "#ffffff" : "#09090d"}
                stroke={isHovered ? "#ffffff" : "rgba(244,244,245,0.65)"}
                strokeWidth="1.5"
                className="transition-all duration-200"
              />
            </g>
          );
        })}

        {/* Floating Obsidian Pill Tooltip */}
        <g transform={`translate(${tooltipX}, 0)`} className="pointer-events-none transition-transform duration-300">
          <rect
            width={tooltipWidth}
            height="24"
            rx="12"
            fill="rgba(12,12,16,0.95)"
            stroke="rgba(255,255,255,0.14)"
          />
          <text
            x={tooltipWidth / 2}
            y="15.5"
            textAnchor="middle"
            fill="#fafafa"
            fontSize="10.5"
            fontWeight="500"
            fontFamily="Plus Jakarta Sans, sans-serif"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {activePoint.month} · Saldo {formatBRL(activePoint.net, hideValues, true)}
          </text>
        </g>
      </svg>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs">
        <span className="font-medium text-zinc-200">{activePoint.fullLabel}</span>
        <div className="of-num flex flex-wrap items-center gap-4 text-[12px]">
          <span className="text-emerald-300">
            <span className="mr-1.5 text-[11px] text-zinc-400">Entradas</span>
            +{formatBRL(activePoint.income, hideValues).replace(/^R\$\s*/, "R$ ")}
          </span>
          <span className="text-rose-300">
            <span className="mr-1.5 text-[11px] text-zinc-400">Saídas</span>
            −{formatBRL(activePoint.expense, hideValues).replace(/^R\$\s*/, "R$ ")}
          </span>
          <span className="font-semibold text-white">
            <span className="mr-1.5 text-[11px] font-normal text-zinc-400">Líquido</span>
            {formatBRL(activePoint.net, hideValues, true)}
          </span>
        </div>
      </div>
    </div>
  );
};

export interface DonutSegment {
  id: string;
  label: string;
  percent: number;
  color: string;
}

export const DonutChartSvg: React.FC<{
  segments: DonutSegment[];
  centerEyebrow: string;
  centerValue: string;
  size?: number;
  strokeWidth?: number;
  activeId?: string | null;
  onSelect?: (id: string) => void;
}> = ({
  segments,
  centerEyebrow,
  centerValue,
  size = 148,
  strokeWidth = 6,
  activeId,
  onSelect,
}) => {
  const radius = (size - strokeWidth - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="of-arc-sweep shrink-0 overflow-visible"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth={strokeWidth}
      />
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        {segments.map((seg) => {
          const gapPx = 4;
          const segLen = Math.max(0, (seg.percent / 100) * circumference - gapPx);
          const currentOffset = offset;
          offset += (seg.percent / 100) * circumference;
          const dimmed = Boolean(activeId && activeId !== seg.id);
          return (
            <circle
              key={seg.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={activeId === seg.id ? strokeWidth + 2.5 : strokeWidth}
              strokeLinecap="butt"
              strokeDasharray={`${segLen} ${circumference}`}
              strokeDashoffset={-currentOffset}
              opacity={dimmed ? 0.2 : 0.94}
              className={onSelect ? "cursor-pointer transition-all duration-300" : "transition-all duration-300"}
              onClick={() => onSelect?.(seg.id)}
            />
          );
        })}
      </g>
      <text
        x={size / 2}
        y={size / 2 - 7}
        textAnchor="middle"
        fill="#a1a1aa"
        fontSize="10"
        fontWeight="500"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        {centerEyebrow}
      </text>
      <text
        x={size / 2}
        y={size / 2 + 13}
        textAnchor="middle"
        fill="#fafafa"
        fontSize={size >= 145 ? "18" : "14"}
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
        style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em" }}
      >
        {centerValue}
      </text>
    </svg>
  );
};

export const FinOpsGaugeSvg: React.FC<{ peakPct: number; providerLabel: string }> = ({
  peakPct,
  providerLabel,
}) => {
  const clamped = Math.max(0, Math.min(100, peakPct));
  const r = 56;
  const cx = 88;
  const cy = 78;
  const startDeg = 150;
  const sweepDeg = 240;
  const circ = 2 * Math.PI * r;
  const arcTotal = (sweepDeg / 360) * circ;
  const arcVal = Math.max(clamped > 0 ? 10 : 0, (clamped / 100) * arcTotal);
  const tickRad = ((startDeg + sweepDeg * 0.8) * Math.PI) / 180;
  const x1 = cx + Math.cos(tickRad) * (r - 8);
  const y1 = cy + Math.sin(tickRad) * (r - 8);
  const x2 = cx + Math.cos(tickRad) * (r + 8);
  const y2 = cy + Math.sin(tickRad) * (r + 8);
  const tx = cx + Math.cos(tickRad) * (r + 20);
  const ty = cy + Math.sin(tickRad) * (r + 20) + 3;
  const strokeCol = clamped >= 80 ? "#ef4444" : clamped >= 55 ? "#f59e0b" : "#34d399";

  const shortLabel = providerLabel.replace(/^(google|groq|ollama):/i, "");
  const displayLabel = shortLabel.length > 22 ? `${shortLabel.slice(0, 21)}…` : shortLabel;

  return (
    <svg
      viewBox="0 0 184 148"
      className="of-arc-sweep h-[138px] w-[184px] shrink-0 overflow-visible"
      aria-label={`Pico de consumo FinOps em ${clamped}%`}
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.07)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${arcTotal.toFixed(2)} ${circ.toFixed(2)}`}
        transform={`rotate(${startDeg} ${cx} ${cy})`}
      />
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={strokeCol}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${arcVal.toFixed(2)} ${circ.toFixed(2)}`}
        transform={`rotate(${startDeg} ${cx} ${cy})`}
        className="transition-all duration-700"
      />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fb7185" strokeWidth="1.5" strokeLinecap="round" />
      <text x={tx} y={ty} fill="#fda4af" fontSize="9.5" fontWeight="600" fontFamily="Plus Jakarta Sans, sans-serif">
        80%
      </text>
      <text
        x={cx}
        y={cy + 7}
        textAnchor="middle"
        fill="#fafafa"
        fontSize="30"
        fontWeight="600"
        fontFamily="Plus Jakarta Sans, sans-serif"
        style={{ fontVariantNumeric: "tabular-nums", letterSpacing: "-0.03em" }}
      >
        {clamped}%
      </text>
      <text x={cx} y={cy + 58} textAnchor="middle" fill="#a1a1aa" fontSize="10" fontFamily="JetBrains Mono, monospace">
        {displayLabel}
      </text>
    </svg>
  );
};
