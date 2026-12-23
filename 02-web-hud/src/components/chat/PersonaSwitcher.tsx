import React, { useState } from "react";
import { PersonaOrb } from "@/components/ui/PersonaOrb";
import type { PersonaMode, PersonaTheme } from "@/context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

interface PersonaSwitcherProps {
  persona: PersonaMode;
  allThemes: Record<PersonaMode, PersonaTheme>;
  onSelectPersona: (mode: PersonaMode) => void;
  embedded?: boolean;
}

export const PersonaSwitcher: React.FC<PersonaSwitcherProps> = ({
  persona,
  allThemes,
  onSelectPersona,
  embedded = false,
}) => {
  const [switchSeq, setSwitchSeq] = useState(0);
  const activeIdx = Math.max(0, PERSONAS.indexOf(persona));
  const activeTheme = allThemes[persona];
  const [r, g, b] = activeTheme.particleColors.primary;
  const [sr, sg, sb] = activeTheme.particleColors.secondary;
  const [hr, hg, hb] = activeTheme.particleColors.highlight;

  function handleSelect(mode: PersonaMode) {
    if (mode !== persona) {
      setSwitchSeq((n) => n + 1);
    }
    onSelectPersona(mode);
  }

  return (
    <div
      role="group"
      aria-label="Selecionar persona"
      data-testid="persona-switcher"
      className={
        embedded
          ? "relative w-full"
          : "persona-dock-enter relative w-full rounded-full border border-white/10 bg-black/55 p-[3px] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-md sm:rounded-2xl"
      }
    >
      <div className="relative grid h-[26px] grid-cols-3 items-center sm:h-[72px] sm:grid-cols-1 sm:grid-rows-3">
        <span
          aria-hidden="true"
          className="persona-thumb-slide persona-pill-breathe pointer-events-none absolute inset-y-0 left-0 w-1/3 overflow-hidden rounded-full border sm:inset-x-0 sm:bottom-auto sm:h-1/3 sm:w-full sm:rounded-xl"
          style={
            {
              "--active-idx": activeIdx,
              borderColor: `rgba(${r}, ${g}, ${b}, 0.58)`,
              backgroundColor: `rgba(${r}, ${g}, ${b}, 0.16)`,
              boxShadow: `0 0 14px rgba(${r}, ${g}, ${b}, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.14)`,
              "--thumb-rgb": `${r}, ${g}, ${b}`,
            } as React.CSSProperties
          }
        >
          {switchSeq > 0 && (
            <span
              key={switchSeq}
              className="persona-switch-ripple absolute inset-0 rounded-full sm:rounded-xl"
              style={{
                background: `radial-gradient(circle at 50% 50%, rgba(${hr}, ${hg}, ${hb}, 0.55), rgba(${r}, ${g}, ${b}, 0.28) 48%, transparent 74%)`,
              }}
            />
          )}
          <span
            className="persona-edge-shimmer absolute inset-x-3 bottom-0 h-[1.5px] rounded-full sm:inset-x-auto sm:inset-y-1.5 sm:left-0 sm:h-auto sm:w-[2px]"
            style={{ "--edge-rgb": `${sr}, ${sg}, ${sb}` } as React.CSSProperties}
          />
        </span>

        {PERSONAS.map((mode, idx) => {
          const active = persona === mode;
          const pTheme = allThemes[mode];
          const [pr, pg, pb] = pTheme.particleColors.primary;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelect(mode)}
              className={`group relative z-10 inline-flex h-full min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-[10.5px] font-medium leading-none tracking-[0.015em] transition-all duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 sm:justify-start sm:gap-1.5 sm:px-2.5 sm:text-[11px] sm:tracking-[0.02em] ${
                active
                  ? "text-white"
                  : "text-neutral-400 hover:bg-white/[0.04] hover:text-neutral-100"
              }`}
              style={active ? { textShadow: `0 0 12px rgba(${pr}, ${pg}, ${pb}, 0.55)` } : undefined}
            >
              <span
                className={`persona-orb-slot inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  active
                    ? "scale-[1.16]"
                    : "opacity-85 group-hover:scale-[1.12] group-hover:opacity-100"
                }`}
              >
                <PersonaOrb persona={mode} active={active} seed={idx + 10} size="xs" />
              </span>
              <span className="whitespace-nowrap">{pTheme.shortName}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
