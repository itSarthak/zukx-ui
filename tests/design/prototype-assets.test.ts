import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const frontend = process.cwd();
const canonical = resolve(frontend, "../designTokens.css");
const tracked = resolve(frontend, "src/shared/styles/designTokens.css");

it("ships design tokens and checks their equality when the canonical stylesheet is present", () => {
  const stylesheet = readFileSync(tracked);
  expect(stylesheet.toString()).toContain("--zukx-breakpoint-canvas-mobile");
  expect(
    readFileSync(resolve(frontend, "src/app/globals.css"), "utf8"),
  ).toContain("../shared/styles/designTokens.css");
  if (existsSync(canonical)) {
    expect(stylesheet.equals(readFileSync(canonical))).toBe(true);
  }
  execFileSync(
    process.execPath,
    ["scripts/sync-design-tokens.mjs", "--check"],
    {
      cwd: frontend,
    },
  );
});

it("ships the images and sound referenced by the prototype surfaces", () => {
  const paths = [
    "images/zukx-inkpot.svg",
    "images/zukx-onboarding-photos.png",
    "images/sunday-bakery.jpg",
    "images/reader-jvm.webp",
    "images/reader-markets.webp",
    "sounds/retro-scroll-tick.wav",
  ];
  for (const path of paths) {
    expect(
      readFileSync(resolve(frontend, "public/prototype", path)).length,
    ).toBeGreaterThan(0);
  }
});
