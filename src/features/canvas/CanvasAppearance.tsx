import { Settings2 } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { setWorkspaceAppearance } from "@/shared/workspace-appearance";
import styles from "./canvas.module.css";

const groups = [
  {
    key: "theme",
    label: "Theme",
    options: [
      ["light", "Light"],
      ["dark", "Dark"],
    ],
  },
  {
    key: "palette",
    label: "Palette",
    options: [
      ["green", "Green"],
      ["mono", "Monochrome"],
      ["blue", "Blue"],
    ],
  },
  {
    key: "width",
    label: "Canvas width",
    options: [
      ["standard", "Standard"],
      ["wide", "Full width"],
    ],
  },
  {
    key: "pattern",
    label: "Background",
    options: [
      ["dots", "Dots"],
      ["grid", "Grid"],
      ["plain", "Plain"],
    ],
  },
  {
    key: "spacing",
    label: "Pattern spacing",
    options: [
      ["compact", "Compact"],
      ["regular", "Regular"],
      ["spacious", "Spacious"],
    ],
  },
  {
    key: "contrast",
    label: "Pattern contrast",
    options: [
      ["subtle", "Subtle"],
      ["normal", "Normal"],
      ["strong", "Strong"],
    ],
  },
] as const;

const swatches: Record<string, string[]> = {
  green: ["#f2f5f3", "#aee5c3", "#215942", "#101715"],
  mono: ["#f2f2f2", "#bababa", "#515151", "#141414"],
  blue: ["#edf3fb", "#b1d0ff", "#254f92", "#111925"],
};

type Props = Record<(typeof groups)[number]["key"], string>;

export function CanvasAppearance(appearance: Props) {
  const id = useId();
  const popup = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const details = popup.current;
      if (
        details?.open &&
        event.target instanceof Node &&
        !details.contains(event.target)
      ) {
        details.open = false;
      }
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  return (
    <details
      ref={popup}
      className={styles.settings}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.stopPropagation();
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label="Appearance">
        <Settings2 size={17} /> Appearance
      </summary>
      <div
        className={styles.settingsPanel}
        role="group"
        aria-label="Appearance settings"
      >
        {groups.map(({ key, label, options }) => (
          <fieldset
            key={key}
            disabled={
              appearance.pattern === "plain" &&
              (key === "spacing" || key === "contrast")
            }
          >
            <legend>{label}</legend>
            <div className={styles.appearanceChoices}>
              {options.map(([value, name]) => {
                let sample: ReactNode;
                if (key === "pattern") {
                  sample = (
                    <span
                      className={styles.patternSample}
                      data-pattern={value}
                      aria-hidden="true"
                    />
                  );
                } else if (key === "palette") {
                  sample = (
                    <span className={styles.paletteSwatches} aria-hidden="true">
                      {swatches[value].map((color) => (
                        <span key={color} style={{ backgroundColor: color }} />
                      ))}
                    </span>
                  );
                }
                return (
                  <label key={value}>
                    <input
                      type="radio"
                      name={id + key}
                      value={value}
                      checked={appearance[key] === value}
                      onChange={() => setWorkspaceAppearance(key, value)}
                    />
                    {name}
                    {sample}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </details>
  );
}
