import type { MetadataRoute } from "next";
import { HONEYPOT_TRAP_PATH } from "@/shared/server/honeypot";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: [HONEYPOT_TRAP_PATH],
      },
    ],
  };
}
