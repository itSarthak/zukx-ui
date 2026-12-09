// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CommentComposer } from "@/features/engagement/components/CommentComposer";
import type { CommentItem } from "@/features/engagement/api/client";
import { ViewerProvider } from "@/features/engagement/state/ViewerProvider";
import { AuthGateProvider } from "@/features/engagement/state/auth-gate";

vi.mock("emoji-picker-element", () => ({}));

const postId = "4d7c386b-809c-440b-b3e4-b45b793d50ae";
const parentId = "7c9a0a2e-6f0a-4b9e-b8b7-8f0f5a4c8d11";
const viewer = { displayName: "Ada", avatarTone: 1 } as const;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => vi.unstubAllGlobals());

function created(id: string, body: string): CommentItem {
  return {
    id,
    parentId: null,
    createdAt: "2026-12-09T00:00:00Z",
    author: { displayName: "Ada", avatarTone: 1, isArticleAuthor: false },
    body,
    removed: false,
    likeCount: 0,
    replyCount: 0,
    viewer: { liked: false, isOwner: true },
  };
}

function mount(
  options: {
    signedIn?: boolean;
    parent?: string;
    onPosted?: (item: CommentItem) => void;
    comments?: (init: RequestInit) => Promise<Response>;
  } = {},
) {
  const { signedIn = true, parent, onPosted = vi.fn(), comments } = options;
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init: RequestInit = {}) => {
      if (String(input).endsWith("/comments") && init.method === "POST")
        return comments ? comments(init) : Promise.resolve(Response.json({}));
      return Promise.resolve(Response.json({}));
    }),
  );
  render(
    <ViewerProvider initialViewer={signedIn ? viewer : null}>
      <AuthGateProvider>
        <CommentComposer
          postId={postId}
          parentId={parent}
          onPosted={onPosted}
        />
      </AuthGateProvider>
    </ViewerProvider>,
  );
  return {
    box: screen.getByRole("textbox") as HTMLTextAreaElement,
    submit: () =>
      screen.getByRole("button", { name: /^(post|reply|sending|retry)/i }),
    onPosted,
  };
}

const post = (init: RequestInit) => JSON.parse(String(init.body));
const fetchPosts = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([, init]) => (init as RequestInit)?.method === "POST");

it("shows a live N / 5000 counter in code points", () => {
  const { box } = mount();
  expect(screen.getByText("0 / 5000")).toBeInTheDocument();
  fireEvent.change(box, { target: { value: "a😀" } });
  expect(screen.getByText("2 / 5000")).toBeInTheDocument();
});

it("stops input at the limit and truncates pasted text", () => {
  const { box } = mount();
  fireEvent.change(box, { target: { value: "😀".repeat(5000) } });
  expect(screen.getByText("5000 / 5000")).toBeInTheDocument();
  fireEvent.change(box, { target: { value: "😀".repeat(5000) + "more" } });
  expect(Array.from(box.value)).toHaveLength(5000);
  expect(screen.getByText("5000 / 5000")).toBeInTheDocument();
});

it("disables posting for whitespace-only text", () => {
  const { box, submit } = mount();
  expect(submit()).toBeDisabled();
  fireEvent.change(box, { target: { value: "  \n " } });
  expect(submit()).toBeDisabled();
  fireEvent.change(box, { target: { value: "Hello" } });
  expect(submit()).toBeEnabled();
});

it.each([
  ["main", undefined],
  ["reply", parentId],
])(
  "inserts an emoji at the cursor in the %s composer",
  async (_name, parent) => {
    const { box } = mount({ parent });
    fireEvent.change(box, { target: { value: "ab" } });
    box.setSelectionRange(1, 1);
    fireEvent.click(screen.getByRole("button", { name: /add emoji/i }));
    const picker = await waitFor(() => {
      const element = document.querySelector("emoji-picker");
      expect(element).not.toBeNull();
      return element!;
    });
    expect(picker.getAttribute("data-source")).toBe("/emoji/en.json");
    await act(async () => {
      picker.dispatchEvent(
        new CustomEvent("emoji-click", { detail: { unicode: "😀" } }),
      );
    });
    expect(box.value).toBe("a😀b");
    expect(screen.getByText("3 / 5000")).toBeInTheDocument();
  },
);

