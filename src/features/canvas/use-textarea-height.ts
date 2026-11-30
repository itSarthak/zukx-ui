import { useLayoutEffect, type RefObject } from "react";

export function useTextareaHeight(
  ref: RefObject<HTMLTextAreaElement | null>,
  value: string,
  styleKey?: string,
) {
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;

    function resize() {
      if (!field) return;
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    }

    resize();
    if (typeof ResizeObserver === "undefined") return;
    let width = field.getBoundingClientRect().width;
    const observer = new ResizeObserver(([entry]) => {
      const nextWidth = entry.target.getBoundingClientRect().width;
      if (nextWidth === width) return;
      width = nextWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [ref, value, styleKey]);
}
