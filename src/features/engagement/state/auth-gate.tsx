"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthGateDialog, type AuthIntent } from "../components/AuthGateDialog";

type AuthGate = {
  /** Open the Google-only sign-in prompt for the action the guest attempted. */
  openGate: (intent: AuthIntent) => void;
};

const AuthGateContext = createContext<AuthGate>({ openGate: () => {} });

/**
 * Owns the single auth dialog for a reader page. The attempted action is never replayed after
 * sign-in; the reader simply returns to the same article.
 */
export function AuthGateProvider({ children }: { children: ReactNode }) {
  const [intent, setIntent] = useState<AuthIntent | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const restoring = useRef(false);

  const openGate = useCallback((next: AuthIntent) => {
    // Returning focus to a guest composer must not reopen the dialog it just closed.
    if (restoring.current) return;
    opener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setIntent(next);
  }, []);

  const close = useCallback(() => {
    setIntent(null);
    const target = opener.current;
    opener.current = null;
    if (target?.isConnected) {
      restoring.current = true;
      try {
        target.focus();
      } finally {
        restoring.current = false;
      }
    }
  }, []);

  const value = useMemo(() => ({ openGate }), [openGate]);
  return (
    <AuthGateContext value={value}>
      {children}
      {intent && <AuthGateDialog intent={intent} onClose={close} />}
    </AuthGateContext>
  );
}

export function useAuthGate(): AuthGate {
  return useContext(AuthGateContext);
}
