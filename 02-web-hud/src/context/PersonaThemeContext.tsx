import React, { createContext, useContext, useState } from "react";

export type PersonaMode = "JARVIS" | "ULTRON" | "VISAO";

export type PersonaTheme = {
  mode: PersonaMode;
  title: string;
  shortName: string;
  subtitle: string;
  accentText: string;
  accentPill: string;
  activeButton: string;
  ringFocus: string;
  dotColor: string;
};

const PERSONA_THEMES: Record<PersonaMode, PersonaTheme> = {
  JARVIS: {
    mode: "JARVIS",
    title: "J.A.R.V.I.S. AI",
    shortName: "J.A.R.V.I.S.",
    subtitle: "Assistente operacional distribuído — digite sua solicitação abaixo.",
    accentText: "text-indigo-300",
    accentPill: "border-indigo-400/40 bg-indigo-500/15 text-indigo-200",
    activeButton: "bg-indigo-500 hover:bg-indigo-400 text-white",
    ringFocus: "focus-within:border-indigo-400/50 focus-within:ring-indigo-500/20",
    dotColor: "bg-indigo-400",
  },
  ULTRON: {
    mode: "ULTRON",
    title: "U.L.T.R.O.N. AI",
    shortName: "U.L.T.R.O.N.",
    subtitle: "Auditoria evolutiva e FinOps — exponha seu plano abaixo.",
    accentText: "text-red-300",
    accentPill: "border-red-400/40 bg-red-500/15 text-red-200",
    activeButton: "bg-red-500 hover:bg-red-400 text-white",
    ringFocus: "focus-within:border-red-400/50 focus-within:ring-red-500/20",
    dotColor: "bg-red-400",
  },
  VISAO: {
    mode: "VISAO",
    title: "V.I.S.Ã.O. AI",
    shortName: "V.I.S.Ã.O.",
    subtitle: "Síntese, consenso e memória RAG — envie seu contexto abaixo.",
    accentText: "text-amber-300",
    accentPill: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    activeButton: "bg-amber-400 hover:bg-amber-300 text-neutral-950",
    ringFocus: "focus-within:border-amber-400/50 focus-within:ring-amber-500/20",
    dotColor: "bg-amber-400",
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
