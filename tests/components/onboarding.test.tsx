// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthorSetup } from "@/features/onboarding/AuthorSetup";
import { isProductTourPending } from "@/shared/ui/product-tour";
import { authorFixture } from "../fixtures/author-publishing";

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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

it("claims handle, completes onboarding without the sample blog, and sends first-time users to the dashboard tour", async () => {
  const profile = {
    ...authorFixture,
    setupStep: 3,
    referralSource: "Friend",
    sampleCompleted: false,
    handle: null,
  };
  const complete = vi.fn();
  const send = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ...profile, handle: "mira-writes", setupStep: 4 }),
    )
    .mockResolvedValueOnce(
      Response.json({
        ...profile,
        handle: "mira-writes",
        setupStep: 5,
        sampleCompleted: true,
      }),
    );
  vi.stubGlobal("fetch", send);

  render(
    <AuthorSetup
      profile={profile}
      wallOrigin="http://localhost:3000"
      onComplete={complete}
    />,
  );

  fireEvent.change(screen.getByLabelText("Handle"), {
    target: { value: "mira-writes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Claim handle" }));

  await waitFor(() => expect(complete).toHaveBeenCalledWith("/posts?tour=1"));
  expect(send).toHaveBeenNthCalledWith(
    1,
    "/api/me/handle",
    expect.objectContaining({ method: "POST" }),
  );
  expect(send).toHaveBeenNthCalledWith(
    2,
    "/api/me/onboarding/sample-complete",
    expect.objectContaining({ method: "POST" }),
  );
  expect(isProductTourPending("mira-writes", "dashboard")).toBe(true);
  expect(isProductTourPending("mira-writes", "canvas")).toBe(true);
});

it("offers retry recovery when finishing setup at step 4 fails transiently", async () => {
  const profile = {
    ...authorFixture,
    setupStep: 4,
    sampleCompleted: false,
    handle: "mira-writes",
  };
  const complete = vi.fn();
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(
      Response.json({ ...profile, setupStep: 5, sampleCompleted: true }),
    );
  vi.stubGlobal("fetch", send);

  render(
    <AuthorSetup
      profile={profile}
      wallOrigin="http://localhost:3000"
      onComplete={complete}
    />,
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /couldn’t finish workspace setup/i,
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(complete).toHaveBeenCalledWith("/posts?tour=1"));
});

it("shows permanent handle notice box and right-side debounced availability indicator icon with hover text", async () => {
  vi.useFakeTimers();
  const profile = {
    ...authorFixture,
    setupStep: 3,
    referralSource: "Friend",
    sampleCompleted: false,
    handle: null,
  };
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ available: false }))
    .mockResolvedValueOnce(Response.json({ available: true }));
  vi.stubGlobal("fetch", send);

  render(<AuthorSetup profile={profile} wallOrigin="http://localhost:3000" />);

  expect(
    screen.getByText("Your handle is permanent once you claim it."),
  ).toBeInTheDocument();
  expect(
    screen.queryByText(/You won’t be able to change it later/i),
  ).toBeNull();

  const input = screen.getByLabelText("Handle");
  fireEvent.change(input, { target: { value: "alex" } });
  expect(
    screen.getByRole("button", { name: "Checking availability…" }),
  ).toBeInTheDocument();
  act(() => {
    vi.advanceTimersByTime(150);
  });
  fireEvent.change(input, {
    target: { value: "Taken-Name", selectionStart: 3, selectionEnd: 3 },
  });
  expect(input).toHaveValue("taken-name");
  expect((input as HTMLInputElement).selectionStart).toBe(3);
  expect(send).not.toHaveBeenCalled();

  act(() => {
    vi.advanceTimersByTime(350);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(
    "/api/me/handle?handle=taken-name",
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(
    screen.getByRole("button", { name: "@taken-name is unavailable." }),
  ).toHaveAttribute("title", "@taken-name is unavailable.");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "@taken-name is unavailable.",
  );
  expect(input).toHaveAttribute("aria-invalid", "true");
  expect(screen.getByRole("button", { name: "Claim handle" })).toBeDisabled();

  fireEvent.change(input, { target: { value: "free-handle" } });
  act(() => {
    vi.advanceTimersByTime(350);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(send).toHaveBeenCalledTimes(2);
  expect(
    screen.getByRole("button", { name: "@free-handle is available." }),
  ).toHaveAttribute("title", "@free-handle is available.");
  expect(screen.getByRole("status")).toHaveTextContent(
    "@free-handle is available.",
  );
  expect(screen.getByRole("button", { name: "Claim handle" })).toBeEnabled();
});
