import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AppToaster } from "@/shared/ui/AppToaster";
import { NavigationProgress } from "@/shared/ui/loading/NavigationProgress";
import "./globals.css";

export const metadata: Metadata = {
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
