import type { MetadataRoute } from "next";
import { resolveAppOrigin } from "@/features/reader/social-metadata";
import { HONEYPOT_TRAP_PATH } from "@/shared/server/honeypot";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = resolveAppOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        disallow: [
          HONEYPOT_TRAP_PATH,
          "/api/",
          "/auth/",
          "/login",
          "/onboarding",
          "/posts",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
