import React, { useId } from "react";
import { usePersona } from "@/context/PersonaThemeContext";

interface CircuitLoaderProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export const CircuitLoader: React.FC<CircuitLoaderProps> = ({
  label = "Carregando...",
  compact = false,
  className = "",
}) => {
  const uid = useId().replace(/:/g, "");
  const { theme } = usePersona();
  const [pr, pg, pb] = theme.particleColors.primary;
  const [sr, sg, sb] = theme.particleColors.secondary;
  const [hr, hg, hb] = theme.particleColors.highlight;

  const primaryHex = `rgb(${pr}, ${pg}, ${pb})`;
  const secondaryHex = `rgb(${sr}, ${sg}, ${sb})`;
  const highlightHex = `rgb(${hr}, ${hg}, ${hb})`;

  const g1 = `${uid}-trace-1`;
  const g2 = `${uid}-trace-2`;
  const g3 = `${uid}-trace-3`;
  const g4 = `${uid}-trace-4`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative flex w-full items-center justify-center overflow-hidden rounded-2xl border border-[var(--card-border)] bg-[#09090b]/85 ${
        compact ? "h-44" : "h-64 sm:h-72"
      } ${className}`}
    >
      <svg
        viewBox="0 0 900 520"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={g1} x1="250" y1="120" x2="100" y2="260" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={highlightHex} stopOpacity="1" />
            <stop offset="100%" stopColor={primaryHex} stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id={g2} x1="650" y1="120" x2="800" y2="260" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={primaryHex} stopOpacity="1" />
            <stop offset="100%" stopColor={secondaryHex} stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id={g3} x1="250" y1="380" x2="400" y2="480" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={secondaryHex} stopOpacity="1" />
            <stop offset="100%" stopColor={primaryHex} stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id={g4} x1="650" y1="120" x2="500" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={highlightHex} stopOpacity="1" />
            <stop offset="100%" stopColor={secondaryHex} stopOpacity="0.25" />
          </linearGradient>
        </defs>

        {/* Grade sutil estilo cockpit */}
        <g stroke="rgba(255, 255, 255, 0.045)" strokeWidth="0.6">
          {[100, 200, 300, 400, 500, 600, 700, 800].map((x) => (
            <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="520" />
          ))}
          {[80, 160, 240, 320, 400, 480].map((y) => (
            <line key={`hy-${y}`} x1="0" y1={y} x2="900" y2={y} />
          ))}
        </g>

        {/* Trilhas base apagadas */}
        <g fill="none" stroke="rgba(255, 255, 255, 0.07)" strokeWidth="1">
          <path d="M90 290 H250 V130" />
          <path d="M810 190 H650 V370" />
          <path d="M400 490 V390 H250" />
          <path d="M500 30 V130 H650" />
        </g>

        {/* Trilhas energizadas com a cor da persona */}
        <g style={{ filter: `drop-shadow(0 0 7px ${primaryHex})` }}>
          <path d="M90 290 H250 V130" className="circuit-trace-flow" stroke={`url(#${g1})`} />
          <path
            d="M810 190 H650 V370"
            className="circuit-trace-flow"
            stroke={`url(#${g2})`}
            style={{ animationDelay: "-1.1s" }}
          />
          <path
            d="M400 490 V390 H250"
            className="circuit-trace-flow"
            stroke={`url(#${g3})`}
            style={{ animationDelay: "-2.3s" }}
          />
          <path
            d="M500 30 V130 H650"
            className="circuit-trace-flow"
            stroke={`url(#${g4})`}
            style={{ animationDelay: "-3.4s" }}
          />
        </g>

        {/* Janela holográfica central */}
        <g>
          <rect
            x="250"
            y="130"
            width="400"
            height="260"
            rx="14"
            ry="14"
            fill="#121217"
            stroke="#27272f"
            strokeWidth="1.2"
          />
          <path
            d="M250 144 Q250 130 264 130 H636 Q650 130 650 144 V162 H250 Z"
            fill="#0e0e12"
          />
          <line x1="250" y1="162" x2="650" y2="162" stroke="#23232b" strokeWidth="1" />

          {/* Indicadores de janela */}
          <circle cx="270" cy="146" r="3.5" fill={primaryHex} opacity="0.85" />
          <circle cx="283" cy="146" r="3.5" fill={secondaryHex} opacity="0.65" />
          <circle cx="296" cy="146" r="3.5" fill="#3f3f46" />

          <text
            x="314"
            y="150"
            fill="#e4e4e7"
            fontSize="12"
            fontFamily="Oxanium, Plus Jakarta Sans, sans-serif"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            {label}
          </text>

          {/* Esqueleto HUD pulsante */}
          <rect x="270" y="180" width="360" height="20" rx="6" fill="#23232b" className="circuit-skeleton" />
          <rect
            x="270"
            y="212"
            width="210"
            height="14"
            rx="5"
            fill="#23232b"
            className="circuit-skeleton"
            style={{ animationDelay: "0.2s" }}
          />
          <rect
            x="270"
            y="236"
            width="305"
            height="14"
            rx="5"
            fill="#23232b"
            className="circuit-skeleton"
            style={{ animationDelay: "0.35s" }}
          />
          <rect
            x="270"
            y="262"
            width="360"
            height="84"
            rx="8"
            fill="#1c1c24"
            stroke="#27272f"
            strokeWidth="0.8"
            className="circuit-skeleton"
            style={{ animationDelay: "0.5s" }}
          />
          <rect
            x="270"
            y="356"
            width="175"
            height="18"
            rx="6"
            fill="#23232b"
            className="circuit-skeleton"
            style={{ animationDelay: "0.65s" }}
          />
        </g>
      </svg>
    </div>
  );
};
