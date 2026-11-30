// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { SafeEmbed, safeHttpUrl } from "@/shared/ui/SafeEmbed";

it("rejects credential-bearing links and isolates script-enabled HTML", () => {
  expect(safeHttpUrl("https://name:secret@example.test")).toBeNull();
  expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
  const { rerender } = render(<SafeEmbed html="<p>Sample</p>" />);
  const frame = screen.getByTitle("Embedded content");
  expect(frame).toHaveAttribute("sandbox", "");
  expect(frame.getAttribute("srcdoc")).toContain("script-src 'none'");
  rerender(<SafeEmbed html="<p>Sample</p>" scripts />);
  expect(frame).toHaveAttribute("sandbox", "allow-scripts");
  expect(frame.getAttribute("srcdoc")).toContain("script-src 'unsafe-inline'");
});
