import { useInView } from "motion/react";
import { useEffect, useRef } from "react";
import { useMotion } from "@/lib/motion";

const GLYPHS = " .·:;=+(){}<>/#";
const CELL_W = 9;
const CELL_H = 14;

/**
 * Drifting field of code symbols drawn on a canvas in the current text colour.
 * `shape` decides where it is dense: a rising wave, or both side edges.
 */
export function AsciiField({
  shape,
  className = "",
}: {
  shape: "wave" | "sides";
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const moving = useMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !inView) return;

    let frame = 0;
    let last = -Infinity;
    let drawnColor = "";

    function draw(time: number) {
      if (!canvas || !ctx) return;
      const color = getComputedStyle(canvas).color;
      // Redraw once in the new colour, then leave the main thread free for the fade.
      if (color === drawnColor && document.documentElement.classList.contains("theme-switching")) return;
      drawnColor = color;
      const { clientWidth: w, clientHeight: h } = canvas;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.font = '12px "Geist Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";

      const t = time / 1000;
      const cols = Math.ceil(w / CELL_W);
      const rows = Math.ceil(h / CELL_H);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const ny = y / rows;
          const noise =
            Math.sin(x * 0.16 + t * 0.9) +
            Math.sin(y * 0.42 - t * 0.7 + x * 0.05) +
            Math.sin((x + y) * 0.11 + t * 0.5);
          const density =
            shape === "wave"
              ? ny * 1.5 - 0.55 + Math.sin(nx * 7 + t * 0.6) * 0.16
              : Math.pow(Math.abs(nx - 0.5) * 2, 2.6) * 1.35 - 0.25;
          const value = density + noise * 0.14;
          if (value <= 0.06) continue;
          const glyph = GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(value * GLYPHS.length))];
          if (!glyph || glyph === " ") continue;
          ctx.globalAlpha = Math.min(1, 0.25 + value * 0.8);
          ctx.fillText(glyph, x * CELL_W, y * CELL_H);
        }
      }
      ctx.globalAlpha = 1;
    }

    function loop(time: number) {
      if (time - last > 70) {
        last = time;
        draw(time);
      }
      frame = requestAnimationFrame(loop);
    }

    if (moving) {
      frame = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(frame);
    }
    draw(4000);
    const redraw = () => draw(4000);
    window.addEventListener("resize", redraw);
    // A still frame has no loop to pick up the new colour when the theme changes.
    const themeObserver = new MutationObserver(redraw);
    themeObserver.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("resize", redraw);
      themeObserver.disconnect();
    };
  }, [inView, moving, shape]);

  return (
    <div ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
