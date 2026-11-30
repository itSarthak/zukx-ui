"use client";

import { useEffect, useRef } from "react";
import styles from "./setup.module.css";

function readGeometry() {
  const tokens = getComputedStyle(document.documentElement);
  const number = (name: string) =>
    Number.parseFloat(tokens.getPropertyValue(name));
  return {
    width: number("--zukx-size-halftone-viewbox-width"),
    height: number("--zukx-size-halftone-viewbox-height"),
    diameter: number("--zukx-size-halftone-dot-diameter"),
    gap: number("--zukx-size-halftone-dot-gap"),
    edge: number("--zukx-size-halftone-edge"),
    flow: number("--zukx-halftone-flow"),
    bands: number("--zukx-halftone-bands"),
    frameRate: number("--zukx-halftone-frame-rate"),
    duration: number("--zukx-duration-halftone"),
  };
}

function centeredGrid(size: number, gap: number, edge: number) {
  const count = 1 + Math.floor((size - 2 * edge) / gap);
  const start = (size - (count - 1) * gap) / 2;
  return Array.from({ length: count }, (_, index) => start + index * gap);
}

function ribbon(position: number, center: number, spread: number) {
  return Math.exp(-(((position - center) / spread) ** 2));
}

export function HalftoneBackground() {
  const background = useRef<SVGSVGElement>(null);
  const ink = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = background.current;
    const group = ink.current;
    if (!svg || !group) return;

    const geometry = readGeometry();
    if (
      Object.values(geometry).some(
        (value) => !Number.isFinite(value) || value <= 0,
      )
    )
      return;
    const {
      width,
      height,
      diameter,
      gap,
      edge,
      flow,
      bands,
      frameRate,
      duration,
    } = geometry;
    const frameInterval = 1000 / frameRate;

    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    const paths = Array.from({ length: bands }, (_, index) => {
      const strength = index / (bands - 1);
      const path = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path",
      );
      path.setAttribute(
        "stroke-width",
        String(diameter * (0.16 + 0.84 * strength ** 0.85)),
      );
      path.setAttribute("opacity", String(0.18 + 0.82 * strength));
      return path;
    });
    group.replaceChildren(...paths);

    const rows = centeredGrid(height, gap, edge);
    const grid = centeredGrid(width, gap, edge).map((x) => ({
      u: x / width,
      points: rows.map((y) => ({ v: y / height, command: `M${x},${y}h.01` })),
    }));

    function paintFrame(progress: number) {
      const phase = progress * 2 * Math.PI;
      const drift = flow * Math.sin(phase);
      const crossDrift = flow * Math.cos(phase);
      const commands: string[][] = paths.map(() => []);

      for (const { u, points } of grid) {
        const crest =
          0.45 +
          0.22 * Math.sin(5.7 * u + 1.7 * drift) +
          0.075 * Math.sin(10.6 * u - 1.8 * crossDrift);
        const undertow = 0.62 + 0.2 * Math.cos(5.0 * u - 1.45 * crossDrift);
        const lens = 0.38 + 0.62 * ribbon(u, 0.59 - 0.18 * drift, 0.42);

        for (const { v, command } of points) {
          const strength =
            0.07 +
            0.93 *
              Math.max(
                ribbon(v, crest, 0.118) * lens,
                0.68 * ribbon(v, undertow, 0.14),
              );
          const band = Math.min(bands - 1, Math.floor(strength * bands));
          commands[band].push(command);
        }
      }

      paths.forEach((path, index) =>
        path.setAttribute("d", commands[index].join("")),
      );
    }

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame: number | null = null;
    let elapsed = 0;
    let lastPaint: number | null = null;

    function tick(now: number) {
      const delta = lastPaint === null ? 0 : now - lastPaint;
      if (lastPaint === null || delta >= frameInterval - 1) {
        elapsed += Math.min(delta, 100);
        lastPaint = now;
        paintFrame((elapsed % duration) / duration);
      }
      frame = requestAnimationFrame(tick);
    }

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      lastPaint = null;
    }

    function syncPlayback() {
      stop();
      if (motion.matches) {
        elapsed = 0;
        paintFrame(0);
      } else if (!document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    }

    if (!motion.matches) paintFrame(0);
    syncPlayback();
    motion.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      stop();
      motion.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, []);

  return (
    <svg
      ref={background}
      className={styles.halftone}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={ink} fill="none" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}
