import React, { useEffect, useRef } from "react";
import { lerpChannel, lerpRgb, seededRandom } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface ParticleTitleProps {
  text: string;
  className?: string;
  as?: "h1" | "h2";
  compact?: boolean;
}

const DEFAULT_PAD_X = 110;
const DEFAULT_PAD_Y = 90;
const COMPACT_PAD_X = 36;
const COMPACT_PAD_Y = 22;

const REWIND = 0.75; // dispersa o nome anterior ao trocar de agente
const FORM = 2.0; // enxame converge formando o novo título
const WAVE_EVERY = 9; // onda sutil de energia atravessa as letras

interface TitleDot {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
  phase: number;
  size: number;
  toneMix: number;
  highlightBias: number;
  offsetX: number;
  offsetY: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (v: number) => 1 - Math.pow(1 - v, 3);

export const ParticleTitle: React.FC<ParticleTitleProps> = ({
  text,
  className = "",
  as = "h1",
  compact = false,
}) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previousDots = useRef<TitleDot[]>([]);
  const { persona, theme } = usePersona();
  const targetColorsRef = useRef(theme.particleColors);
  targetColorsRef.current = theme.particleColors;
  const padX = compact ? COMPACT_PAD_X : DEFAULT_PAD_X;
  const padY = compact ? COMPACT_PAD_Y : DEFAULT_PAD_Y;

  useEffect(() => {
    const title = titleRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!title || !canvas || !ctx) return;

    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const initial = targetColorsRef.current;
    const activePrimary: [number, number, number] = [...initial.primary];
    const activeSecondary: [number, number, number] = [...initial.secondary];
    const activeHighlight: [number, number, number] = [...initial.highlight];

    const pointer = {
      x: -9999,
      y: -9999,
      active: false,
    };

    let dots: TitleDot[] = [];
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let start = 0;
    let phase: "rewinding" | "forming" | "settled" = "forming";
    let cancelled = false;
    let formed = false;

    const build = () => {
      if (title.offsetWidth <= 0 || title.offsetHeight <= 0) return;
      w = title.offsetWidth + padX * 2;
      h = title.offsetHeight + padY * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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
      if (compact) {
        o.lineWidth = 0.9;
        o.strokeStyle = "#ffffff";
        o.strokeText(text, w / 2, h / 2);
      }
      o.fillText(text, w / 2, h / 2);

      const data = o.getImageData(0, 0, w, h).data;
      const rand = seededRandom(20261221 + text.length * 97);
      const clusters = Array.from({ length: 14 }, () => {
        const a = rand() * Math.PI * 2;
        const r = 0.65 + rand() * 0.45;
        return {
          x: w / 2 + Math.cos(a) * (w * 0.46) * r,
          y: h / 2 + Math.sin(a) * (h * 0.46) * r,
        };
      });

      dots = [];
      const sampleStep = compact ? 1 : 2;
      const swarmSpreadX = compact ? 22 : 44;
      const swarmSpreadY = compact ? 14 : 32;
      for (let y = 0; y < h; y += sampleStep) {
        for (let x = 0; x < w; x += sampleStep) {
          if (data[(y * w + x) * 4 + 3] < 128) continue;
          const cluster = clusters[Math.floor(rand() * clusters.length)];
          const inSwarm = rand() < 0.72;
          const angle = rand() * Math.PI * 2;
          const dist = 0.55 + rand() * 0.45;
          dots.push({
            sx: inSwarm
              ? cluster.x + (rand() - 0.5) * swarmSpreadX
              : w / 2 + Math.cos(angle) * (w * 0.48) * dist,
            sy: inSwarm
              ? cluster.y + (rand() - 0.5) * swarmSpreadY
              : h / 2 + Math.sin(angle) * (h * 0.48) * dist,
            tx: x,
            ty: y,
            delay: (x / w) * 0.28 + rand() * 0.14,
            phase: rand() * Math.PI * 2,
            size: compact ? 1.35 + rand() * 0.55 : 1.05 + rand() * 0.75,
            toneMix: rand(),
            highlightBias: rand() > 0.35 ? 0.55 + rand() * 0.45 : 0.25,
            offsetX: 0,
            offsetY: 0,
          });
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ev.clientX - rect.left;
      pointer.y = ev.clientY - rect.top;
      pointer.active =
        pointer.x >= 0 && pointer.x <= w && pointer.y >= 0 && pointer.y <= h;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const renderList = (
      list: TitleDot[],
      progress: number,
      elapsed: number,
      globalAlpha: number,
      isSettled: boolean
    ) => {
      if (w <= 0 || h <= 0) return;

      const target = targetColorsRef.current;
      lerpRgb(activePrimary, target.primary, 0.08);
      lerpRgb(activeSecondary, target.secondary, 0.08);
      lerpRgb(activeHighlight, target.highlight, 0.08);

      // mesmo rastro suave e brilho aditivo da esfera de fundo
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0, 0, 0, ${isSettled ? 0.46 : 0.34})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const waveProgress = (elapsed % WAVE_EVERY) / 1.4;
      const waveX = waveProgress <= 1 ? padX - 40 + waveProgress * (w - padX * 2 + 80) : -999;
      const repelRadius = 54;

      for (const d of list) {
        const p = easeOutCubic(clamp((progress - d.delay) / 0.62));
        const swirlArc = (1 - p) * Math.sin(p * Math.PI * 1.5 + d.phase) * 18;
        let x = d.sx + (d.tx - d.sx) * p + swirlArc * 0.45;
        let y = d.sy + (d.ty - d.sy) * p - swirlArc * 0.35;

        // micro-vibração nanorrobô contínua, bem contida quando formado para manter nitidez
        const jitterAmp = isSettled ? (compact ? 0.24 : 0.42) : 0.85;
        const jx = Math.sin(elapsed * 9 + d.phase * 7) * jitterAmp;
        const jy = Math.cos(elapsed * 11 + d.phase * 5) * jitterAmp;

        if (isSettled && pointer.active) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0.5 && distSq < repelRadius * repelRadius) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / repelRadius) * 14;
            d.offsetX += (dx / dist) * force * 0.25;
            d.offsetY += (dy / dist) * force * 0.25;
          }
        }

        d.offsetX *= 0.84;
        d.offsetY *= 0.84;
        x += jx + d.offsetX;
        y += jy + d.offsetY;

        const waveGlow =
          waveX > 0 ? Math.max(0, 1 - Math.abs(x - waveX) / 46) : 0;

        let rCol = lerpChannel(activePrimary[0], activeSecondary[0], d.toneMix);
        let gCol = lerpChannel(activePrimary[1], activeSecondary[1], d.toneMix);
        let bCol = lerpChannel(activePrimary[2], activeSecondary[2], d.toneMix);

        const hiMix = Math.min(1, d.highlightBias + waveGlow * 0.55);
        rCol = lerpChannel(rCol, activeHighlight[0], hiMix);
        gCol = lerpChannel(gCol, activeHighlight[1], hiMix);
        bCol = lerpChannel(bCol, activeHighlight[2], hiMix);

        const alpha = Math.min(
          0.98,
          (isSettled ? (compact ? 0.88 : 0.72) + waveGlow * 0.26 : 0.65) * globalAlpha
        );

        const s = d.size * (1 + waveGlow * 0.25);
        ctx.fillStyle = `rgba(${Math.round(rCol)}, ${Math.round(gCol)}, ${Math.round(bCol)}, ${alpha.toFixed(3)})`;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);

