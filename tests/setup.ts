import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach } from "vitest";

if (typeof document !== "undefined") {
  const { createElement } = await import("react");
  const { cleanup, render } = await import("@testing-library/react");
  const { toast } = await import("sonner");
  const { AppToaster } = await import("@/shared/ui/AppToaster");

  beforeEach(() => {
    render(createElement(AppToaster));
  });

  afterEach(() => {
    toast.dismiss();
    cleanup();
  });
}
