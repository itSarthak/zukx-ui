import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { AppToaster } from "@/shared/ui/AppToaster";
import { GoogleAnalytics } from "@/shared/analytics/GoogleAnalytics";
import { NavigationProgress } from "@/shared/ui/loading/NavigationProgress";
import { resolveAppOrigin } from "@/features/reader/social-metadata";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(resolveAppOrigin()),
    title: {
      default: "ZUKX — Quiet Editorial Publishing",
      template: "%s",
    },
    description:
      "Draft in structured blocks, preview exact reader typography, and publish to your personal /@handle wall on ZUKX.",
    openGraph: {
      type: "website",
      siteName: "ZUKX",
      title: "ZUKX — Quiet Editorial Publishing",
      description:
        "Draft in structured blocks, preview exact reader typography, and publish to your personal /@handle wall on ZUKX.",
    },
    twitter: {
      card: "summary_large_image",
      title: "ZUKX — Quiet Editorial Publishing",
      description:
        "Draft in structured blocks, preview exact reader typography, and publish to your personal /@handle wall on ZUKX.",
    },
    icons: {
      icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body>
        <GoogleAnalytics />
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