        // cintilação em cruz igual aos nanorrobôs do fundo
        if (
          isSettled &&
          d.highlightBias > 0.72 &&
          Math.sin(elapsed * 4.5 + d.phase * 11) > 0.96
        ) {
          ctx.fillRect(x - s * 1.9, y - 0.25, s * 3.8, 0.5);
          ctx.fillRect(x - 0.25, y - s * 1.9, 0.5, s * 3.8);
        }
      }
    };

    const tick = (now: number) => {
      if (!start) start = now;
      const elapsed = (now - start) / 1000;

      if (phase === "rewinding") {
        const t = clamp(elapsed / REWIND);
        renderList(previousDots.current, 1 - t, elapsed, 1 - t * 0.45, false);
        if (t >= 1) {
          phase = "forming";
          start = now;
        }
      } else if (phase === "forming") {
        const t = clamp(elapsed / FORM);
        renderList(dots, t, elapsed, Math.min(1, 0.35 + t * 0.65), false);
        if (t >= 1) {
          phase = "settled";
          formed = true;
          previousDots.current = dots;
        }
      } else {
        renderList(dots, 1, elapsed, 1, true);
      }

      raf = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      cancelAnimationFrame(raf);
      build();
      phase = "settled";
      formed = true;
      previousDots.current = dots;
      start = performance.now();
      raf = requestAnimationFrame(tick);
    };

    title.style.opacity = "0";

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(() => {
      if (cancelled) return;
      build();
      window.addEventListener("resize", handleResize);
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      window.addEventListener("pointerleave", handlePointerLeave);
      phase = previousDots.current.length ? "rewinding" : "forming";
      start = 0;
      raf = requestAnimationFrame(tick);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      if (formed) previousDots.current = dots;
      title.style.opacity = "";
    };
  }, [text, persona, compact, padX, padY]);

  const Tag = as;

  return (
    <div className="relative inline-block">
      <Tag ref={titleRef} className={`whitespace-nowrap ${className}`}>
        {text}
      </Tag>
      <canvas
        ref={canvasRef}
        data-testid="particle-title-canvas"
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
};
