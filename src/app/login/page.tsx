import { Suspense } from "react";
import { SignInError } from "@/features/auth/SignInError";
import { SetupFrame } from "@/features/onboarding/SetupFrame";
import styles from "@/features/onboarding/setup.module.css";
import { LandingHoneypot } from "@/features/security/LandingHoneypot";

export default function LoginPage() {
  return (
    <SetupFrame>
      <main className={styles.shell}>
        <h1>Welcome to ZUKX</h1>
        <p>Sign in to set up your author profile and start writing.</p>
        <Suspense>
          <SignInError />
        </Suspense>
        <div className={styles.entry}>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth requires a document navigation to the route handler. */}
          <a className={styles.primary} href="/auth/google/start">
            Continue with Google
          </a>
        </div>
        <LandingHoneypot />
      </main>
    </SetupFrame>
  );
}
