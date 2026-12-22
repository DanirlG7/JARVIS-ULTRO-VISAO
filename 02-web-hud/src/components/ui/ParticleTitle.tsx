import React, { useEffect, useRef } from "react";
import { usePersona } from "@/context/PersonaThemeContext";

interface ParticleTitleProps {
  text: string;
  className?: string; // as mesmas classes do h1 atual
}

// folga do canvas em volta do título, para as partículas voarem
const PAD_X = 120;
const PAD_Y = 140;

// duração de cada fase, em segundos
const BOUNCE = 1.8; // entra quicando
const HOLD = 4; // fica formado (com um "balão" no começo)
const REWIND = 0.7; // volta de ré, bem rápido
const PAUSE = 0.3;
const MAX_DELAY = 0.5; // atraso da esquerda para a direita

interface Dot {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
  curve: number;
}

// curva de "quique"
function bounceOut(x: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

export const ParticleTitle: React.FC<ParticleTitleProps> = ({ text, className = "" }) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { theme } = usePersona();

  useEffect(() => {
    const title = titleRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!title || !canvas || !ctx) return;

    // quem pediu menos movimento vê o título normal
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let dots: Dot[] = [];
    let w = 0;
    let h = 0;
    let raf = 0;
    let start = 0;
    let cancelled = false;

    const build = () => {
      if (title.offsetWidth <= 0 || title.offsetHeight <= 0) return;
      w = title.offsetWidth + PAD_X * 2;
      h = title.offsetHeight + PAD_Y * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // desenha o texto fora da tela para descobrir onde vai cada partícula
      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const o = off.getContext("2d");
      if (!o) return;
      const cs = getComputedStyle(title);
      o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ("letterSpacing" in o && cs.letterSpacing !== "normal") {
        (o as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing;
      }
      o.textAlign = "center";
      o.textBaseline = "middle";
      o.fillStyle = "#ffffff";
      o.fillText(text, w / 2, h / 2);

      const data = o.getImageData(0, 0, w, h).data;
      dots = [];
      for (let y = 0; y < h; y += 2) {
        for (let x = 0; x < w; x += 2) {
          if (data[(y * w + x) * 4 + 3] < 128) continue;
          const angle = Math.random() * Math.PI * 2;
          const dist = 0.7 + Math.random() * 0.3;
          dots.push({
            sx: w / 2 + Math.cos(angle) * (w / 2) * dist,
            sy: h / 2 + Math.sin(angle) * (h / 2) * dist,
            tx: x,
            ty: y,
            delay: (x / w) * MAX_DELAY,
            curve: (Math.random() - 0.5) * 80,
          });
        }
      }
    };

    const frame = (now: number) => {
      if (!start) start = now;
      const t = ((now - start) / 1000) % (BOUNCE + HOLD + REWIND + PAUSE);

      // "clock" é o tempo da animação; no rewind ele anda para trás
      let clock = t;
      let rewinding = false;
      if (t > BOUNCE + HOLD) {
        rewinding = true;
        clock = BOUNCE * Math.max(0, 1 - (t - BOUNCE - HOLD) / REWIND);
      }

      // efeito balão: infla e volta logo depois de formar
      const b = (t - BOUNCE) / 0.6;
      const scale = b > 0 && b < 1 ? 1 + Math.sin(b * Math.PI) * 0.12 : 1;

      // apaga aos poucos para deixar rastro (mais longo no rewind)
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0, 0, 0, ${rewinding ? 0.25 : 0.55})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      const [r, g, bl] = theme.particleColors.highlight;
      ctx.fillStyle = `rgb(${r}, ${g}, ${bl})`;
      ctx.globalAlpha = t > BOUNCE + HOLD + REWIND ? 0 : Math.min(1, clock / 0.3);

      for (const d of dots) {
        const p = Math.min(1, Math.max(0, (clock - d.delay) / (BOUNCE - MAX_DELAY)));
        const move = 1 - Math.pow(1 - p, 3);
        const fall = bounceOut(p);
        let x = d.sx + (d.tx - d.sx) * move + Math.sin(p * Math.PI) * d.curve;
        let y = d.sy + (d.ty - d.sy) * fall;
        x = w / 2 + (x - w / 2) * scale;
        y = h / 2 + (y - h / 2) * scale;
        ctx.fillRect(x, y, 1.6, 1.6);
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const restart = () => {
      cancelAnimationFrame(raf);
      start = 0;
      build();
      title.style.color = "transparent"; // o h1 continua no layout e nos leitores de tela
      raf = requestAnimationFrame(frame);
    };

    // espera a fonte carregar antes de ler o formato das letras
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(() => {
      if (cancelled) return;
      restart();
      window.addEventListener("resize", restart);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", restart);
      title.style.color = "";
    };
  }, [text, theme.particleColors]);

  return (
    <div className="relative inline-block">
      <h1 ref={titleRef} className={`whitespace-nowrap ${className}`}>
        {text}
      </h1>
      <canvas
        ref={canvasRef}
        data-testid="particle-title-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
};
