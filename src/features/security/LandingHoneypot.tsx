import styles from "@/features/onboarding/setup.module.css";
import { HONEYPOT_TRAP_PATH } from "@/shared/server/honeypot";

/**
 * Invisible landing-page trap for link-following scrapers and automated form bots.
 * Hidden visually off-screen (instead of display:none) while excluded from keyboard
 * focus and assistive technologies via aria-hidden and negative tabIndex.
 */
export function LandingHoneypot() {
  return (
    <div className={styles.honeypot} aria-hidden="true">
      <a href={HONEYPOT_TRAP_PATH} tabIndex={-1} rel="nofollow">
        Client verification
      </a>
      <form action={HONEYPOT_TRAP_PATH} method="POST">
        <label htmlFor="zukx-client-verification">Company website</label>
        <input
          id="zukx-client-verification"
          name="company_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
        <button type="submit" tabIndex={-1}>
          Verify
        </button>
      </form>
    </div>
  );
}
