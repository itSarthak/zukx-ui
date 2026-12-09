import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postcss from "postcss";
import { expect, it } from "vitest";

const stylesheet = readFileSync(
  resolve(process.cwd(), "src/shared/styles/designTokens.css"),
  "utf8",
);
const palettes = ["mono", "green", "blue"] as const;
const modes = ["light", "dark"] as const;
type Context = {
  palette: (typeof palettes)[number];
  mode: (typeof modes)[number];
};

const engagementTokens = [
  "--zukx-color-heart",
  "--zukx-color-heart-soft",
  "--zukx-color-bookmark",
  "--zukx-color-bookmark-soft",
  "--zukx-color-spark-orange",
  "--zukx-color-spark-amber",
  "--zukx-shadow-engagement-rest",
  "--zukx-shadow-engagement-raised",
  ...Array.from({ length: 6 }, (_, tone) => [
    `--zukx-avatar-${tone}-background`,
    `--zukx-avatar-${tone}-foreground`,
    `--zukx-avatar-${tone}-border`,
  ]).flat(),
];

/** Does a token rule apply to this palette and mode? Source order resolves overrides. */
function applies(selector: string, { palette, mode }: Context): boolean {
  const dark = selector.includes('[data-theme="dark"]');
  if (dark && mode !== "dark") return false;
  // Onboarding surfaces carry their own fixed palette; readers never render inside them.
  if (/-onboarding/.test(selector)) return false;
  const named = [
    ...selector.matchAll(/(?<!:not\()\[data-palette="(\w+)"\]/g),
  ].map((match) => match[1]);
  if (selector.includes(":not([data-palette])")) named.push("mono");
  return named.length === 0 || named.includes(palette);
}

function resolveTokens(context: Context): Map<string, string> {
  const values = new Map<string, string>();
  postcss.parse(stylesheet).walkRules((rule) => {
    if (!rule.selectors.some((selector) => applies(selector, context))) return;
    rule.walkDecls(/^--zukx-/, (decl) => {
      values.set(decl.prop, decl.value);
    });
  });
  return values;
}

type Rgba = [number, number, number, number];

function parseColor(value: string, tokens: Map<string, string>): Rgba {
  const reference = value.match(/^var\((--[\w-]+)\)$/);
  if (reference) return parseColor(tokens.get(reference[1])!, tokens);
  const mix = value.match(/^color-mix\(in srgb, (.+?) (\d+)%, transparent\)$/);
  if (mix) {
    const [r, g, b] = parseColor(mix[1], tokens);
    return [r, g, b, Number(mix[2]) / 100];
  }
  const hex = value.replace("#", "");
  const full =
    hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
  const channels = full.match(/../g)!.map((pair) => parseInt(pair, 16));
  return [channels[0], channels[1], channels[2], (channels[3] ?? 255) / 255];
}

function over(top: Rgba, bottom: Rgba): Rgba {
  const alpha = top[3];
  return [
    top[0] * alpha + bottom[0] * (1 - alpha),
    top[1] * alpha + bottom[1] * (1 - alpha),
    top[2] * alpha + bottom[2] * (1 - alpha),
    1,
  ];
}

function luminance([r, g, b]: Rgba): number {
  const linear = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const contexts = palettes.flatMap((palette) =>
  modes.map((mode) => ({ palette, mode }) as Context),
);

it.each(contexts)(
  "defines every engagement token for $palette $mode",
  (context) => {
    const tokens = resolveTokens(context);
    for (const token of engagementTokens) {
      expect(
        tokens.has(token),
        `${token} for ${context.palette} ${context.mode}`,
      ).toBe(true);
    }
  },
);

it.each(contexts)(
  "keeps engagement text at WCAG AA contrast for $palette $mode",
  (context) => {
    const tokens = resolveTokens(context);
    const surface = parseColor(tokens.get("--zukx-color-surface")!, tokens);
    const subtle = parseColor(tokens.get("--zukx-color-subtle")!, tokens);
    for (const [foreground, soft] of [
      ["--zukx-color-heart", "--zukx-color-heart-soft"],
      ["--zukx-color-bookmark", "--zukx-color-bookmark-soft"],
    ]) {
      const text = parseColor(tokens.get(foreground)!, tokens);
      const tint = parseColor(tokens.get(soft)!, tokens);
      for (const base of [surface, subtle]) {
        expect(
          contrast(text, base),
          `${foreground} on base`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(text, over(tint, base)),
          `${foreground} on tint`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (let tone = 0; tone < 6; tone++) {
      const background = parseColor(
        tokens.get(`--zukx-avatar-${tone}-background`)!,
        tokens,
      );
      const foreground = parseColor(
        tokens.get(`--zukx-avatar-${tone}-foreground`)!,
        tokens,
      );
      expect(
        contrast(foreground, background),
        `avatar tone ${tone}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  },
);

it("maps the six avatar tones through data-avatar-tone selectors", () => {
  const root = postcss.parse(stylesheet);
  const tones = new Set<string>();
  root.walkRules((rule) => {
    for (const match of rule.selector.matchAll(
      /\[data-avatar-tone="(\d)"\]/g,
    )) {
      tones.add(match[1]);
    }
  });
  expect([...tones].sort()).toEqual(["0", "1", "2", "3", "4", "5"]);
});

/** [label, foreground token, background token, tint token | null, minimum ratio] */
const pairs: [string, string, string, string | null, number][] = [
  [
    "Body text on surface",
    "--zukx-color-foreground",
    "--zukx-color-surface",
    null,
    4.5,
  ],
  [
    "Muted text on surface",
    "--zukx-color-muted",
    "--zukx-color-surface",
    null,
    4.5,
  ],
  [
    "Muted text on subtle",
    "--zukx-color-muted",
    "--zukx-color-subtle",
    null,
    4.5,
  ],
  [
    "Muted text on hover/selected",
    "--zukx-color-muted",
    "--zukx-color-surface",
    "--zukx-color-selected",
    4.5,
  ],
  [
    "Link/primary text on surface",
    "--zukx-color-primary",
    "--zukx-color-surface",
    null,
    4.5,
  ],
  [
    "Badge and Post button text",
    "--zukx-color-on-primary",
    "--zukx-color-primary",
    null,
    4.5,
  ],
  [
    "Warning text on surface",
    "--zukx-color-warning-text",
    "--zukx-color-surface",
    null,
    4.5,
  ],
  [
    "Error text on error tint",
    "--zukx-color-error",
    "--zukx-color-surface",
    "--zukx-color-error-soft",
    4.5,
  ],
  [
    "Focus ring on surface",
    "--zukx-color-focus",
    "--zukx-color-surface",
    null,
    3,
  ],
  [
    "Focus ring on subtle",
    "--zukx-color-focus",
    "--zukx-color-subtle",
    null,
    3,
  ],
];

it.each(contexts)(
  "keeps every other engagement text pair readable for $palette $mode",
  (context) => {
    const tokens = resolveTokens(context);
    const lines: string[] = [];
    for (const [label, fg, bg, tint, minimum] of pairs) {
      let base = parseColor(tokens.get(bg)!, tokens);
      if (tint) base = over(parseColor(tokens.get(tint)!, tokens), base);
      const ratio = contrast(parseColor(tokens.get(fg)!, tokens), base);
      lines.push(
        `${context.palette}|${context.mode}|${label}|${ratio.toFixed(2)}|${minimum}`,
      );
      expect(
        ratio,
        `${label} (${context.palette} ${context.mode})`,
      ).toBeGreaterThanOrEqual(minimum);
    }
    if (process.env.ENGAGEMENT_CONTRAST_REPORT) {
      appendFileSync(
        process.env.ENGAGEMENT_CONTRAST_REPORT,
        lines.join("\n") + "\n",
      );
    }
  },
);
