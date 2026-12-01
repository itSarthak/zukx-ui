"use client";

import { Toaster } from "sonner";
import { useWorkspaceAppearance } from "@/shared/workspace-appearance";

export const TOAST_DURATION_MS = 3200;

export function AppToaster() {
  const { theme } = useWorkspaceAppearance();

  return (
    <Toaster
      position="top-right"
      richColors
      closeButton
      duration={TOAST_DURATION_MS}
      swipeDirections={["right"]}
      theme={theme === "dark" ? "dark" : "light"}
    />
  );
}
