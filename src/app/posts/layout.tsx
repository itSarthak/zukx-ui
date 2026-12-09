import type { ReactNode } from "react";
import { AuthorToasts } from "@/features/engagement/components/AuthorToasts";

/** The author workspace. It shows opt-in activity toasts but never the reader's Bell. */
export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <AuthorToasts />
    </>
  );
}
