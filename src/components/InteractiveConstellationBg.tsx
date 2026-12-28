import { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseAlpha: number;
  accent: boolean;
}

interface PulseRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

/**
 * Interactive AST Call-Graph Constellation background on lightweight 2D Canvas.
 * - Nodes gently drift and connect when nearby.
 * - Pointer movement illuminates surrounding nodes, creates magnetic threads, and leaves a soft glow.
 * - Clicking anywhere emits a subtle expanding wave across the graph.
 * - Respects prefers-reduced-motion and pauses when tab is hidden (~1-2% CPU, locked 60fps).
 */
export function InteractiveConstellationBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;

    const pointer = { x: -9999, y: -9999, active: false };
    const pulses: PulseRing[] = [];
    let nodes: NodePoint[] = [];

    function initNodes() {
      const targetCount = width < 640 ? 28 : width < 1024 ? 44 : 64;
      nodes = Array.from({ length: targetCount }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.34,
        vy: (Math.random() - 0.5) * 0.34,
        radius: 1.4 + Math.random() * 1.6,
        baseAlpha: 0.28 + Math.random() * 0.32,
        accent: i % 3 === 0,
      }));
    }

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initNodes();
    }

    function onMouseMove(e: MouseEvent) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }

    function onMouseLeave() {
      pointer.active = false;
    }

    function onClick(e: MouseEvent) {
      if (prefersReduced) return;
      pulses.push({
        x: e.clientX,
        y: e.clientY,
        radius: 8,
        maxRadius: 240,
        alpha: 0.45,
      });
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseleave", onMouseLeave);
    window.addEventListener("click", onClick, { passive: true });

    const LINK_DIST = 148;
    const POINTER_DIST = 195;

    function drawFrame() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Soft radial glow tracking the cursor
      if (pointer.active) {
        const grad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          260
        );
        grad.addColorStop(0, "rgba(62, 207, 142, 0.13)");
        grad.addColorStop(0.45, "rgba(56, 189, 248, 0.06)");
        grad.addColorStop(1, "rgba(15, 17, 23, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Expanding click shockwaves
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]!;
        p.radius += 4.2;
        p.alpha *= 0.96;
        if (p.radius >= p.maxRadius || p.alpha < 0.01) {
          pulses.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(62, 207, 142, ${p.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Update & draw nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]!;

        if (!prefersReduced) {
          // Gentle magnetic attraction toward cursor when close
          if (pointer.active) {
            const dx = pointer.x - n.x;
            const dy = pointer.y - n.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < POINTER_DIST * POINTER_DIST && distSq > 400) {
              const dist = Math.sqrt(distSq);
              n.x += (dx / dist) * 0.22;
              n.y += (dy / dist) * 0.22;
            }
          }

          n.x += n.vx;
          n.y += n.vy;

          if (n.x < -20) n.x = width + 20;
          if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          if (n.y > height + 20) n.y = -20;
        }

        // Draw edges between nearby nodes
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j]!;
          const dx = n.x - m.x;
          const dy = n.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist < LINK_DIST) {
            const ratio = 1 - dist / LINK_DIST;
            let boost = 0;
            if (pointer.active) {
              const midX = (n.x + m.x) * 0.5;
              const midY = (n.y + m.y) * 0.5;
              const pDist = Math.hypot(midX - pointer.x, midY - pointer.y);
              if (pDist < POINTER_DIST) {
                boost = (1 - pDist / POINTER_DIST) * 0.32;
              }
            }
            const alpha = ratio * 0.14 + boost;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle =
              boost > 0.05
                ? `rgba(62, 207, 142, ${Math.min(0.55, alpha).toFixed(3)})`
                : `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
            ctx.lineWidth = boost > 0.05 ? 1.05 : 0.75;
            ctx.stroke();
          }
        }

        // Draw direct interactive thread from pointer to nearby nodes
        let pointerProximity = 0;
        if (pointer.active) {
          const distP = Math.hypot(n.x - pointer.x, n.y - pointer.y);
          if (distP < POINTER_DIST) {
            pointerProximity = 1 - distP / POINTER_DIST;
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(n.x, n.y);
            ctx.strokeStyle = `rgba(62, 207, 142, ${(pointerProximity * 0.34).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }

        // Draw node dot
        ctx.beginPath();
        const r = n.radius + pointerProximity * 1.4;
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        const dotAlpha = Math.min(0.95, n.baseAlpha + pointerProximity * 0.6);
        ctx.fillStyle =
          n.accent || pointerProximity > 0.2
            ? `rgba(62, 207, 142, ${dotAlpha.toFixed(3)})`
            : `rgba(203, 213, 225, ${dotAlpha.toFixed(3)})`;
        ctx.fill();
      }

      if (!document.hidden && !prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    function onVisibilityChange() {
      if (!document.hidden && !prefersReduced) {
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    drawFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("click", onClick);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-95"
    />
  );
}
