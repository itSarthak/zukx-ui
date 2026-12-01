import { fileURLToPath } from "node:url";

const designTokenMedia = fileURLToPath(
  new URL("./scripts/design-token-media.cjs", import.meta.url),
);

const config = {
  plugins: { [designTokenMedia]: {}, "@tailwindcss/postcss": {} },
};

export default config;
