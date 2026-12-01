// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { authorFixture, postFixture } from "../fixtures/author-publishing";

const { redirectMock, cookiesMock, quarkusReadMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((url: string) => {
    const error = new Error("NEXT_REDIRECT:" + url);
    (error as Error & { digest?: string }).digest = "NEXT_REDIRECT;" + url;
    throw error;
  }),
  cookiesMock: vi.fn(),
  quarkusReadMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
}));

vi.mock("@/shared/server/quarkus", () => ({
  quarkusRead: quarkusReadMock,
}));

import { issueSession, sessionCookie } from "@/features/auth/session";
import LoginPage from "@/app/login/page";
import Home from "@/app/page";
import PostsRedirectPage from "@/app/posts/page";

beforeEach(() => {
  vi.stubEnv("ZUKX_APP_ORIGIN", "https://example.test");
  vi.stubEnv("ZUKX_SESSION_SECRET", "session-secret-for-tests-only-123456");
  vi.stubEnv("ZUKX_BACKEND_ORIGIN", "http://localhost:8080");
  vi.stubEnv("ZUKX_SERVICE_ASSERTION_KEY", "test-service-key");
  redirectMock.mockClear();
  cookiesMock.mockReset();
  quarkusReadMock.mockReset();
});

it("redirects unauthenticated visitors on / to /login", async () => {
  cookiesMock.mockResolvedValue({ get: () => undefined });

  await expect(Home({ searchParams: Promise.resolve({}) })).rejects.toThrow(
    "NEXT_REDIRECT:/login",
  );
  expect(redirectMock).toHaveBeenCalledWith("/login");
});

it("renders the posts dashboard on / for a signed-in author", async () => {
  const token = issueSession(authorFixture.id);
  cookiesMock.mockResolvedValue({
    get: (name: string) =>
      name === sessionCookie ? { value: token } : undefined,
  });
  quarkusReadMock
    .mockResolvedValueOnce({ data: authorFixture })
    .mockResolvedValueOnce({
      data: { posts: [postFixture], cursor: null },
    });

  const view = await Home({ searchParams: Promise.resolve({}) });
  render(view);

  expect(screen.getByRole("link", { name: "ZUKX posts" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Untitled post" }),
  ).toBeInTheDocument();
  expect(redirectMock).not.toHaveBeenCalled();
});

it("renders the Google sign-in page on /login", () => {
  render(<LoginPage />);

  expect(
    screen.getByRole("heading", { name: "Welcome to ZUKX" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Continue with Google" }),
  ).toHaveAttribute("href", "/auth/google/start");
});

it("redirects /posts to / while preserving query parameters", async () => {
  await expect(
    PostsRedirectPage({
      searchParams: Promise.resolve({ cursor: "abc", tour: "1" }),
    }),
  ).rejects.toThrow("NEXT_REDIRECT:/?cursor=abc&tour=1");
  expect(redirectMock).toHaveBeenCalledWith("/?cursor=abc&tour=1");
});
