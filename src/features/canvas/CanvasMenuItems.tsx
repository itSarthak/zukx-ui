import { ChevronRight, type LucideIcon } from "lucide-react";
import { useState } from "react";
import styles from "./canvas.module.css";

type MenuButton = {
  label: string;
  icon: LucideIcon;
  select: () => void;
  disabled?: boolean;
  danger?: boolean;
  tone?: "danger" | "warning";
};

type MenuGroup = {
  label: string;
  icon: LucideIcon;
  items: readonly MenuButton[];
};

export type MenuItem = MenuButton | MenuGroup | null;

function ActionButton({
  item,
  onSelect,
}: {
  item: MenuButton;
  onSelect?: () => void;
}) {
  const { icon: Icon, label, select, disabled, danger, tone } = item;
  return (
    <button
      type="button"
      data-danger={danger || tone === "danger" || undefined}
      data-tone={tone ?? (danger ? "danger" : undefined)}
      disabled={disabled}
      onClick={() => {
        onSelect?.();
        select();
      }}
    >
      <span className={styles.menuIcon} aria-hidden="true">
        <Icon size={15} />
      </span>
      {label}
    </button>
  );
}

export function CanvasMenuItems({
  items,
  onSelect,
}: {
  items: readonly MenuItem[];
  onSelect?: () => void;
}) {
  const [submenu, setSubmenu] = useState<string | null>(null);

  return items.map((item, index) => {
    if (!item) return <hr key={"separator-" + index} role="separator" />;
    if (!("items" in item))
      return <ActionButton key={item.label} item={item} onSelect={onSelect} />;

    const { icon: Icon, label } = item;
    const open = submenu === label;
    function close() {
      setSubmenu((current) => (current === label ? null : current));
    }

    return (
      <div
        key={label}
        className={styles.submenuAnchor}
        onMouseEnter={() => setSubmenu(label)}
        onMouseLeave={(event) => {
          if (
            !event.currentTarget
              .querySelector("[role=group]")
              ?.contains(document.activeElement)
          )
            close();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) close();
        }}
        onKeyDown={(event) => {
          if (open && (event.key === "Escape" || event.key === "ArrowLeft")) {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.querySelector("button")?.focus();
            close();
          }
        }}
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setSubmenu(label)}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              const group = event.currentTarget.parentElement;
              setSubmenu(label);
              requestAnimationFrame(() =>
                group
                  ?.querySelector<HTMLButtonElement>(
                    "[role=group] button:enabled",
                  )
                  ?.focus(),
              );
            }
          }}
        >
          <span className={styles.menuIcon} aria-hidden="true">
            <Icon size={15} />
          </span>
          {label}
          <ChevronRight
            size={14}
            className={styles.submenuArrow}
            aria-hidden="true"
          />
        </button>
        {open && (
          <div
            className={styles.commandSubmenu}
            role="group"
            aria-label={label}
          >
            {item.items.map((child) => (
              <ActionButton
                key={child.label}
                item={child}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    );
  });
}
