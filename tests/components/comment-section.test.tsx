// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CommentItem } from "@/features/engagement/api/client";
import { CommentSection } from "@/features/engagement/components/CommentSection";
import { CommentCountProvider } from "@/features/engagement/state/comment-count";
import { ViewerProvider } from "@/features/engagement/state/ViewerProvider";
import { AuthGateProvider } from "@/features/engagement/state/auth-gate";

vi.mock("emoji-picker-element", () => ({}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const viewer = { displayName: "Ada", avatarTone: 1 } as const;

function comment(
  id: string,
  overrides: Partial<CommentItem> = {},
): CommentItem {
  return {
    id,
    parentId: null,
    createdAt: "2026-12-01T10:00:00Z",
    author: {
      displayName: "Reader " + id,
      avatarTone: 2,
      isArticleAuthor: false,
    },
    body: "Body of " + id,
    removed: false,
    likeCount: 0,
    replyCount: 0,
    viewer: { liked: false, isOwner: false },
    ...overrides,
  };
}

type Handler = (url: URL, init: RequestInit) => unknown;
let handler: Handler;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
      const result = handler(new URL(String(input), "http://localhost"), init);
      return Promise.resolve(
        result instanceof Response ? result : Response.json(result ?? {}),
      );
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = "";
});

function mount(signedIn = true) {
  return render(
    <ViewerProvider initialViewer={signedIn ? viewer : null}>
      <AuthGateProvider>
        <CommentCountProvider>
          <CommentSection postId={postId} />
        </CommentCountProvider>
      </AuthGateProvider>
    </ViewerProvider>,
  );
}

const listing = (items: CommentItem[], nextCursor: string | null = null) => ({
  items,
  nextCursor,
});

it("shows only root comments by default and fetches no replies", async () => {
  handler = (url) =>
    url.searchParams.has("parentId")
      ? listing([comment("child")])
      : listing([comment("root-1", { replyCount: 2 }), comment("root-2")]);
  mount();
  expect(await screen.findByText("Body of root-1")).toBeInTheDocument();
  expect(screen.getByText("Body of root-2")).toBeInTheDocument();
  expect(
    vi
      .mocked(fetch)
      .mock.calls.some(([url]) => String(url).includes("parentId")),
  ).toBe(false);
  expect(
    screen.getByRole("button", { name: /show 2 replies/i }),
  ).toBeInTheDocument();
});

it("opens exactly one level of replies and leaves deeper levels collapsed", async () => {
  handler = (url) => {
    const parent = url.searchParams.get("parentId");
    if (parent === "root")
      return listing([comment("child", { parentId: "root", replyCount: 1 })]);
    if (parent === "child")
      return listing([comment("grandchild", { parentId: "child" })]);
    return listing([comment("root", { replyCount: 1 })]);
  };
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /show 1 reply/i }));
  expect(await screen.findByText("Body of child")).toBeInTheDocument();
  expect(screen.queryByText("Body of grandchild")).toBeNull();
  expect(
    screen.getByRole("button", { name: /show 1 reply/i }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /show 1 reply/i }));
  expect(await screen.findByText("Body of grandchild")).toBeInTheDocument();
});

it("collapses a branch and its descendants with Hide or the thread line, and reopens without refetching", async () => {
  handler = (url) => {
    const parent = url.searchParams.get("parentId");
    if (parent === "root")
      return listing([comment("child", { parentId: "root", replyCount: 1 })]);
    if (parent === "child")
      return listing([comment("grandchild", { parentId: "child" })]);
    return listing([comment("root", { replyCount: 1 })]);
  };
  mount();
  fireEvent.click(await screen.findByRole("button", { name: /show 1 reply/i }));
  await screen.findByText("Body of child");
  fireEvent.click(screen.getByRole("button", { name: /show 1 reply/i }));
  await screen.findByText("Body of grandchild");
  const calls = vi.mocked(fetch).mock.calls.length;

  fireEvent.click(screen.getAllByRole("button", { name: /hide 1 repl/i })[0]);
  expect(screen.queryByText("Body of child")).toBeNull();
  expect(screen.queryByText("Body of grandchild")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /show 1 reply/i }));
  expect(await screen.findByText("Body of child")).toBeInTheDocument();
  expect(vi.mocked(fetch).mock.calls.length).toBe(calls);

  fireEvent.click(screen.getByRole("button", { name: /collapse thread/i }));
  expect(screen.queryByText("Body of child")).toBeNull();
});

