import React, { useEffect, useRef } from "react";
import { mixRgb, prefersReducedMotion, seededRandom, toRgba } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface ParticleTitleProps {
  text: string;
  className?: string;
}

interface Dot {
  sx: number; // origem
  sy: number;
  tx: number; // destino (letra)
  ty: number;
  delay: number;
  phase: number;
  size: number;
  toneMix: number;
  highlight: number;
  offsetX: number; // desvio causado pelo mouse/toque
  offsetY: number;
}

interface Cloud {
  dots: Dot[];
  w: number;
  h: number;
}

// ---------- Ajustes ----------
const PAD_X = 110;
const PAD_Y = 90;
const REWIND = 0.75; // segundos para dispersar o nome anterior
const FORM = 2; // segundos para formar o nome
const WAVE_EVERY = 9; // intervalo da onda de brilho
const SMALL_FONT = 28; // abaixo disso (px), vira texto normal depois de formar

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - Math.pow(1 - v, 3);

// ---------- Cria as partículas a partir do formato das letras ----------
function createCloud(title: HTMLElement, text: string): Cloud {
  const w = title.offsetWidth + PAD_X * 2;
  const h = title.offsetHeight + PAD_Y * 2;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const o = off.getContext("2d");
  if (!o) return { dots: [], w, h };

  const cs = getComputedStyle(title);
  o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if ("letterSpacing" in o && cs.letterSpacing !== "normal") {
    (o as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing;
  }
  o.textAlign = "center";
  o.textBaseline = "middle";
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

  const dots: Dot[] = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (data[(y * w + x) * 4 + 3] < 128) continue;
      const cluster = clusters[Math.floor(rand() * clusters.length)];
      const inSwarm = rand() < 0.72;
      const angle = rand() * Math.PI * 2;
      const dist = 0.55 + rand() * 0.45;
      dots.push({
        sx: inSwarm
          ? cluster.x + (rand() - 0.5) * 44
          : w / 2 + Math.cos(angle) * (w * 0.48) * dist,
        sy: inSwarm
          ? cluster.y + (rand() - 0.5) * 32
          : h / 2 + Math.sin(angle) * (h * 0.48) * dist,
        tx: x,
        ty: y,
        delay: (x / w) * 0.28 + rand() * 0.14,
        phase: rand() * Math.PI * 2,
        size: 1.05 + rand() * 0.75,
        toneMix: rand(),
        highlight: rand() > 0.35 ? 0.55 + rand() * 0.45 : 0.25,
        offsetX: 0,
        offsetY: 0,
      });
    }
  }
  return { dots, w, h };
}

