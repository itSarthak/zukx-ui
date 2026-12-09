import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import postcss, { type AtRule, type Node, type Rule } from "postcss";
import { expect, it } from "vitest";

const directory = resolve(process.cwd(), "src/features/engagement/components");
const sheets = readdirSync(directory)
  .filter((name) => name.endsWith(".module.css"))
  .map((name) => ({
    name,
    root: postcss.parse(readFileSync(join(directory, name), "utf8")),
  }));

const hardColor =
  /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/i;
const named =
  /(^|[\s,(])(?:white|black|red|green|blue|orange|yellow|gray|grey|pink|purple|teal)(?=[\s,;)]|$)/i;

it("finds the engagement style sheets", () => {
  expect(sheets.map((sheet) => sheet.name)).toEqual(
    expect.arrayContaining([
      "AuthGateDialog.module.css",
      "BurstHeartLike.module.css",
      "bookmarks.module.css",
      "comments.module.css",
      "engagement.module.css",
      "notifications.module.css",
    ]),
  );
});

it.each(sheets)("$name uses only design tokens for color", ({ root }) => {
  const offenders: string[] = [];
  root.walkDecls((declaration) => {
    // A token with a literal fallback still hard-codes a color when the token is missing.
    const value = declaration.value;
    const colorProperty =
      /color|background|border|outline|shadow|fill|stroke|box-shadow|text-decoration/.test(
        declaration.prop,
      );
    if (declaration.prop.startsWith("--")) return;
    if (hardColor.test(value) || (colorProperty && named.test(value))) {
      offenders.push(`${declaration.prop}: ${value}`);
    }
  });
  expect(offenders).toEqual([]);
});

function insideNoPreference(node: Node): boolean {
  for (
    let parent: Node | undefined = node.parent;
    parent && parent.type !== "root";
    parent = parent.parent
  ) {
    if (
      parent.type === "atrule" &&
      (parent as AtRule).name === "media" &&
      /prefers-reduced-motion:\s*no-preference/.test((parent as AtRule).params)
    ) {
      return true;
    }
  }
  return false;
}

it.each(sheets)(
  "$name only animates under prefers-reduced-motion: no-preference",
  ({ root }) => {
    const offenders: string[] = [];
    root.walkDecls((declaration) => {
      if (
        declaration.parent?.type === "atrule" &&
        (declaration.parent as AtRule).name === "keyframes"
      )
        return;
      if (
        declaration.parent?.parent?.type === "atrule" &&
        (declaration.parent.parent as AtRule).name === "keyframes"
      )
        return;
      const motion =
        /^(animation|transition)(-|$)/.test(declaration.prop) &&
        !/^(animation|transition)(-[a-z-]+)?$/.test("") &&
        !/^(none|0s?|initial)$/.test(declaration.value.trim());
      if (motion && !insideNoPreference(declaration)) {
        const selector = (declaration.parent as Rule).selector ?? "?";
        offenders.push(
          `${selector} { ${declaration.prop}: ${declaration.value} }`,
        );
      }
    });
    expect(offenders).toEqual([]);
  },
);

it.each(sheets)(
  "$name never defines an animation that plays without the opt-in",
  ({ root }) => {
    // A keyframes block is inert on its own; what matters is where it is referenced.
    const referenced = new Set<string>();
    root.walkDecls(/^animation(-name)?$/, (declaration) => {
      for (const word of declaration.value.split(/[\s,]+/))
        referenced.add(word);
    });
    root.walkAtRules("keyframes", (rule) => {
      if (!referenced.has(rule.params)) return;
      let unprotected = false;
      root.walkDecls(/^animation(-name)?$/, (declaration) => {
        if (
          declaration.value.split(/[\s,]+/).includes(rule.params) &&
          !insideNoPreference(declaration)
        ) {
          unprotected = true;
        }
      });
      expect(
        unprotected,
        `${rule.params} is referenced outside the motion opt-in`,
      ).toBe(false);
    });
  },
);

it("caps reply indentation for deep threads and compacts it on phones", () => {
  const css = sheets.find((sheet) => sheet.name === "comments.module.css")!;
  const selectors: string[] = [];
  css.root.walkRules((rule) => {
    selectors.push(
      (rule.parent as AtRule | undefined)?.name === "media"
        ? `@media ${(rule.parent as AtRule).params} ${rule.selector}`
        : rule.selector,
    );
  });
  expect(selectors).toContain('.replies[data-depth="3"]');
  expect(
    selectors.some((s) => /^@media \(max-width: 640px\) \.replies$/.test(s)),
  ).toBe(true);
});
