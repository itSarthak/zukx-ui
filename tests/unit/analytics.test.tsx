// @vitest-environment jsdom

import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleAnalytics } from "@/shared/analytics/GoogleAnalytics";
import { trackEvent } from "@/shared/analytics/ga";

vi.mock("next/script", () => ({
  default: ({
    id,
    src,
    children,
  }: {
    id?: string;
    src?: string;
    children?: string;
  }) => (
    <script data-testid={id ?? src} data-src={src}>
      {children}
    </script>
  ),
}));

describe("analytics helper", () => {
  afterEach(() => {
    delete window.gtag;
    delete window.dataLayer;
    vi.unstubAllEnvs();
  });

  it("calls window.gtag with filtered parameters", () => {
    const gtag = vi.fn();
    window.gtag = gtag;

    trackEvent("post_published", {
      is_update: false,
      tag_count: 3,
      empty: undefined,
    });

    expect(gtag).toHaveBeenCalledWith("event", "post_published", {
      is_update: false,
      tag_count: 3,
    });
  });

  it("falls back to window.dataLayer when gtag is not yet defined", () => {
    window.dataLayer = [];

    trackEvent("sign_in_started", { provider: "google" });

    expect(window.dataLayer).toEqual([
      { event: "sign_in_started", provider: "google" },
    ]);
  });

  it("renders nothing in non-production when env vars are unset", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("NEXT_PUBLIC_GTM_ID", "");
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "");

    const { container } = render(<GoogleAnalytics />);
    expect(container.innerHTML).toBe("");
  });

  it("renders GTM script and gtag config in production", () => {
    vi.stubEnv("NODE_ENV", "production");

    const { container } = render(<GoogleAnalytics />);
    const scripts = container.querySelectorAll("script");
    expect(scripts).toHaveLength(2);
    expect(scripts[0]?.getAttribute("data-src")).toBe(
      "https://www.googletagmanager.com/gtm.js?id=GTM-WN4R2M57",
    );
    expect(scripts[1]?.textContent).toContain(
      "gtag('config', \"G-0DBJQKKHL5\")",
    );
  });
});
