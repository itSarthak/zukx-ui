import { useLayoutEffect, useRef } from "react";
import { InlineFormatButtons } from "./CanvasToolbar";
import type { Format } from "./selection-format";
import styles from "./canvas.module.css";

export function QuickFormat({
  x,
  y,
  format,
  close,
  activeFormats,
}: {
  x: number;
  y: number;
  format: (format: Format) => void;
  close: (restoreFocus: boolean) => void;
  activeFormats?: ReadonlySet<Format>;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closePanel = useRef(close);

  useLayoutEffect(() => {
    closePanel.current = close;
  }, [close]);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const left = Math.max(
      8,
      Math.min(x, window.innerWidth - element.offsetWidth - 8),
    );
    const top =
      y + element.offsetHeight + 8 > window.innerHeight
        ? y - element.offsetHeight - 8
        : y;
    element.style.left = left + "px";
    element.style.top = Math.max(8, top) + "px";
    element.querySelector("button")?.focus({ preventScroll: true });
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !element?.contains(event.target))
        closePanel.current(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [x, y]);

  return (
    <div
      ref={panel}
      className={styles.quickFormat}
      role="group"
      aria-label="Quick formatting"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }}
    >
      <InlineFormatButtons format={format} activeFormats={activeFormats} />
      <select
        aria-label="Text size"
        defaultValue=""
        onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === "small" || value === "normal" || value === "large")
            format(value);
        }}
      >
        <option value="" disabled>
          Text size
        </option>
        <option value="small">Small</option>
        <option value="normal">Normal</option>
        <option value="large">Large</option>
      </select>
    </div>
  );
}
