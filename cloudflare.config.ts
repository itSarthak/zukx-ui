import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "zukx-ui",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat", "fetch_redirect_error"],
    observability: {
      logs: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      ZUKX_APP_ORIGIN: bindings.text(
        "https://zukx-ui.sarthakt3006.workers.dev",
      ),
      ZUKX_QUARKUS_URL: bindings.text("https://zukx.onrender.com"),
      ZUKX_WARM_BACKEND_ON_SIGN_IN: bindings.text("true"),
      ZUKX_HONEYPOT_ADMIN_IDS: bindings.text(""),
      ZUKX_HONEYPOT_BLOCK_TTL_SECONDS: bindings.text("3600"),
      ZUKX_SESSION_SECRET: bindings.secret(),
      ZUKX_SERVICE_SIGNING_SECRET: bindings.secret(),
    },
  }),
});
