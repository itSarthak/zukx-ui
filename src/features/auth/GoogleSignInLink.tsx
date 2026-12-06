"use client";

import { useState } from "react";
import { trackEvent } from "@/shared/analytics/ga";
import { ColdStartHint, Spinner } from "@/shared/ui/loading/LoadingPrimitives";

export function GoogleSignInLink({ className }: { className?: string }) {
  const [connecting, setConnecting] = useState(false);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth requires a document navigation to the route handler. */}
      <a
        className={className}
        href="/auth/google/start"
        aria-busy={connecting || undefined}
        style={
          connecting ? { pointerEvents: "none", opacity: 0.85 } : undefined
        }
        onClick={() => {
          trackEvent("sign_in_started", { provider: "google" });
          setConnecting(true);
        }}
      >
        {connecting ? (
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <Spinner size={15} />
            Connecting…
          </span>
        ) : (
          "Continue with Google"
        )}
      </a>
      <ColdStartHint active={connecting} />
    </div>
  );
}