export const ParticleTitle: React.FC<ParticleTitleProps> = ({ text, className = "" }) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previousRef = useRef<Cloud | null>(null);
  const { persona, theme } = usePersona();
  const colorsRef = useRef(theme.particleColors);
  colorsRef.current = theme.particleColors;

  useEffect(() => {
    const title = titleRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!title || !canvas || !ctx || prefersReducedMotion()) return;

    let cloud: Cloud = { dots: [], w: 0, h: 0 };
    let phase: "rewind" | "form" | "settled" = "form";
    let raf = 0;
    let start = 0;
    let cancelled = false;
    let titleSize = "";
    const pointer = { x: -9999, y: -9999 };

    const isSmall = () => parseFloat(getComputedStyle(title).fontSize) < SMALL_FONT;

    const build = () => {
      titleSize = `${title.offsetWidth}x${title.offsetHeight}`;
      cloud = createCloud(title, text);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = cloud.w * dpr;
      canvas.height = cloud.h * dpr;
      canvas.style.width = `${cloud.w}px`;
      canvas.style.height = `${cloud.h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // texto pequeno: troca as partículas por texto de verdade, bem nítido
    const showSolidText = () => {
      const { primary, highlight } = colorsRef.current;
      title.style.transition = "color 0.5s";
      title.style.color = toRgba(mixRgb(primary, highlight, 0.65));
      ctx.clearRect(0, 0, cloud.w, cloud.h);
    };

    const render = (list: Cloud, progress: number, elapsed: number, alpha: number) => {
      const settled = phase === "settled";
      const { primary, secondary, highlight } = colorsRef.current;
      // centraliza nomes de larguras diferentes (rewind ao trocar de agente)
      const shiftX = (cloud.w - list.w) / 2;
      const shiftY = (cloud.h - list.h) / 2;

      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0, 0, 0, ${settled ? 0.46 : 0.34})`;
      ctx.fillRect(0, 0, cloud.w, cloud.h);
      ctx.globalCompositeOperation = "lighter";

      const wave = (elapsed % WAVE_EVERY) / 1.4;
      const waveX = wave <= 1 ? PAD_X - 40 + wave * (cloud.w - PAD_X * 2 + 80) : -999;

      for (const d of list.dots) {
        const p = easeOut(clamp((progress - d.delay) / 0.62));
        const swirlArc = (1 - p) * Math.sin(p * Math.PI * 1.5 + d.phase) * 18;
        let x = d.sx + (d.tx - d.sx) * p + swirlArc * 0.45 + shiftX;
        let y = d.sy + (d.ty - d.sy) * p - swirlArc * 0.35 + shiftY;

        if (settled) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1 && dist < 54) {
            const force = (1 - dist / 54) * 3.5;
            d.offsetX += (dx / dist) * force;
            d.offsetY += (dy / dist) * force;
          }
        }
        d.offsetX *= 0.84;
        d.offsetY *= 0.84;

        const jitter = settled ? 0.42 : 0.85;
        x += d.offsetX + Math.sin(elapsed * 9 + d.phase * 7) * jitter;
        y += d.offsetY + Math.cos(elapsed * 11 + d.phase * 5) * jitter;

        const glow = Math.max(0, 1 - Math.abs(x - waveX) / 46);
        const base = mixRgb(primary, secondary, d.toneMix);
        const color = mixRgb(base, highlight, Math.min(1, d.highlight + glow * 0.55));
        const dotAlpha = Math.min(0.98, (settled ? 0.72 + glow * 0.26 : 0.65) * alpha);
        const s = d.size * (1 + glow * 0.25);
        ctx.fillStyle = toRgba(color, dotAlpha);
        ctx.fillRect(x - s / 2, y - s / 2, s, s);

        if (settled && d.highlight > 0.72 && Math.sin(elapsed * 4.5 + d.phase * 11) > 0.96) {
          ctx.fillRect(x - s * 1.9, y - 0.25, s * 3.8, 0.5);
          ctx.fillRect(x - 0.25, y - s * 1.9, 0.5, s * 3.8);
        }
      }
    };

    const tick = (now: number) => {
      if (!start) start = now;
      const elapsed = (now - start) / 1000;

      if (phase === "rewind" && previousRef.current) {
        const t = clamp(elapsed / REWIND);
        render(previousRef.current, 1 - t, elapsed, 1 - t * 0.45);
        if (t >= 1) {
          phase = "form";
          start = now;
        }
      } else if (phase === "form") {
        const t = clamp(elapsed / FORM);
        render(cloud, t, elapsed, 0.35 + t * 0.6);
        if (t >= 1) {
          phase = "settled";
          previousRef.current = cloud;
          if (isSmall()) return showSolidText();
        }
      } else {
        render(cloud, 1, elapsed, 0.95);
      }
      raf = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      // no celular a barra do navegador dispara resize: ignora se o título não mudou
      if (`${title.offsetWidth}x${title.offsetHeight}` === titleSize) return;
      cancelAnimationFrame(raf);
      build();
      phase = "settled";
      previousRef.current = cloud;
      title.style.color = "transparent";
      if (isSmall()) showSolidText();
      else raf = requestAnimationFrame(tick);
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ev.clientX - rect.left;
      pointer.y = ev.clientY - rect.top;
    };
    const releasePointer = () => {
      pointer.x = pointer.y = -9999;
    };

    title.style.transition = "";

    (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (cancelled) return;
      build();
      if (cloud.dots.length > 0) {
        title.style.color = "transparent";
      }
      phase = previousRef.current ? "rewind" : "form";
      window.addEventListener("resize", handleResize);
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      window.addEventListener("pointerup", releasePointer);
      window.addEventListener("pointercancel", releasePointer);
      raf = requestAnimationFrame(tick);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", releasePointer);
      window.removeEventListener("pointercancel", releasePointer);
      title.style.transition = "";
      title.style.color = "";
    };
  }, [text, persona]);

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
