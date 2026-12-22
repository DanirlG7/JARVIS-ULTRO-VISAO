import React, { createContext, useContext, useState } from "react";

export type PersonaMode = "JARVIS" | "ULTRON" | "VISAO";

export type RgbTuple = readonly [number, number, number];

export type PersonaTheme = {
  mode: PersonaMode;
  title: string;
  shortName: string;
  subtitle: string;
  accentText: string;
  accentPill: string;
  activeButton: string;
  ringFocus: string;
  ring: string;
  buttonBg: string;
  dotColor: string;
  particleColors: {
    primary: RgbTuple;
    secondary: RgbTuple;
    highlight: RgbTuple;
  };
};

const PERSONA_THEMES: Record<PersonaMode, PersonaTheme> = {
  JARVIS: {
    mode: "JARVIS",
    title: "J.A.R.V.I.S.",
    shortName: "J.A.R.V.I.S.",
    subtitle: "Operacional",
    accentText: "text-indigo-300",
    accentPill: "border-indigo-400/40 bg-indigo-500/15 text-indigo-200",
    activeButton: "bg-indigo-500 hover:bg-indigo-400 text-white",
    ringFocus: "focus-within:border-indigo-400/50 focus-within:ring-indigo-500/20",
    ring: "focus:ring-blue-500/40 focus:border-blue-500",
    buttonBg: "bg-blue-600 hover:bg-blue-500 text-white",
    dotColor: "bg-indigo-400",
    particleColors: {
      primary: [99, 102, 241],
      secondary: [56, 189, 248],
      highlight: [224, 231, 255],
    },
  },
  ULTRON: {
    mode: "ULTRON",
    title: "U.L.T.R.O.N.",
    shortName: "U.L.T.R.O.N.",
    subtitle: "Auditoria evolutiva e FinOps",
    accentText: "text-red-300",
    accentPill: "border-red-400/40 bg-red-500/15 text-red-200",
    activeButton: "bg-red-500 hover:bg-red-400 text-white",
    ringFocus: "focus-within:border-red-400/50 focus-within:ring-red-500/20",
    ring: "focus:ring-red-500/40 focus:border-red-500",
    buttonBg: "bg-red-600 hover:bg-red-500 text-white",
    dotColor: "bg-red-400",
    particleColors: {
      primary: [239, 68, 68],
      secondary: [249, 115, 22],
      highlight: [254, 202, 202],
    },
  },
  VISAO: {
    mode: "VISAO",
    title: "V.I.S.Ã.O.",
    shortName: "V.I.S.Ã.O.",
    subtitle: "Síntese, consenso e memória RAG",
    accentText: "text-amber-300",
    accentPill: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    activeButton: "bg-amber-400 hover:bg-amber-300 text-neutral-950",
    ringFocus: "focus-within:border-amber-400/50 focus-within:ring-amber-500/20",
    ring: "focus:ring-amber-500/40 focus:border-amber-500",
    buttonBg: "bg-amber-500 hover:bg-amber-400 text-zinc-950",
    dotColor: "bg-amber-400",
    particleColors: {
      primary: [245, 158, 11],
      secondary: [250, 204, 21],
      highlight: [254, 243, 199],
    },
  },
};

type PersonaContextValue = {
  persona: PersonaMode;
  setPersona: (mode: PersonaMode) => void;
  theme: PersonaTheme;
  allThemes: Record<PersonaMode, PersonaTheme>;
};

const PersonaContext = createContext<PersonaContextValue>({
  persona: "JARVIS",
  setPersona: () => {},
  theme: PERSONA_THEMES.JARVIS,
  allThemes: PERSONA_THEMES,
});

export const PersonaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [persona, setPersona] = useState<PersonaMode>("JARVIS");

  return (
    <PersonaContext.Provider
      value={{
        persona,
        setPersona,
        theme: PERSONA_THEMES[persona],
        allThemes: PERSONA_THEMES,
      }}
    >
      <div data-persona={persona} className="min-h-screen bg-black text-white">
        {children}
      </div>
    </PersonaContext.Provider>
  );
};

export const usePersona = () => useContext(PersonaContext);