it("posts, shows Sending… with a disabled button, then settles and clears", async () => {
  let finish!: (response: Response) => void;
  const onPosted = vi.fn();
  const { box, submit } = mount({
    onPosted,
    comments: () => new Promise<Response>((resolve) => (finish = resolve)),
  });
  fireEvent.change(box, { target: { value: "Hello there" } });
  fireEvent.click(submit());
  expect(
    await screen.findByRole("button", { name: /sending/i }),
  ).toBeDisabled();
  const sent = post(fetchPosts()[0][1] as RequestInit);
  expect(sent.body).toBe("Hello there");
  expect(sent.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent.parentId).toBeUndefined();
  await act(async () => {
    finish(Response.json(created(sent.id, "Hello there"), { status: 201 }));
  });
  await waitFor(() => expect(onPosted).toHaveBeenCalledTimes(1));
  expect(onPosted.mock.calls[0][0].id).toBe(sent.id);
  expect(box.value).toBe("");
});

it("sends the parent id from a reply composer", async () => {
  const { box, submit } = mount({
    parent: parentId,
    comments: (init) =>
      Promise.resolve(
        Response.json(created(post(init).id, "r"), { status: 201 }),
      ),
  });
  fireEvent.change(box, { target: { value: "Reply" } });
  fireEvent.click(submit());
  await waitFor(() => expect(fetchPosts()).toHaveLength(1));
  expect(post(fetchPosts()[0][1] as RequestInit).parentId).toBe(parentId);
});

it("keeps the text on failure and retries with the same id", async () => {
  let attempt = 0;
  const onPosted = vi.fn();
  const { box } = mount({
    onPosted,
    comments: (init) =>
      attempt++ === 0
        ? Promise.resolve(Response.json({ code: "x" }, { status: 502 }))
        : Promise.resolve(
            Response.json(created(post(init).id, "Keep me"), { status: 201 }),
          ),
  });
  fireEvent.change(box, { target: { value: "Keep me" } });
  fireEvent.click(screen.getByRole("button", { name: /^post/i }));
  const retry = await screen.findByRole("button", { name: /retry/i });
  expect(box.value).toBe("Keep me");
  expect(screen.getByRole("alert")).toHaveTextContent(/couldn.t post/i);
  fireEvent.click(retry);
  await waitFor(() => expect(onPosted).toHaveBeenCalledTimes(1));
  const [first, second] = fetchPosts().map(([, init]) =>
    post(init as RequestInit),
  );
  expect(second.id).toBe(first.id);
});

it("uses a fresh id when the text changes after a failure", async () => {
  let attempt = 0;
  const { box } = mount({
    comments: (init) =>
      attempt++ === 0
        ? Promise.resolve(Response.json({ code: "x" }, { status: 502 }))
        : Promise.resolve(
            Response.json(created(post(init).id, "b"), { status: 201 }),
          ),
  });
  fireEvent.change(box, { target: { value: "First" } });
  fireEvent.click(screen.getByRole("button", { name: /^post/i }));
  await screen.findByRole("button", { name: /retry/i });
  fireEvent.change(box, { target: { value: "Edited" } });
  fireEvent.click(screen.getByRole("button", { name: /retry|post/i }));
  await waitFor(() => expect(fetchPosts()).toHaveLength(2));
  const [first, second] = fetchPosts().map(([, init]) =>
    post(init as RequestInit),
  );
  expect(second.id).not.toBe(first.id);
});

it("explains a rate limit instead of failing silently", async () => {
  const { box } = mount({
    comments: () =>
      Promise.resolve(
        Response.json(
          { code: "RATE_LIMITED" },
          { status: 429, headers: { "retry-after": "30" } },
        ),
      ),
  });
  fireEvent.change(box, { target: { value: "Fast" } });
  fireEvent.click(screen.getByRole("button", { name: /^post/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/too quickly/i);
});

it("opens the sign-in gate when a guest focuses the box or presses Post", async () => {
  const { box } = mount({ signedIn: false });
  fireEvent.focus(box);
  expect(await screen.findByRole("dialog")).toHaveAccessibleName(
    "Join the conversation",
  );
  fireEvent.click(
    screen.getByRole("button", { name: /continue reading as guest/i }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^post/i }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  expect(fetchPosts()).toHaveLength(0);
});

function Controlled() {
  const [count, setCount] = useState(0);
  return (
    <ViewerProvider initialViewer={viewer}>
      <AuthGateProvider>
        <CommentComposer
          postId={postId}
          onPosted={() => setCount((n) => n + 1)}
        />
        <output>{count}</output>
      </AuthGateProvider>
    </ViewerProvider>
  );
}

it("can be composed inside a parent that tracks posted comments", () => {
  vi.stubGlobal("fetch", vi.fn());
  render(<Controlled />);
  expect(screen.getByRole("textbox")).toBeInTheDocument();
});