it("labels the article author, tones the avatar, and shows initials", async () => {
  handler = () =>
    listing([
      comment("a", {
        author: {
          displayName: "Mira Writer",
          avatarTone: 4,
          isArticleAuthor: true,
        },
      }),
      comment("b", {
        author: { displayName: "Sam", avatarTone: 0, isArticleAuthor: false },
      }),
    ]);
  mount();
  const first = (await screen.findByText("Body of a")).closest("article")!;
  expect(within(first).getByText("Author")).toBeInTheDocument();
  expect(first.querySelector("[data-avatar-tone='4']")).not.toBeNull();
  expect(first.querySelector("[data-avatar-tone='4']")).toHaveTextContent("MW");
  const second = screen.getByText("Body of b").closest("article")!;
  expect(within(second).queryByText("Author")).toBeNull();
  expect(second.querySelector("[data-avatar-tone='0']")).not.toBeNull();
});

it("shows a commenter's profile image instead of initials when the API has one", async () => {
  const assetId = "0b1d7a52-2a4c-4f48-9a8d-6f6f6f6f6f6f";
  handler = () =>
    listing([
      comment("a", {
        author: {
          displayName: "Mira Writer",
          avatarTone: 4,
          isArticleAuthor: true,
          avatarAssetId: assetId,
        },
      }),
      comment("b"),
    ]);
  mount();
  const first = (await screen.findByText("Body of a")).closest("article")!;
  expect(first.querySelector("img")).toHaveAttribute(
    "src",
    expect.stringMatching(new RegExp(`/media/${assetId}$`)),
  );
  const second = screen.getByText("Body of b").closest("article")!;
  expect(second.querySelector("img")).toBeNull();
});

it("renders a removed comment as a placeholder that keeps its replies reachable", async () => {
  handler = () =>
    listing([
      {
        ...comment("gone", { replyCount: 3 }),
        removed: true,
        body: undefined,
        likeCount: undefined,
        author: {
          displayName: "[deleted]",
          avatarTone: 0,
          isArticleAuthor: false,
        },
        viewer: { liked: false, isOwner: true },
      } as CommentItem,
    ]);
  mount();
  expect(
    await screen.findByText(/comment deleted by author/i),
  ).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("button", { name: /^delete/i })).toBeNull();
  expect(
    screen.getByRole("button", { name: /show 3 replies/i }),
  ).toBeInTheDocument();
});

it("renders bodies as plain text: no markup, no links, line breaks kept", async () => {
  handler = () =>
    listing([
      comment("x", {
        body: "<b>bold</b> <script>1</script> https://example.com\nsecond line",
      }),
    ]);
  const { container } = mount();
  const text = await screen.findByText(/second line/);
  expect(text.textContent).toBe(
    "<b>bold</b> <script>1</script> https://example.com\nsecond line",
  );
  expect(
    container.querySelector("b, script, a[href='https://example.com']"),
  ).toBeNull();
  expect(getComputedStyle(text).whiteSpace).not.toBe("normal");
  expect(text.className).toMatch(/body/);
});

it("pages roots with a Load more button", async () => {
  handler = (url) =>
    url.searchParams.get("cursor") === "next"
      ? listing([comment("second-page")])
      : listing([comment("first-page")], "next");
  mount();
  await screen.findByText("Body of first-page");
  fireEvent.click(screen.getByRole("button", { name: /load more comments/i }));
  expect(await screen.findByText("Body of second-page")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /load more comments/i }),
  ).toBeNull();
});

