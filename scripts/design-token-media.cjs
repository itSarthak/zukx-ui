/* eslint-disable @typescript-eslint/no-require-imports -- Next.js loads this PostCSS plugin with require(). */
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");

// Turbopack bundles this plugin into .next, so resolve from the frontend root.
const stylesheet = resolve(process.cwd(), "src/shared/styles/designTokens.css");
const reference = /var\((--zukx-breakpoint-[\w-]+)\)/g;

function designTokenMedia() {
  return {
    postcssPlugin: "zukx-design-token-media",
    Once(root, { result }) {
      let breakpoints;
      root.walkAtRules("media", (rule) => {
        if (!rule.params.includes("var(--zukx-breakpoint-")) return;
        if (!breakpoints) {
          const css = readFileSync(stylesheet, "utf8");
          breakpoints = new Map(
            Array.from(
              css.matchAll(
                /(--zukx-breakpoint-[\w-]+):\s*([\d.]+(?:px|rem));/g,
              ),
              ([, name, value]) => [name, value],
            ),
          );
          result.messages.push({
            type: "dependency",
            plugin: "zukx-design-token-media",
            file: stylesheet,
            parent: result.opts.from,
          });
        }
        rule.params = rule.params.replace(reference, (_, name) => {
          const value = breakpoints.get(name);
          if (!value) throw rule.error("Unknown design breakpoint " + name);
          return value;
        });
      });
    },
  };
}

designTokenMedia.postcss = true;
module.exports = designTokenMedia;
