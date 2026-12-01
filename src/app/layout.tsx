import type { ReactNode } from "react";
import { AppToaster } from "@/shared/ui/AppToaster";
import "./globals.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
