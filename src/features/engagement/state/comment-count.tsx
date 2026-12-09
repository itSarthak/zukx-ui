"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type CountState = {
  /** The visible comment count, or null until the first value is known. */
  count: number | null;
  /** Adopts the server's count (resets local adjustments). */
  setCount: (count: number) => void;
  /** Applies a local change after this reader creates or deletes a comment. */
  adjust: (delta: number) => void;
};

const CountContext = createContext<CountState>({
  count: null,
  setCount: () => {},
  adjust: () => {},
});

/** Shares the comment count between the engagement bar and the comment section. */
export function CommentCountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ base: number | null; delta: number }>({
    base: null,
    delta: 0,
  });
  const setCount = useCallback(
    (count: number) => setState({ base: count, delta: 0 }),
    [],
  );
  const adjust = useCallback(
    (delta: number) =>
      setState((current) => ({ ...current, delta: current.delta + delta })),
    [],
  );
  const value = useMemo<CountState>(() => {
    const count =
      state.base === null
        ? state.delta === 0
          ? null
          : Math.max(0, state.delta)
        : Math.max(0, state.base + state.delta);
    return { count, setCount, adjust };
  }, [state, setCount, adjust]);
  return (
    <CountContext.Provider value={value}>{children}</CountContext.Provider>
  );
}

export function useCommentCount(): CountState {
  return useContext(CountContext);
}
