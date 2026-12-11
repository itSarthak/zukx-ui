import { expect, it } from "vitest";
import { excerpt } from "@/features/reader/excerpt";

it("leaves short copy alone", () => {
  expect(excerpt("A short deck.")).toBe("A short deck.");
  expect(excerpt("")).toBe("");
});

it("stops after 38 words", () => {
  const text = Array.from({ length: 50 }, () => "ink").join(" ");
  expect(excerpt(text)).toBe(
    Array.from({ length: 38 }, () => "ink").join(" ") + "…",
  );
});

it("stops within 210 characters without splitting a word", () => {
  const result = excerpt(
    Array.from({ length: 30 }, () => "notebooks").join(" "),
  );
  expect(result.length).toBeLessThanOrEqual(211);
  expect(result.endsWith("notebooks…")).toBe(true);
});

it("cuts a single very long word by characters", () => {
  expect(excerpt("a".repeat(300))).toBe("a".repeat(210) + "…");
});
