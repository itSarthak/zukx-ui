// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import type { PostSummary } from "@/features/posts/posts";
import { postFixture } from "../fixtures/author-publishing";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const samplePosts: PostSummary[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "First featured",
    status: "published",
    updatedAt: "2026-11-30T10:00:00Z",
    featuredPosition: 1,
    revision: 3,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Second featured",
    status: "published",
    updatedAt: "2026-11-30T09:00:00Z",
    featuredPosition: 2,
    revision: 3,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    title: "Third featured",
    status: "published",
    updatedAt: "2026-11-30T08:00:00Z",
    featuredPosition: 3,
    revision: 3,
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    title: "Fourth candidate",
    status: "published",
    updatedAt: "2026-11-30T07:00:00Z",
    featuredPosition: null,
    revision: 2,
  },
  {
    id: "55555555-5555-4555-8555-555555555555",
    title: "",
    status: "draft",
    updatedAt: "2026-11-30T06:00:00Z",
    featuredPosition: null,
    revision: 1,
  },
  {
    id: "66666666-6666-4666-8666-666666666666",
    title: "Archived essay",
    status: "archived",
    updatedAt: "2026-11-30T05:00:00Z",
    featuredPosition: null,
    revision: 4,
  },
];

beforeEach(() => {
  push.mockReset();
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("displays statuses, untitled fallback, hover timestamps, featured stars only, and row menus", () => {
  render(<PostsDashboard posts={samplePosts} handle="fixture" />);

  expect(screen.getByText("6 posts")).toBeInTheDocument();
  const rows = within(
    screen.getByRole("list", { name: "Your posts" }),
  ).getAllByRole("listitem");
  expect(rows).toHaveLength(6);

  expect(
    within(rows[4]).getByRole("link", { name: "Untitled post" }),
  ).toHaveAttribute("href", "/posts/55555555-5555-4555-8555-555555555555");
  expect(rows[0].getAttribute("title")).toBeTruthy();

  // Stars appear exclusively on featured rows (first three)
  expect(screen.getAllByLabelText(/^Featured at position/i)).toHaveLength(3);
  expect(within(rows[3]).queryByLabelText(/^Featured at position/i)).toBeNull();

  // Three-dot menu shows role-appropriate actions beside the button
  fireEvent.click(
    within(rows[3]).getByRole("button", {
      name: /Actions for Fourth candidate/i,
    }),
  );
  expect(
    screen.getByRole("menuitem", { name: /Feature on wall/i }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("menuitem", { name: /Unpublish/i }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("menuitem", { name: /Archive/i }),
  ).toBeInTheDocument();

  fireEvent.click(
    within(rows[4]).getByRole("button", { name: /Actions for Untitled post/i }),
  );
  expect(
    screen.getByRole("menuitem", { name: /Open in Canvas/i }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("menuitem", { name: /Archive/i }),
  ).toBeInTheDocument();

  fireEvent.click(
    within(rows[5]).getByRole("button", {
      name: /Actions for Archived essay/i,
    }),
  );
  expect(
    screen.getByRole("menuitem", { name: /Restore to draft/i }),
  ).toBeInTheDocument();
});

it("copies the author wall link and falls back to a selectable URL when clipboard fails", async () => {
  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("denied"));
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });

  render(<PostsDashboard posts={samplePosts} handle="fixture" />);

  expect(
    within(
      screen.getByRole("navigation", { name: "Workspace actions" }),
    ).queryByRole("button", { name: "Copy wall link" }),
  ).toBeNull();
  const handleBtn = screen.getByRole("button", { name: /@fixture/i });
  fireEvent.click(handleBtn);
  await waitFor(() =>
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("/@fixture"),
    ),
  );
  expect(await screen.findByText(/Wall link copied/i)).toBeInTheDocument();

  fireEvent.click(handleBtn);
  const manual = await screen.findByDisplayValue(/@fixture/);
  expect(manual).toHaveAttribute("readonly");

  // Split button secondary trigger opens dropdown menu with Preview wall, Copy link & Open public wall
  const workspaceActions = screen.getByRole("navigation", {
    name: "Workspace actions",
  });
  const settingsBtn = within(workspaceActions).getByRole("button", {
    name: "Settings",
  });
  expect(settingsBtn.textContent?.trim()).toBe("");
  expect(
    within(workspaceActions).queryByRole("button", { name: "Preview wall" }),
  ).toBeNull();
  const splitTrigger = screen.getByRole("button", {
    name: "More create actions",
  });
  expect(splitTrigger).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(splitTrigger);
  expect(splitTrigger).toHaveAttribute("aria-expanded", "true");
  expect(
    screen.getByRole("menuitem", { name: "Preview wall" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("menuitem", { name: "Open public wall" }),
  ).toHaveAttribute("href", "/@fixture");
  fireEvent.click(screen.getByRole("menuitem", { name: "Copy link" }));
  await waitFor(() =>
    expect(writeText).toHaveBeenLastCalledWith(
      expect.stringContaining("/@fixture"),
    ),
  );
  expect(splitTrigger).toHaveAttribute("aria-expanded", "false");
});

it("shows a delayed hover popup with featured card details, stays open when crossing into it, and opens full preview on click", async () => {
  vi.useFakeTimers();
  const coverId = "11111111-1111-4111-8111-111111111111";
  const fetchMock = vi.fn().mockImplementation(() =>
    Promise.resolve(
      Response.json({
        profile: { name: "Alex", handle: "fixture" },
        total: 1,
        featured: [
          {
            title: "Featured essay",
            slug: "featured-essay",
            firstPublishedAt: "2026-11-20T00:00:00Z",
            description: "A concise deck about systems.",
            summary: "",
            coverAssetId: coverId,
            position: 1,
            firstTag: "Systems",
            ownerPostId: samplePosts[0].id,
          },
        ],
        posts: [],
        tags: [],
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);

  render(<PostsDashboard posts={samplePosts} handle="fixture" />);
  fireEvent.click(screen.getByRole("button", { name: "More create actions" }));
  const previewItem = screen.getByRole("menuitem", { name: "Preview wall" });

  fireEvent(
    previewItem,
    Object.assign(new MouseEvent("pointerover", { bubbles: true }), {
      pointerType: "mouse",
    }),
  );
  act(() => {
    vi.advanceTimersByTime(280);
  });

  const hoverRegion = screen.getByRole("region", { name: "Wall preview" });
  expect(hoverRegion).toBeInTheDocument();
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/me/wall-preview",
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(hoverRegion).toHaveTextContent("Featured essay");
  expect(hoverRegion).toHaveTextContent("A concise deck about systems.");
  expect(hoverRegion).toHaveTextContent("Systems");
  expect(hoverRegion).toHaveTextContent("Nov 20, 2026");
  expect(hoverRegion.querySelector("img")).toHaveAttribute(
    "src",
    `/api/me/assets/${coverId}/content`,
  );

  // Moving pointer away briefly while crossing to the preview card keeps it open
  fireEvent(
    previewItem,
    Object.assign(new MouseEvent("pointerout", { bubbles: true }), {
      pointerType: "mouse",
    }),
  );
  act(() => {
    vi.advanceTimersByTime(220);
  });
  fireEvent(
    hoverRegion,
    Object.assign(new MouseEvent("pointerover", { bubbles: true }), {
      pointerType: "mouse",
    }),
  );
  act(() => {
    vi.advanceTimersByTime(200);
  });
  expect(screen.getByRole("region", { name: "Wall preview" })).toHaveAttribute(
    "data-open",
    "true",
  );

  fireEvent.click(previewItem);
  const dialog = screen.getByRole("dialog");
  expect(dialog).toBeInTheDocument();
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(dialog).toHaveTextContent("Featured essay");
  expect(dialog).toHaveTextContent("A concise deck about systems.");
  expect(dialog).toHaveTextContent("Systems");
  expect(dialog).toHaveTextContent("Nov 20, 2026");
  expect(dialog.querySelector("img")).toHaveAttribute(
    "src",
    `/api/me/assets/${coverId}/content`,
  );
});

it("confirms featured slot replacement when all three slots are full and updates the winning position", async () => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    if (String(input).includes("/api/me/notifications")) {
      return Promise.resolve(Response.json({ unread: 0 }));
    }
    return Promise.resolve(
      Response.json({
        id: samplePosts[3].id,
        featuredPosition: 2,
        revision: 3,
        affected: [
          { id: samplePosts[1].id, featuredPosition: null, revision: 4 },
          { id: samplePosts[3].id, featuredPosition: 2, revision: 3 },
        ],
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<PostsDashboard posts={samplePosts} handle="fixture" />);

  const rows = within(
    screen.getByRole("list", { name: "Your posts" }),
  ).getAllByRole("listitem");
  fireEvent.click(
    within(rows[3]).getByRole("button", {
      name: /Actions for Fourth candidate/i,
    }),
  );
  fireEvent.click(screen.getByRole("menuitem", { name: /Feature on wall/i }));

  const dialog = screen.getByRole("dialog");
  expect(
    within(dialog).getByText(/All three featured positions are occupied/i),
  ).toBeInTheDocument();
  fireEvent.click(
    within(dialog).getByRole("radio", { name: /Position 2.*Second featured/i }),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: /Replace position 2/i }),
  );

  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/me/posts/${samplePosts[3].id}/featured-position`,
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({ "If-Match": '"revision-2"' }),
        body: JSON.stringify({
          position: 2,
          expectedOccupantId: samplePosts[1].id,
        }),
      }),
    ),
  );

  await waitFor(() => {
    const updatedRows = within(
      screen.getByRole("list", { name: "Your posts" }),
    ).getAllByRole("listitem");
    expect(
      within(updatedRows[1]).queryByLabelText(/^Featured at position/i),
    ).toBeNull();
    expect(
      within(updatedRows[3]).getByLabelText("Featured at position 2"),
    ).toBeInTheDocument();
  });
});

it("handles delete cancellation, failure, focus restoration, slide animation, and reduced motion", async () => {
  vi.useFakeTimers();
  const deleteMock = vi
    .fn()
    .mockResolvedValueOnce(new Response("err", { status: 500 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    if (String(input).includes("/api/me/notifications")) {
      return Promise.resolve(Response.json({ unread: 0 }));
    }
    return deleteMock();
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );

  const { rerender } = render(
    <PostsDashboard posts={samplePosts.slice(0, 2)} handle="fixture" />,
  );

  const list = screen.getByRole("list", { name: "Your posts" });
  const firstDelete = within(list).getByRole("button", {
    name: "Delete First featured",
  });
  firstDelete.focus();
  fireEvent.click(firstDelete);

  const cancelDialog = screen.getByRole("dialog");
  expect(cancelDialog).toHaveTextContent("First featured");
  fireEvent.click(within(cancelDialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(firstDelete);

  // Failed deletion preserves row and shows feedback
  fireEvent.click(firstDelete);
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirm",
    }),
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(screen.getByRole("alert")).toHaveTextContent(/couldn’t be deleted/i);
  expect(within(list).getAllByRole("listitem")).toHaveLength(2);

  // Successful deletion animates row out and restores focus to remaining row
  fireEvent.click(
    within(list).getByRole("button", { name: "Delete First featured" }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirm",
    }),
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  const rowsDuringSlide = within(list).getAllByRole("listitem");
  expect(rowsDuringSlide[0]).toHaveAttribute("data-deleting", "true");

  act(() => {
    vi.advanceTimersByTime(320);
  });

  expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  expect(document.activeElement).toBe(
    within(list).getByRole("link", { name: "Second featured" }),
  );

  // Reduced motion removes row immediately without waiting for slide timer
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  deleteMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  rerender(
    <PostsDashboard
      key="reduced"
      posts={samplePosts.slice(0, 2)}
      handle="fixture"
    />,
  );
  const reducedList = screen.getByRole("list", { name: "Your posts" });
  fireEvent.click(
    within(reducedList).getByRole("button", { name: "Delete First featured" }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirm",
    }),
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(within(reducedList).getAllByRole("listitem")).toHaveLength(1);
});

it("opens archived posts in read-only Canvas and allows restoring to draft", async () => {
  const restored = { ...postFixture, status: "draft" as const, revision: 5 };
  const fetchMock = vi.fn().mockResolvedValue(Response.json(restored));
  vi.stubGlobal("fetch", fetchMock);

  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: postFixture.blocks.map((block) => ({ ...block })),
        status: "archived",
        revision: 4,
      }}
      authorHandle="fixture"
    />,
  );

  expect(screen.getByText("Read-only")).toBeInTheDocument();
  expect(screen.getByLabelText("Post title")).toHaveAttribute("readonly");
  expect(screen.getByRole("button", { name: "+ Add block" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();

  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  const modal = screen.getByRole("dialog");
  fireEvent.click(within(modal).getByRole("button", { name: "Restore" }));

  await waitFor(() =>
    expect(screen.queryByText("Read-only")).not.toBeInTheDocument(),
  );
  expect(screen.getByLabelText("Post title")).not.toHaveAttribute("readonly");
});

it("opens the floating + speed-dial menu with all 4 actions and creates a blog", async () => {
  const send = vi.fn((input: RequestInfo | URL) => {
    if (String(input).includes("/api/me/notifications")) {
      return Promise.resolve(Response.json({ unread: 0 }));
    }
    return Promise.resolve(Response.json(postFixture));
  });
  vi.stubGlobal("fetch", send);
  const open = vi.fn();
  render(<PostsDashboard posts={samplePosts} handle="fixture" onOpen={open} />);

  const fab = screen.getByRole("button", { name: "Open quick actions" });
  expect(fab).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(fab);
  expect(fab).toHaveAttribute("aria-expanded", "true");

  const menu = screen.getByRole("menu", { name: "Blog and wall actions" });
  expect(
    within(menu).getByRole("menuitem", { name: "Create blog" }),
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole("menuitem", { name: "Preview wall" }),
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole("menuitem", { name: "Copy link" }),
  ).toBeInTheDocument();
  expect(
    within(menu).getByRole("menuitem", { name: "Open public wall" }),
  ).toBeInTheDocument();

  fireEvent.click(within(menu).getByRole("menuitem", { name: "Create blog" }));
  await waitFor(() =>
    expect(open).toHaveBeenCalledWith("/posts/" + postFixture.id),
  );
});

function stubInbox(phone: boolean) {
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("max-width")
        ? phone
        : query.includes("hover: hover")
          ? !phone
          : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/me/notifications/unread-count")
        return Promise.resolve(Response.json({ unread: 1 }));
      if (url.pathname === "/api/me/notifications")
        return Promise.resolve(
          Response.json({
            items: [],
            nextCursor: null,
            counts: { unread: 0, all: 0 },
            markAllThrough: "b.s",
          }),
        );
      return Promise.resolve(Response.json({}));
    }),
  );
}

it("opens the inbox in place of the posts when a phone taps the bell", async () => {
  stubInbox(true);
  render(<PostsDashboard posts={samplePosts} handle="fixture" />);
  const posts = screen.getByRole("list", { name: "Your posts" });
  expect(posts).toBeVisible();

  fireEvent.click(await screen.findByRole("button", { name: /Notifications/ }));

  const inbox = await screen.findByRole("region", { name: "Inbox" });
  expect(inbox).toBeInTheDocument();
  expect(posts.closest("[data-reader-article]")).toHaveAttribute("hidden");

  fireEvent.click(screen.getByRole("button", { name: "Back to article" }));
  await waitFor(() =>
    expect(posts.closest("[data-reader-article]")).not.toHaveAttribute(
      "hidden",
    ),
  );
});

it("opens the full inbox from the bell popover on a laptop", async () => {
  stubInbox(false);
  render(<PostsDashboard posts={samplePosts} handle="fixture" />);

  fireEvent.click(await screen.findByRole("button", { name: /Notifications/ }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Open full inbox" }),
  );

  expect(await screen.findByRole("dialog", { name: "Inbox" })).toBeVisible();
});

it("has no theme toggle: notifications come before settings", async () => {
  stubInbox(false);
  render(<PostsDashboard posts={samplePosts} handle="fixture" />);
  const actions = within(
    screen.getByRole("navigation", { name: "Workspace actions" }),
  );
  expect(actions.queryByRole("button", { name: /theme/i })).toBeNull();
  const names = actions
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);
  const bell = names.findIndex((name) => /^Notifications/.test(name ?? ""));
  expect(bell).toBeGreaterThanOrEqual(0);
  expect(bell).toBeLessThan(names.indexOf("Settings"));
});
