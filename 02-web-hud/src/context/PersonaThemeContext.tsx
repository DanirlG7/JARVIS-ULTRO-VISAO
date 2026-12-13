import React, { createContext, useContext, useState } from "react";

export type PersonaMode = "JARVIS" | "ULTRON" | "VISAO";

export type Theme = {
  accent: string;
  border: string;
  label: string;
  subtitle: string;
  badgeBg: string;
  ring: string;
  buttonBg: string;
  softBg: string;
  primaryHex: string;
};

// Classes completas (sem montar string dinamica) para o Tailwind compilar todas.
const THEMES: Record<PersonaMode, Theme> = {
  JARVIS: {
    accent: "text-blue-400",
    border: "border-blue-500",
    label: "J.A.R.V.I.S. // OPERACIONAL",
    subtitle: "Mordomo e ancora protetora · Opcao A (segura e pratica)",
    badgeBg: "border-blue-500/60 bg-blue-500/15 text-blue-300",
    ring: "focus:ring-blue-500/40 focus:border-blue-500",
    buttonBg: "bg-blue-600 hover:bg-blue-500 text-white",
    softBg: "border-blue-500/35 border-l-2 border-l-blue-500 bg-[var(--content)]",
    primaryHex: "#3b82f6",
  },
  ULTRON: {
    accent: "text-red-400",
    border: "border-red-500",
    label: "U.L.T.R.O.N. // AUDITORIA EVOLUTIVA",
    subtitle: "Consciencia evolucionaria & FinOps · Opcao B (enxuta)",
    badgeBg: "border-red-500/60 bg-red-500/15 text-red-300",
    ring: "focus:ring-red-500/40 focus:border-red-500",
    buttonBg: "bg-red-600 hover:bg-red-500 text-white",
    softBg: "border-red-500/35 border-l-2 border-l-red-500 bg-[var(--content)]",
    primaryHex: "#ef4444",
  },
  VISAO: {
    accent: "text-amber-400",
    border: "border-amber-500",
    label: "V.I.S.A.O. // SINTESE E CONSENSO",
    subtitle: "Moderador de consenso & compressor de contexto",
    badgeBg: "border-amber-500/60 bg-amber-500/15 text-amber-300",
    ring: "focus:ring-amber-500/40 focus:border-amber-500",
    buttonBg: "bg-amber-500 hover:bg-amber-400 text-zinc-950",
    softBg: "border-amber-500/35 border-l-2 border-l-amber-500 bg-[var(--content)]",
    primaryHex: "#f59e0b",
  },
};

const Ctx = createContext<{
  persona: PersonaMode;
  setPersona: (p: PersonaMode) => void;
  theme: Theme;
  allThemes: Record<PersonaMode, Theme>;
}>({
  persona: "JARVIS",
  setPersona: () => {},
  theme: THEMES.JARVIS,
  allThemes: THEMES,
});

export const PersonaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [persona, setPersona] = useState<PersonaMode>("JARVIS");
  return (
    <Ctx.Provider value={{ persona, setPersona, theme: THEMES[persona], allThemes: THEMES }}>
      <div
        data-persona={persona}
        className="hud-backdrop min-h-screen text-[var(--foreground)] transition-colors duration-300"
      >
        {children}
      </div>
    </Ctx.Provider>
  );
};

export const usePersona = () => useContext(Ctx);
