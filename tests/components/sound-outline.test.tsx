// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import type { DraftSaver } from "@/features/canvas/persistence/draft-save";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import type { PostSummary } from "@/features/posts/posts";
import { PublicationControls } from "@/features/publishing/PublicationControls";
import { Article } from "@/features/reader/Article";
import { postFixture } from "../fixtures/author-publishing";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

function createMockAudioContext() {
  const oscillators: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    frequency: {
      setValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    };
  }[] = [];

  class MockAudioContext {
    state = "running";
    currentTime = 0;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    createOscillator = vi.fn(() => {
      const osc = {
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
        disconnect: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    });
    createGain = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn().mockReturnThis(),
      disconnect: vi.fn(),
    }));
  }

  return { MockAudioContext, oscillators };
}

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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("plays publish and delete sound effects on article publish/promote and blog/block deletion", async () => {
  const { MockAudioContext, oscillators } = createMockAudioContext();
  vi.stubGlobal("AudioContext", MockAudioContext);

  const samplePost: PostSummary = {
    id: postFixture.id,
    title: "Post title",
    status: "draft",
    updatedAt: "2026-11-30T10:00:00Z",
    featuredPosition: null,
    revision: 1,
  };

  const snapshot = {
    revision: 2,
    slug: "post-title",
    publicUrl: "https://zukx.test/@writer/post-title",
    privateAccount: false,
    pendingReaderChanges: false,
    title: "Post title",
    description: "Short summary",
    blocks: [{ id: postFixture.blocks[0].id, type: "text", text: "Body" }],
    coverAssetId: null,
    canonicalUrlOverride: null,
    readerThemeCode: 2,
    wide: false,
    contentFormatVersion: 1,
    tags: [],
  };

  const seq = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ slug: "post-title" }))
    .mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    if (String(input).includes("/api/me/notifications")) {
      return Promise.resolve(Response.json({ unread: 0 }));
    }
    return seq();
  });
  vi.stubGlobal("fetch", fetchMock);

  const saver = {
    dirty: false,
    state: { revision: 1 },
    flush: vi.fn().mockResolvedValue(true),
    acknowledgePublication: vi.fn(),
  } as unknown as DraftSaver;

  const pub = render(
    <PublicationControls
      id={postFixture.id}
      revision={1}
      status="draft"
      draft={{
        ...postFixture,
        title: "Post title",
        description: "Short summary",
        blocks: [{ ...postFixture.blocks[0], text: "Body" }],
      }}
      theme="light"
      readOnly={false}
      saver={saver}
      updateDraft={() => {}}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Review publication" }),
  );
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Confirm publish" }),
  );
  await screen.findByText("Post published");
  expect(oscillators.length).toBeGreaterThanOrEqual(2);
  pub.unmount();

  const beforeBlockDelete = oscillators.length;
  const canvas = render(
    <Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Block actions" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete block" }));
  await waitFor(() => expect(oscillators.length).toBe(beforeBlockDelete + 1));
  canvas.unmount();

  const beforePostDelete = oscillators.length;
  render(<PostsDashboard posts={[samplePost]} handle="fixture" />);
  fireEvent.click(screen.getByRole("button", { name: "Delete Post title" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirm",
    }),
  );
  await waitFor(() => expect(oscillators.length).toBe(beforePostDelete + 1));
});

it("smoothly scrolls, animates arrival, and plays retro scroll ticks on Canvas and Reader outline clicks", async () => {
  const playMock = vi.fn().mockResolvedValue(undefined);
  const pauseMock = vi.fn();
  const audioInstances: { src: string }[] = [];
  class MockAudio {
    src: string;
    preload = "";
    volume = 1;
    currentTime = 0;
    play = playMock;
    pause = pauseMock;
    addEventListener = vi.fn();
    constructor(src: string) {
      this.src = src;
      audioInstances.push(this);
    }
  }
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );

  const canvas = render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { id: "h1", type: "heading", text: "First heading" },
          { id: "h2", type: "subheading", text: "Nested subheading" },
        ],
      }}
    />,
  );

  const canvasBlock = document.getElementById("block-h2")!;
  const canvasScroll = vi.fn();
  Object.defineProperty(canvasBlock, "scrollIntoView", { value: canvasScroll });
  vi.spyOn(canvasBlock, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 600, 500, 40),
  );
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: 2000,
  });
  Object.defineProperty(document.documentElement, "clientHeight", {
    configurable: true,
    value: 800,
  });

  fireEvent.click(
    within(screen.getByRole("navigation", { name: "Post headings" })).getByRole(
      "button",
      { name: "Nested subheading" },
    ),
  );
  expect(canvasScroll).toHaveBeenCalledWith({
    block: "start",
    behavior: "smooth",
  });
  expect(canvasBlock).toHaveAttribute("data-outline-arrived", "true");
  expect(playMock).toHaveBeenCalled();
  expect(audioInstances[0]?.src).toContain(
    "/prototype/sounds/retro-scroll-tick.wav",
  );
  canvas.unmount();

  const callsBeforeReader = playMock.mock.calls.length;
  render(
    <Article
      article={{
        state: "public",
        handle: "writer",
        authorName: "Alex",
        title: "Article",
        slug: "article",
        firstPublishedAt: "2026-01-01T00:00:00Z",
        description: "Desc",
        canonicalUrl: "https://zukx.test/@writer/article",
        coverAssetId: null,
        readerThemeCode: 2,
        wide: false,
        tags: [],
        blocks: [
          { id: "r1", type: "heading", text: "One" },
          { id: "r2", type: "heading", text: "Two" },
          { id: "r3", type: "heading", text: "Three" },
        ],
      }}
    />,
  );

  const readerHeading = document.getElementById("reader-r3")!;
  const readerScroll = vi.fn();
  Object.defineProperty(readerHeading, "scrollIntoView", {
    value: readerScroll,
  });
  vi.spyOn(readerHeading, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 800, 500, 40),
  );

  fireEvent.click(screen.getByRole("link", { name: "Three" }));
  expect(readerScroll).toHaveBeenCalledWith({
    block: "start",
    behavior: "smooth",
  });
  expect(readerHeading).toHaveAttribute("data-outline-arrived", "true");
  expect(playMock.mock.calls.length).toBeGreaterThan(callsBeforeReader);
});
