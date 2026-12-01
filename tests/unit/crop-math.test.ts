import { expect, it } from "vitest";
import {
  clampCropOffset,
  computeCoverSize,
  computeSourceCropRect,
  isAspectMismatch,
} from "@/features/settings/crop-math";

it("detects aspect ratio mismatches outside tolerance for profile and wall images", () => {
  expect(isAspectMismatch(500, 500, 1)).toBe(false);
  expect(isAspectMismatch(510, 500, 1)).toBe(false);
  expect(isAspectMismatch(1200, 800, 1)).toBe(true);
  expect(isAspectMismatch(1500, 500, 3)).toBe(false);
  expect(isAspectMismatch(1000, 1000, 3)).toBe(true);
});

it("computes cover sizing, clamps pan offsets, and maps crop rectangles back to source pixels", () => {
  const cover = computeCoverSize(1200, 600, 280, 280, 1);
  expect(cover.width).toBe(560);
  expect(cover.height).toBe(280);

  const clamped = clampCropOffset(
    400,
    100,
    cover.width,
    cover.height,
    280,
    280,
  );
  expect(clamped).toEqual({ x: 140, y: 0 });

  const leftRect = computeSourceCropRect(1200, 600, 280, 280, 1, 140, 0);
  expect(leftRect.sx).toBeCloseTo(0);
  expect(leftRect.sw).toBeCloseTo(600);
  expect(leftRect.sh).toBeCloseTo(600);

  const rightRect = computeSourceCropRect(1200, 600, 280, 280, 1, -140, 0);
  expect(rightRect.sx).toBeCloseTo(600);
});
