"use client";

import { useLayoutEffect, useRef } from "react";
import styles from "./setup.module.css";

export function HalftoneBackground() {
  const inkRef = useRef<SVGGElement>(null);

  useLayoutEffect(() => {
    const ink = inkRef.current;
    if (!ink || typeof window.matchMedia !== "function") return;

    // Ported from Prototype/pages/onboarding/halftone-background.js.
    const svgNamespace = "http://www.w3.org/2000/svg";
    const width = 1920;
    const height = 1080;
    const dotDiameter = 10;
    const spacing = 14;
    const edge = 24;
    const flow = 0.65;
    const duration = 12000;
    const frameInterval = 1000 / 30;
    const bands = Array.from({ length: 32 }, (_, index) => {
      const strength = index / 31;
      const path = document.createElementNS(svgNamespace, "path");
      path.setAttribute(
        "stroke-width",
        String(dotDiameter * (0.16 + 0.84 * strength ** 0.85)),
      );
      path.setAttribute("opacity", String(0.18 + 0.82 * strength));
      return path;
    });
    ink.append(...bands);

    function createGrid() {
      const columnCount = 1 + Math.floor((width - 2 * edge) / spacing);
      const rowCount = 1 + Math.floor((height - 2 * edge) / spacing);
      const left = (width - (columnCount - 1) * spacing) / 2;
      const top = (height - (rowCount - 1) * spacing) / 2;
      const rows = Array.from(
        { length: rowCount },
        (_, index) => top + index * spacing,
      );

      return Array.from({ length: columnCount }, (_, index) => {
        const x = left + index * spacing;
        return {
          u: x / width,
          points: rows.map((y) => ({
            v: y / height,
            command: `M${x},${y}h.01`,
          })),
        };
      });
    }

    const grid = createGrid();

    function ribbon(y: number, center: number, spread: number) {
      return Math.exp(-(((y - center) / spread) ** 2));
    }

    function paintFrame(progress: number) {
      const phase = progress * 2 * Math.PI;
      const drift = flow * Math.sin(phase);
      const crossDrift = flow * Math.cos(phase);
      const commands: string[][] = bands.map(() => []);

      for (const { u, points } of grid) {
        const crest =
          0.45 +
          0.22 * Math.sin(5.7 * u + 1.7 * drift) +
          0.075 * Math.sin(10.6 * u - 1.8 * crossDrift);
        const undertow = 0.62 + 0.2 * Math.cos(5.0 * u - 1.45 * crossDrift);
        const lens =
          0.38 + 0.62 * Math.exp(-(((u - 0.59 + 0.18 * drift) / 0.42) ** 2));

        for (const { v, command } of points) {
          const strength =
            0.07 +
            0.93 *
              Math.max(
                ribbon(v, crest, 0.118) * lens,
                0.68 * ribbon(v, undertow, 0.14),
              );
          const band = Math.min(
            bands.length - 1,
            Math.floor(strength * bands.length),
          );
          commands[band].push(command);
        }
      }

      bands.forEach((path, index) =>
        path.setAttribute("d", commands[index].join("")),
      );
    }

    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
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

    function syncPlayback() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      lastPaint = null;
      if (motionPreference.matches) {
        paintFrame(0);
      } else if (!document.hidden) {
        frame = requestAnimationFrame(tick);
      }
    }

    paintFrame(0);
    motionPreference.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      motionPreference.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
      bands.forEach((path) => path.remove());
    };
  }, []);

  return (
    <svg
      className={styles.halftone}
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g ref={inkRef} fill="none" stroke="currentColor" strokeLinecap="round" />
    </svg>
  );
}
