import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "zukx-ui",
    entrypoint: "./worker.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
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
      READERSHIP_NEW_VISITOR: bindings.rateLimit({
        namespace: "1001",
        simple: { limit: 60, period: 60 },
      }),
      READERSHIP_WRITE: bindings.rateLimit({
        namespace: "1002",
        simple: { limit: 300, period: 60 },
      }),
      READERSHIP_COUNTS: bindings.rateLimit({
        namespace: "1003",
        simple: { limit: 120, period: 60 },
      }),
      ZUKX_APP_ORIGIN: bindings.text("https://app.zukx.blog"),
      ZUKX_QUARKUS_URL: bindings.text("https://zukx.onrender.com"),
      ZUKX_WARM_BACKEND_ON_SIGN_IN: bindings.text("true"),
      ZUKX_HONEYPOT_ADMIN_IDS: bindings.text(""),
      ZUKX_HONEYPOT_BLOCK_TTL_SECONDS: bindings.text("3600"),
      NEXT_PUBLIC_GTM_ID: bindings.text("GTM-WN4R2M57"),
      NEXT_PUBLIC_GA_MEASUREMENT_ID: bindings.text("G-0DBJQKKHL5"),
      ZUKX_SESSION_SECRET: bindings.secret(),
      ZUKX_SERVICE_SIGNING_SECRET: bindings.secret(),
      ZUKX_SUPABASE_JWT_SECRET: bindings.secret(),
      ZUKX_SUPABASE_JWT_KID: bindings.text(
        "23dfb3af-f8ca-4f9b-89f4-2beac0499503",
      ),
    },
  }),
});