it("shows an empty state and a retryable error", async () => {
  handler = () => listing([]);
  const { unmount } = mount();
  expect(await screen.findByText(/no comments yet/i)).toBeInTheDocument();
  unmount();
  handler = () => new Response("{}", { status: 502 });
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /couldn.t load comments/i,
  );
  expect(
    screen.getByRole("button", { name: /try again/i }),
  ).toBeInTheDocument();
});

it("adds a new comment and a reply, and bumps the visible count", async () => {
  handler = (url, init) => {
    if (init.method === "POST") {
      const sent = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify(
          comment(sent.id, {
            parentId: sent.parentId ?? null,
            body: sent.body,
            viewer: { liked: false, isOwner: true },
          }),
        ),
        { status: 201 },
      );
    }
    if (url.searchParams.has("parentId")) return listing([]);
    return listing([comment("root")]);
  };
  mount();
  await screen.findByText("Body of root");
  fireEvent.change(screen.getByRole("textbox", { name: "Write a comment" }), {
    target: { value: "Fresh root" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  expect(
    await screen.findByText("Fresh root", { selector: "p" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: /comments \(1\)/i }),
  ).toBeInTheDocument();

  const root = screen.getByText("Body of root").closest("article")!;
  fireEvent.click(within(root).getByRole("button", { name: /^reply$/i }));
  fireEvent.change(screen.getByRole("textbox", { name: "Write a reply" }), {
    target: { value: "A reply" },
  });
  fireEvent.click(
    within(
      screen.getByRole("textbox", { name: "Write a reply" }).closest("form")!,
    ).getByRole("button", { name: "Reply" }),
  );
  expect(
    await screen.findByText("A reply", { selector: "p" }),
  ).toBeInTheDocument();
});

function echoPosts(list: () => unknown) {
  return (url: URL, init: RequestInit) => {
    if (init.method === "POST") {
      const sent = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify(
          comment(sent.id, {
            body: sent.body,
            createdAt: "2026-12-09T10:00:00Z",
            viewer: { liked: false, isOwner: true },
          }),
        ),
        { status: 201 },
      );
    }
    return url.searchParams.has("parentId") ? listing([]) : list();
  };
}

const rootBodies = () =>
  screen
    .getAllByText(/^(Body of|Fresh)/, { selector: "p" })
    .map((node) => node.textContent);

it("puts a newly posted comment at the top of the list", async () => {
  handler = echoPosts(() =>
    listing([
      comment("old-1", { createdAt: "2026-12-01T10:00:00Z" }),
      comment("old-2", { createdAt: "2026-12-02T10:00:00Z" }),
    ]),
  );
  mount();
  await screen.findByText("Body of old-1");
  fireEvent.change(screen.getByRole("textbox", { name: "Write a comment" }), {
    target: { value: "Fresh one" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  await screen.findByText("Fresh one", { selector: "p" });
  expect(rootBodies()).toEqual(["Fresh one", "Body of old-1", "Body of old-2"]);
});

it("keeps a newly posted comment on top after loading more comments", async () => {
  handler = echoPosts(() => listing([comment("old-1")], "next"));
  const base = handler;
  handler = (url, init) =>
    url.searchParams.get("cursor") === "next"
      ? listing([comment("old-2", { createdAt: "2026-12-03T10:00:00Z" })])
      : base(url, init);
  mount();
  await screen.findByText("Body of old-1");
  fireEvent.change(screen.getByRole("textbox", { name: "Write a comment" }), {
    target: { value: "Fresh one" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
  await screen.findByText("Fresh one", { selector: "p" });
  fireEvent.click(screen.getByRole("button", { name: /load more comments/i }));
  await screen.findByText("Body of old-2");
  expect(rootBodies()).toEqual(["Fresh one", "Body of old-1", "Body of old-2"]);
});

it("asks for confirmation before deleting, then shows the placeholder", async () => {
  handler = (url, init) => {
    if (init.method === "DELETE")
      return {
        ...comment("mine"),
        removed: true,
        body: undefined,
        likeCount: undefined,
        author: {
          displayName: "[deleted]",
          avatarTone: 0,
          isArticleAuthor: false,
        },
      };
    return listing([
      comment("mine", { viewer: { liked: false, isOwner: true } }),
    ]);
  };
  mount();
  await screen.findByText("Body of mine");
  fireEvent.click(screen.getByRole("button", { name: /^delete/i }));
  expect(screen.getByText(/delete this comment\?/i)).toBeInTheDocument();
  expect(
    vi
      .mocked(fetch)
      .mock.calls.some(
        ([, init]) => (init as RequestInit)?.method === "DELETE",
      ),
  ).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: /^cancel/i }));
  expect(screen.queryByText(/delete this comment\?/i)).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /^delete/i }));
  fireEvent.click(screen.getByRole("button", { name: /yes, delete/i }));
  expect(
    await screen.findByText(/comment deleted by author/i),
  ).toBeInTheDocument();
});

it("shows Delete only on the viewer's own comments", async () => {
  handler = () => listing([comment("theirs")]);
  mount();
  await screen.findByText("Body of theirs");
  expect(screen.queryByRole("button", { name: /^delete/i })).toBeNull();
});

it("opens the sign-in gate when a guest replies or likes", async () => {
  handler = () => listing([comment("c")]);
  mount(false);
  await screen.findByText("Body of c");
  fireEvent.click(screen.getByRole("button", { name: /^reply$/i }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
});

it("likes a comment optimistically through the comment like endpoint", async () => {
  handler = (url, init) =>
    init.method === "PUT"
      ? { liked: true, likeCount: 1 }
      : listing([comment("c")]);
  mount();
  await screen.findByText("Body of c");
  fireEvent.click(screen.getByRole("checkbox", { name: /like this comment/i }));
  await waitFor(() =>
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(
          ([url, init]) =>
            String(url).endsWith("/comments/c/like") &&
            (init as RequestInit).method === "PUT",
        ),
    ).toBe(true),
  );
});

it("expands ancestors, scrolls to and highlights a deep-linked comment", async () => {
  window.location.hash = "#comment-grand";
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  handler = (url) => {
    if (
      url.pathname.endsWith("/comment-context") ||
      url.pathname.endsWith("/grand/context")
    )
      return {
        path: [
          { id: "root", siblingsCursor: null },
          { id: "child", siblingsCursor: null },
          { id: "grand", siblingsCursor: null },
        ],
        target: comment("grand", { parentId: "child" }),
      };
    const parent = url.searchParams.get("parentId");
    if (parent === "root")
      return listing([comment("child", { parentId: "root", replyCount: 1 })]);
    if (parent === "child")
      return listing([comment("grand", { parentId: "child" })]);
    return listing([comment("root", { replyCount: 1 })]);
  };
  mount();
  const target = await screen.findByText("Body of grand");
  const node = target.closest("article")!;
  await waitFor(() => expect(scroll).toHaveBeenCalled());
  expect(node.id).toBe("comment-grand");
  await waitFor(() =>
    expect(node.getAttribute("data-outline-arrived")).toBe("true"),
  );
  expect(screen.getByText("Body of child")).toBeInTheDocument();
});

it("explains when a deep-linked comment is gone", async () => {
  window.location.hash = "#comment-missing";
  handler = (url) =>
    url.pathname.endsWith("/context")
      ? new Response("{}", { status: 404 })
      : listing([comment("root")]);
  mount();
  expect(
    await screen.findByText(/this comment is no longer available/i),
  ).toBeInTheDocument();
  expect(await screen.findByText("Body of root")).toBeInTheDocument();
});
