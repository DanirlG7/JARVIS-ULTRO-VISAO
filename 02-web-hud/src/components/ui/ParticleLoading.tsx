import React, { useEffect, useRef } from "react";
import { lerpChannel, seededRandom } from "@/components/ui/particle-utils";
import { usePersona } from "@/context/PersonaThemeContext";

interface CellDot {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  delay: number;
  phase: number;
  size: number;
  toneMix: number;
  highlightBias: number;
}

export const ParticleLoading: React.FC<{ text?: string }> = ({ text = "Loading..." }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { persona, theme } = usePersona();
  const colorsRef = useRef(theme.particleColors);
  colorsRef.current = theme.particleColors;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.("2d");
    if (!canvas || !ctx) return;

    const w = 180;
    const h = 44;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const o = off.getContext("2d");
    if (!o) return;

    o.font = '700 18px "Oxanium", "Plus Jakarta Sans", system-ui, sans-serif';
    o.textAlign = "left";
    o.textBaseline = "middle";
    o.fillStyle = "#ffffff";
    o.lineWidth = 0.7;
    o.strokeStyle = "#ffffff";
    o.strokeText(text, 8, h / 2);
    o.fillText(text, 8, h / 2);

    const data = o.getImageData(0, 0, w, h).data;
    const rand = seededRandom(20261223 + text.length * 41);
    const dots: CellDot[] = [];

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (data[(y * w + x) * 4 + 3] < 128) continue;
        const angle = rand() * Math.PI * 2;
        const dist = 12 + rand() * 24;
        dots.push({
          sx: x + Math.cos(angle) * dist,
          sy: y + Math.sin(angle) * dist * 0.65,
          tx: x,
          ty: y,
          delay: (x / w) * 0.35 + rand() * 0.1,
          phase: rand() * Math.PI * 2,
          size: 1.0 + rand() * 0.55,
          toneMix: rand(),
          highlightBias: rand() > 0.4 ? 0.55 + rand() * 0.45 : 0.25,
        });
      }
    }

    let raf = 0;
    let start = 0;

    const draw = (now: number) => {
      if (!start) start = now;
      const elapsed = reducedMotion ? 1.5 : (now - start) / 1000;
      const formProgress = Math.min(1, elapsed / 1.1);
      const { primary, secondary, highlight } = colorsRef.current;

      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      const waveX = ((elapsed * 0.85) % 1.4) * w;

      for (const d of dots) {
        const local = Math.min(1, Math.max(0, (formProgress - d.delay) / 0.55));
        const ease = 1 - Math.pow(1 - local, 3);
        const orbit = (1 - ease) * Math.sin(elapsed * 4 + d.phase) * 5;
        const jx = Math.sin(elapsed * 8 + d.phase * 5) * 0.35;
        const jy = Math.cos(elapsed * 9 + d.phase * 7) * 0.35;

        const x = d.sx + (d.tx - d.sx) * ease + orbit + jx;
        const y = d.sy + (d.ty - d.sy) * ease + jy;

        const waveGlow = Math.max(0, 1 - Math.abs(x - waveX) / 34);
        let r = lerpChannel(primary[0], secondary[0], d.toneMix);
        let g = lerpChannel(primary[1], secondary[1], d.toneMix);
        let b = lerpChannel(primary[2], secondary[2], d.toneMix);

        const hi = Math.min(1, d.highlightBias + waveGlow * 0.55);
        r = lerpChannel(r, highlight[0], hi);
        g = lerpChannel(g, highlight[1], hi);
        b = lerpChannel(b, highlight[2], hi);

        const alpha = Math.min(0.96, (0.62 + waveGlow * 0.34) * (0.35 + ease * 0.65));
        const s = d.size * (1 + waveGlow * 0.25);
        ctx.fillStyle = `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(2)})`;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw);
      }
    };

    if (reducedMotion) {
      draw(performance.now());
    } else {
      raf = requestAnimationFrame(draw);
    }

    return () => cancelAnimationFrame(raf);
  }, [text, persona]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={text}
      className="flex items-center gap-2 py-2"
    >
      <span className={`h-2 w-2 rounded-full ${theme.dotColor} animate-pulse`} />
      <canvas ref={canvasRef} className="h-[44px] w-[180px]" aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </div>
  );
};
