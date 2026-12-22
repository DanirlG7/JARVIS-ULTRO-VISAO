import React from "react";
import { ParticleSphere } from "@/components/ui/particle-sphere";

interface MoonHorizonProps {
  compact?: boolean;
}

export const MoonHorizon: React.FC<MoonHorizonProps> = ({ compact = false }) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Brilho atmosférico superior muito sutil para profundidade */}
      <div className="absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-indigo-950/10 via-transparent to-transparent" />

      {/* Arco planetário/lunar luminoso estilo Ruixen Moon Chat */}
      <div
        className={`ruixen-moon-sphere absolute left-1/2 -translate-x-1/2 rounded-full aspect-square w-[190vw] min-w-[1300px] max-w-[2600px] ${
          compact ? "top-[64%] opacity-40" : "top-[34%] sm:top-[32%] opacity-95"
        }`}
      />

      {/* Esfera de partículas interativa atrás do chat com cor por persona */}
      <ParticleSphere compact={compact} />
    </div>
  );
};
