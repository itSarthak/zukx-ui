import { copyFileSync, existsSync, readFileSync } from "node:fs";

const canonical = new URL("../../designTokens.css", import.meta.url);
const tracked = new URL(
  "../src/shared/styles/designTokens.css",
  import.meta.url,
);
const check = process.argv[2] === "--check";

if (check && !existsSync(tracked)) {
  throw new Error("The frontend copy of designTokens.css is missing.");
}

if (existsSync(canonical)) {
  if (check) {
    if (!readFileSync(canonical).equals(readFileSync(tracked))) {
      throw new Error(
        "Design tokens differ. Run node scripts/sync-design-tokens.mjs.",
      );
    }
  } else {
    copyFileSync(canonical, tracked);
  }
} else if (!check) {
  throw new Error(
    "Run this command from a frontend checkout in the ZUKX planning workspace.",
  );
}
