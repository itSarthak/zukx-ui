// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthorSetup } from "@/features/onboarding/AuthorSetup";
import { FirstPostDemo } from "@/features/onboarding/FirstPostDemo";
import { authorFixture } from "../fixtures/author-publishing";

afterEach(() => vi.unstubAllGlobals());

it("renders verified email read-only and saves editable details before focusing the next step", async () => {
  const profile = {
    ...authorFixture,
    setupStep: 1,
    referralSource: "",
    sampleCompleted: false,
    handle: null,
  };
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ ...profile, firstName: "Mira", setupStep: 2 }),
    );
  vi.stubGlobal("fetch", send);
  render(<AuthorSetup profile={profile} wallOrigin="http://localhost:3000" />);

  expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
  fireEvent.change(screen.getByLabelText("First name"), {
    target: { value: "Mira" },
  });
  fireEvent.change(screen.getByLabelText("How did you hear about ZUKX?"), {
    target: { value: "Friend" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() => expect(screen.getByRole("heading")).toHaveFocus());
  expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
  expect(JSON.parse(send.mock.calls[0][1].body)).toEqual({
    step: 1,
    firstName: "Mira",
    lastName: "Author",
    referralSource: "Friend",
  });
});

it("keeps sample edits local and advances to the empty Posts page on Skip", async () => {
  const complete = vi.fn();
  const send = vi
    .fn()
    .mockResolvedValue(Response.json({ setupStep: 5, sampleCompleted: true }));
  vi.stubGlobal("fetch", send);
  render(<FirstPostDemo onComplete={complete} />);
  fireEvent.change(screen.getByLabelText("Sample post"), {
    target: { value: "A sample edit" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Skip" }));
  await waitFor(() => expect(complete).toHaveBeenCalledWith("/posts"));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toBe("/api/me/onboarding/sample-complete");
});
