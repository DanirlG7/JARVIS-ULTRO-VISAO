import React, { useEffect, useRef } from "react";
import { usePersona } from "@/context/PersonaThemeContext";

interface ParticleTitleProps {
  text: string;
  className?: string; // as mesmas classes do h1 atual
}

// folga do canvas em volta do título, para as partículas voarem
const PAD_X = 120;
const PAD_Y = 140;

// tempos em segundos (aumente para ficar mais lento)
const REWIND = 1.2; // desfaz o nome anterior ao trocar de agente
const FORM = 2.8; // partículas formam o nome
const SOLIDIFY = 2.4; // viram metal líquido e endurecem
const SHINE = 2.5; // passagem do brilho com o nome parado
const SHINE_EVERY = 12; // intervalo entre um brilho e outro

interface Dot {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => v * v * (3 - 2 * v);

export const ParticleTitle: React.FC<ParticleTitleProps> = ({ text, className = "" }) => {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previousDots = useRef<Dot[]>([]);
  const { persona, theme } = usePersona();
  const colorRef = useRef(theme.particleColors.highlight);
  colorRef.current = theme.particleColors.highlight;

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

    const metal = document.createElement("canvas");
    const m = metal.getContext("2d");
    if (!m) return;

    let dots: Dot[] = [];
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let timer = 0;
    let cancelled = false;
    let formed = false;

    const setFont = (c: CanvasRenderingContext2D) => {
      const cs = getComputedStyle(title);
      c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ("letterSpacing" in c && cs.letterSpacing !== "normal") {
        (c as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing;
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
    };

    const build = () => {
      if (title.offsetWidth <= 0 || title.offsetHeight <= 0) return;
      w = title.offsetWidth + PAD_X * 2;
      h = title.offsetHeight + PAD_Y * 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = metal.width = w * dpr;
      canvas.height = metal.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const off = document.createElement("canvas");
      off.width = w;
      off.height = h;
      const o = off.getContext("2d");
      if (!o) return;
      setFont(o);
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
            delay: (x / w) * 0.3 + Math.random() * 0.1,
          });
        }
      }
    };

    const drawDots = (list: Dot[], progress: number, alpha: number) => {
      const [r, g, b] = colorRef.current;
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.globalAlpha = alpha;
      for (const d of list) {
        const p = ease(clamp((progress - d.delay) / 0.6));
        ctx.fillRect(d.sx + (d.tx - d.sx) * p, d.sy + (d.ty - d.sy) * p, 1.6, 1.6);
      }
      ctx.globalAlpha = 1;
    };

    // liquid: 1 = ondulando, 0 = sólido | shine: posição do brilho (0 a 1) ou -1
    const drawMetal = (alpha: number, liquid: number, time: number, shine: number) => {
      if (w <= 0 || h <= 0) return;
      const [r, g, b] = colorRef.current;
      const size = parseFloat(getComputedStyle(title).fontSize) || 48;

      m.setTransform(dpr, 0, 0, dpr, 0, 0);
      m.globalCompositeOperation = "source-over";
      m.clearRect(0, 0, w, h);
      setFont(m);

      // cromado: faixas claras e escuras, com um leve reflexo da cor do agente
      const chrome = m.createLinearGradient(0, h / 2 - size / 2, 0, h / 2 + size / 2);
      chrome.addColorStop(0, "#ffffff");
      chrome.addColorStop(0.3, "#c9d1dc");
      chrome.addColorStop(0.5, "#6b7585");
      chrome.addColorStop(0.56, "#f4f7fb");
      chrome.addColorStop(0.8, `rgb(${r}, ${g}, ${b})`);
      chrome.addColorStop(1, "#e6eaf0");
      m.fillStyle = chrome;
      m.fillText(text, w / 2, h / 2);

      if (shine >= 0) {
        m.globalCompositeOperation = "source-atop";
        const x = PAD_X - 80 + shine * (w - PAD_X * 2 + 160);
        const light = m.createLinearGradient(x - 50, 0, x + 50, 30);
        light.addColorStop(0, "rgba(255,255,255,0)");
        light.addColorStop(0.5, "rgba(255,255,255,0.95)");
        light.addColorStop(1, "rgba(255,255,255,0)");
        m.fillStyle = light;
        m.fillRect(0, 0, w, h);
      }

      // copia em fatias verticais para criar a ondulação líquida
      ctx.globalAlpha = alpha;
      const step = 2;
      for (let x = 0; x < w; x += step) {
        const sliceW = Math.min(step, w - x);
        const dy = Math.sin(x * 0.07 + time * 4) * 5 * liquid;
        ctx.drawImage(metal, x * dpr, 0, sliceW * dpr, h * dpr, x, dy, sliceW, h);
      }
      ctx.globalAlpha = 1;
    };

    // roda uma animação uma única vez e para
    const play = (seconds: number, draw: (t: number) => void, done: () => void) => {
      let start = 0;
      const frame = (now: number) => {
        if (!start) start = now;
        const t = Math.min(seconds, (now - start) / 1000);
        ctx.clearRect(0, 0, w, h);
        draw(t);
        if (t < seconds) raf = requestAnimationFrame(frame);
        else done();
      };
      raf = requestAnimationFrame(frame);
    };

    // parado: só um brilho lento de vez em quando
    const rest = () => {
      timer = window.setTimeout(() => {
        play(SHINE, (t) => drawMetal(1, 0, 0, t / SHINE), rest);
      }, SHINE_EVERY * 1000);
    };

    const form = () => {
      build();
      play(
        FORM + SOLIDIFY,
        (t) => {
          const s = clamp((t - FORM) / SOLIDIFY);
          const fade = ease(clamp(s * 2));
          if (fade < 1) drawDots(dots, t / FORM, 1 - fade);
          if (s > 0) drawMetal(fade, 1 - ease(s), t, s);
        },
        () => {
          formed = true;
          previousDots.current = dots;
          drawMetal(1, 0, 0, -1);
          rest();
        }
      );
    };

    const handleResize = () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      build();
      formed = true;
      drawMetal(1, 0, 0, -1); // redimensionar não repete a animação
      rest();
    };

    title.style.color = "transparent";

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(() => {
      if (cancelled) return;
      window.addEventListener("resize", handleResize);
      const old = previousDots.current;
      if (!old.length) return form();
      // trocou de agente: rebobina o nome anterior e forma o novo
      build();
      play(REWIND, (t) => drawDots(old, 1 - t / REWIND, 1 - ease(t / REWIND) * 0.6), form);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
      if (formed) previousDots.current = dots;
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
