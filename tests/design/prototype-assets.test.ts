import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postcss from "postcss";
import designTokenMedia from "../../scripts/design-token-media.cjs";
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

it("ships the reader auth-modal hero image", () => {
  const hero = resolve(frontend, "public/images/auth-modal-hero.jpg");
  expect(readFileSync(hero).length).toBeGreaterThan(0);
  const canonicalHero = resolve(
    frontend,
    "../docs/architecture/auth-modal-hero.jpg",
  );
  if (existsSync(canonicalHero)) {
    expect(readFileSync(hero).equals(readFileSync(canonicalHero))).toBe(true);
  }
});

it("links the application swatches and responsive queries to the tracked tokens", () => {
  const appearance = readFileSync(
    resolve(frontend, "src/features/canvas/CanvasAppearance.tsx"),
    "utf8",
  );
  const readerPreview = readFileSync(
    resolve(frontend, "src/features/publishing/ReaderPreview.tsx"),
    "utf8",
  );
  const canvasStyles = readFileSync(
    resolve(frontend, "src/features/canvas/canvas.module.css"),
    "utf8",
  );
  expect(appearance).not.toContain("#f2f5f3");
  expect(readerPreview).not.toContain("#f2f5f3");
  expect(canvasStyles).toContain(
    "max-width: var(--zukx-breakpoint-canvas-mobile)",
  );
  expect(canvasStyles).not.toContain("max-width: 639px");
});

it("compiles named media queries from the bundled stylesheet", async () => {
  const token = "--zukx-breakpoint-canvas-mobile";
  const expected = readFileSync(tracked, "utf8").match(
    new RegExp(token + ": ([^;]+);"),
  )?.[1];
  const result = await postcss([designTokenMedia()]).process(
    `@media (max-width: var(${token})) { .canvas { display: block } }`,
    { from: undefined },
  );
  expect(expected).toBeTruthy();
  expect(result.css).toContain(`@media (max-width: ${expected})`);
  expect(result.messages).toContainEqual(
    expect.objectContaining({ type: "dependency", file: tracked }),
  );
});
