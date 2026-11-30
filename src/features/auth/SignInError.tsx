"use client";

import { useSearchParams } from "next/navigation";

export function SignInError() {
  return useSearchParams()?.get("signin") === "failed" ? (
    <p role="alert">Sign-in failed. Try again.</p>
  ) : null;
}
