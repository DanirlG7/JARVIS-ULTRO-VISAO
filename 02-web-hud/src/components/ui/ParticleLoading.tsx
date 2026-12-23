import React, { useEffect, useRef, useState } from "react";
import { mixRgb, prefersReducedMotion, seededRandom, toRgba } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface ParticleLoadingProps {
  text?: string;
  compact?: boolean; // nome do agente acima da resposta
}

interface Dot {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
  phase: number;
  toneMix: number;
}

const FONT_FAMILY = '"Oxanium", "Plus Jakarta Sans", system-ui, sans-serif';

export const ParticleLoading: React.FC<ParticleLoadingProps> = ({
  text = "Loading...",
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [solid, setSolid] = useState(false);
  const { persona, theme } = usePersona();
  const colorsRef = useRef(theme.particleColors);
  colorsRef.current = theme.particleColors;

  const w = compact ? 116 : 190;
  const h = compact ? 24 : 44;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.("2d");
    const still = prefersReducedMotion();
    setSolid(compact && still);
    if (!canvas || !ctx || (compact && still)) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // ---------- formato das letras ----------
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const o = off.getContext("2d");
    if (!o) return;
    o.font = compact ? `700 12.5px ${FONT_FAMILY}` : `600 17px ${FONT_FAMILY}`;
    if ("letterSpacing" in o) {
      (o as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = compact
        ? "0.06em"
        : "0.08em";
    }
    o.textBaseline = "middle";
    o.fillText(text, compact ? 2 : 8, h / 2);
    const data = o.getImageData(0, 0, w, h).data;

    const rand = seededRandom(20261223 + text.length * 41);
    const dots: Dot[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] < 130) continue;
        const angle = rand() * Math.PI * 2;
        const dist = (compact ? 5 : 10) + rand() * (compact ? 10 : 22);
        dots.push({
          sx: x + Math.cos(angle) * dist,
          sy: y + Math.sin(angle) * dist * 0.6,
          tx: x,
          ty: y,
          delay: (x / w) * 0.35 + rand() * 0.1,
          phase: rand() * Math.PI * 2,
          toneMix: rand(),
        });
      }
    }

    // ---------- animação ----------
    let raf = 0;
    let start = 0;
    const draw = (now: number) => {
      if (!start) start = now;
      const elapsed = still ? 1.5 : (now - start) / 1000;
      const progress = Math.min(1, elapsed / (compact ? 0.8 : 1.15));

      // nome compacto: formou, vira texto de verdade e para
      if (compact && progress >= 1) {
        setSolid(true);
        return;
      }

      const { primary, secondary, highlight } = colorsRef.current;
      ctx.clearRect(0, 0, w, h);
      const waveX = ((elapsed * 0.75) % 1.6) * w;

      for (const d of dots) {
        const local = Math.min(1, Math.max(0, (progress - d.delay) / 0.55));
        const ease = 1 - Math.pow(1 - local, 3);
        const x = d.sx + (d.tx - d.sx) * ease + Math.sin(elapsed * 7 + d.phase * 5) * 0.15;
        const y = d.sy + (d.ty - d.sy) * ease + Math.cos(elapsed * 8 + d.phase * 7) * 0.15;
        const glow = Math.max(0, 1 - Math.abs(x - waveX) / 26);
        const color = mixRgb(mixRgb(primary, secondary, d.toneMix), highlight, 0.5 + glow * 0.35);
        ctx.fillStyle = toRgba(color, 0.4 + ease * 0.55);
        ctx.fillRect(x - 0.5, y - 0.5, 1.1, 1.1);
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [text, persona, compact, w, h]);

  if (compact) {
    const { primary, highlight } = theme.particleColors;
    return (
      <span className="relative inline-flex h-6 items-center" style={{ minWidth: w }}>
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          style={{ width: w, height: h }}
          className={`absolute left-0 transition-opacity duration-500 ${solid ? "opacity-0" : ""}`}
        />
        <span
          className={`whitespace-nowrap pl-0.5 text-[12.5px] font-bold tracking-[0.06em] transition-opacity duration-500 ${solid ? "opacity-100" : "opacity-0"}`}
          style={{ color: toRgba(mixRgb(primary, highlight, 0.65)), fontFamily: FONT_FAMILY }}
        >
          {text}
        </span>
      </span>
    );
  }

  return (
    <div role="status" aria-live="polite" aria-label={text} className="flex items-center gap-2 py-2">
      <span className={`h-2 w-2 rounded-full ${theme.dotColor} animate-pulse`} />
      <canvas ref={canvasRef} style={{ width: w, height: h }} aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </div>
  );
};
