import { expect, it } from "vitest";
import {
  COMMENT_LIMIT,
  clampToCodePoints,
  countCodePoints,
  isBlank,
} from "@/features/engagement/comment-text";

it("counts Unicode code points the way the server does, not UTF-16 units", () => {
  expect(countCodePoints("")).toBe(0);
  expect(countCodePoints("abc")).toBe(3);
  expect("😀".length).toBe(2);
  expect(countCodePoints("😀")).toBe(1);
  expect(countCodePoints("a😀b")).toBe(3);
  expect(countCodePoints("😀".repeat(5000))).toBe(5000);
});

it("counts multi-code-point emoji sequences as several characters", () => {
  // Family emoji: three people joined by two zero-width joiners = 5 code points.
  expect(countCodePoints("👨‍👩‍👧")).toBe(5);
  expect(countCodePoints("👍🏽")).toBe(2);
  expect(countCodePoints("é")).toBe(2);
});

it("limits comments to 5,000 characters", () => {
  expect(COMMENT_LIMIT).toBe(5000);
});

it("clamps text to the limit without splitting a surrogate pair", () => {
  const text = "😀".repeat(6);
  const clamped = clampToCodePoints(text, 4);
  expect(clamped).toBe("😀".repeat(4));
  expect(countCodePoints(clamped)).toBe(4);
  expect(clampToCodePoints("short", 100)).toBe("short");
  expect(clampToCodePoints("😀😀", 0)).toBe("");
  expect(clampToCodePoints("x".repeat(6000))).toHaveLength(5000);
});

it("treats whitespace-only text as blank", () => {
  expect(isBlank("")).toBe(true);
  expect(isBlank(" \n\t ")).toBe(true);
  expect(isBlank(" a ")).toBe(false);
});
