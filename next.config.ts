import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const config: NextConfig = {
  ...(process.env.ZUKX_VINEXT === "1" ? {} : { output: "standalone" }),
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
};

export default config;
