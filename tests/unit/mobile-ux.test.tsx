// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { viewport } from "@/app/layout";
import { Canvas } from "@/features/canvas/Canvas";
import { postFixture } from "../fixtures/author-publishing";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("exports mobile viewport configuration for safe-area and keyboard resizing", () => {
  expect(viewport).toMatchObject({
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    interactiveWidget: "resizes-content",
  });
});

it("focuses the block textarea synchronously on first tap of rich preview", () => {
  const post = {
    ...postFixture,
    blocks: [
      {
        id: "b1",
        type: "text" as const,
        text: "Bold words",
        richText: "<strong>Bold</strong> words",
      },
    ],
  };
  const { container } = render(<Canvas post={post} />);
  const preview = container.querySelector("[data-block-field]") as HTMLElement;
  expect(preview.tagName).toBe("DIV");

  fireEvent.focus(preview);
  const textarea = screen.getByLabelText("Text");
  expect(document.activeElement).toBe(textarea);
});

it("does not intercept contextmenu on coarse-pointer mobile devices", () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query === "(pointer: coarse)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );

  const post = {
    ...postFixture,
    blocks: [{ id: "b1", type: "text" as const, text: "Selectable text" }],
  };
  render(<Canvas post={post} />);
  const textarea = screen.getByLabelText("Text") as HTMLTextAreaElement;
  textarea.focus();
  textarea.setSelectionRange(0, 10);

  const event = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    clientX: 40,
    clientY: 40,
  });
  textarea.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);
});
