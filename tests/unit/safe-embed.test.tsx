// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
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

it("renders direct video links natively and normalizes YouTube/Vimeo URLs for mobile playback", () => {
  const { container, rerender } = render(
    <SafeEmbed url="https://cdn.example.test/clip.mp4" />,
  );
  const video = container.querySelector("video");
  expect(video).not.toBeNull();
  expect(video).toHaveAttribute("src", "https://cdn.example.test/clip.mp4");
  expect(video).toHaveAttribute("controls");
  expect(video).toHaveAttribute("playsinline");

  rerender(<SafeEmbed url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />);
  const ytFrame = screen.getByTitle("Embedded website");
  expect(ytFrame).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  );
  expect(ytFrame).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-presentation allow-popups",
  );
  expect(ytFrame).toHaveAttribute(
    "referrerpolicy",
    "strict-origin-when-cross-origin",
  );

  rerender(<SafeEmbed url="https://vimeo.com/123456789" />);
  expect(ytFrame).toHaveAttribute(
    "src",
    "https://player.vimeo.com/video/123456789",
  );
});

it("adapts HTML embed srcDoc theme to the enclosing surface data-theme", async () => {
  const { rerender } = render(
    <div data-theme="dark">
      <SafeEmbed html="<p>Themed</p>" />
    </div>,
  );
  const frame = screen.getByTitle("Embedded content");
  await waitFor(() => {
    expect(frame.getAttribute("srcdoc")).toContain("color-scheme:dark");
    expect(frame.getAttribute("srcdoc")).toContain("background:#18221e");
  });

  rerender(
    <div data-theme="light">
      <SafeEmbed html="<p>Themed</p>" />
    </div>,
  );
  await waitFor(() => {
    expect(frame.getAttribute("srcdoc")).toContain("color-scheme:light");
    expect(frame.getAttribute("srcdoc")).toContain("background:#ffffff");
  });
});
