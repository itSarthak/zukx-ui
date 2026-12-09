"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { engagementApi, type Viewer } from "../api/client";

type ViewerState = { status: "loading" | "ready"; viewer: Viewer | null };

const ViewerContext = createContext<ViewerState>({
  status: "ready",
  viewer: null,
});

/**
 * Resolves the signed-in reader client-side so public article HTML stays cacheable.
 * A failed lookup is treated as a guest and never blocks reading.
 */
export function ViewerProvider({
  children,
  initialViewer,
}: {
  children: ReactNode;
  initialViewer?: Viewer | null;
}) {
  const [state, setState] = useState<ViewerState>(
    initialViewer === undefined
      ? { status: "loading", viewer: null }
      : { status: "ready", viewer: initialViewer },
  );

  useEffect(() => {
    if (initialViewer !== undefined) return;
    const controller = new AbortController();
    engagementApi
      .viewer(controller.signal)
      .then(({ viewer }) => setState({ status: "ready", viewer }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: "ready", viewer: null });
        }
      });
    return () => controller.abort();
  }, [initialViewer]);

  const value = useMemo(() => state, [state]);
  return <ViewerContext value={value}>{children}</ViewerContext>;
}

export function useViewer(): ViewerState {
  return useContext(ViewerContext);
}
