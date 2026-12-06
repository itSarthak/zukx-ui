import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { AppToaster } from "@/shared/ui/AppToaster";
import { GoogleAnalytics } from "@/shared/analytics/GoogleAnalytics";
import { NavigationProgress } from "@/shared/ui/loading/NavigationProgress";
import { resolveAppOrigin } from "@/features/reader/social-metadata";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(resolveAppOrigin()),
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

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
