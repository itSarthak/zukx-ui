// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  AuthGateProvider,
  useAuthGate,
} from "@/features/engagement/state/auth-gate";

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  window.history.replaceState({}, "", "/@mira/field-notes?ref=share");
  vi.stubGlobal("fetch", vi.fn());
});

function Openers() {
  const { openGate } = useAuthGate();
  return (
    <>
      <button onClick={() => openGate("like")}>Like</button>
      <button onClick={() => openGate("comment")}>Comment</button>
      <button onClick={() => openGate("bookmark")}>Save</button>
    </>
  );
}

function setup() {
  render(
    <AuthGateProvider>
      <Openers />
    </AuthGateProvider>,
  );
}

it.each([
  ["Like", "Like this article?", /show appreciation/i],
  ["Comment", "Join the conversation", /comment, reply/i],
  ["Save", "Save for later", /private reading list/i],
])("shows the %s intent copy", (opener, title, sub) => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: opener }));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveAccessibleName(title);
  expect(dialog).toHaveTextContent(sub);
  expect(dialog.getAttribute("data-intent") ?? "").toBe(
    opener === "Like" ? "like" : opener === "Comment" ? "comment" : "bookmark",
  );
});

it("offers only a Continue with Google link that returns to this article", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  const dialog = screen.getByRole("dialog");
  const link = screen.getByRole("link", { name: /continue with google/i });
  const url = new URL(link.getAttribute("href")!, "http://localhost");
  expect(url.pathname).toBe("/auth/google/start");
  expect(url.searchParams.get("intent")).toBe("reader");
  expect(url.searchParams.get("returnTo")).toBe("/@mira/field-notes?ref=share");
  expect(dialog.querySelectorAll("a")).toHaveLength(1);
  expect(dialog.querySelector("input, textarea, form")).toBeNull();
  const hero = dialog.querySelector("img")!;
  expect(hero.getAttribute("src")).toContain("auth-modal-hero.jpg");
  expect(hero).toHaveAttribute("alt", "");
});

it("closes on Escape and returns focus to the control that opened it", () => {
  setup();
  const opener = screen.getByRole("button", { name: "Like" });
  opener.focus();
  fireEvent.click(opener);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { bubbles: false, cancelable: true }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(opener).toHaveFocus();
});

it("closes from Continue reading as guest and the close button, restoring focus", () => {
  setup();
  const opener = screen.getByRole("button", { name: "Comment" });
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(
    screen.getByRole("button", { name: /continue reading as guest/i }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(opener).toHaveFocus();

  const save = screen.getByRole("button", { name: "Save" });
  save.focus();
  fireEvent.click(save);
  fireEvent.click(
    screen.getByRole("button", { name: /close sign in dialog/i }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(save).toHaveFocus();
});

it("closes when the backdrop is clicked but not when the card is", () => {
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Like" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(screen.getByRole("heading", { name: "Like this article?" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(dialog);
  expect(screen.queryByRole("dialog")).toBeNull();
});
