"use client";

import { useEffect, useId, useRef } from "react";
import { Bookmark, Check, Heart, MessageSquare, X } from "lucide-react";
import Image from "next/image";
import { GoogleSignInLink } from "@/features/auth/GoogleSignInLink";
import styles from "./AuthGateDialog.module.css";

export type AuthIntent = "like" | "comment" | "bookmark";

const copy = {
  like: {
    Icon: Heart,
    title: "Like this article?",
    sub: "Sign in to show appreciation and keep track of stories you love.",
  },
  comment: {
    Icon: MessageSquare,
    title: "Join the conversation",
    sub: "Create a ZUKX account to comment, reply, and get thread notifications.",
  },
  bookmark: {
    Icon: Bookmark,
    title: "Save for later",
    sub: "Sign in to build your private reading list across all your devices.",
  },
} as const;

export function signInHref(returnTo: string): string {
  const query = new URLSearchParams({ intent: "reader", returnTo });
  return "/auth/google/start?" + query;
}

export function AuthGateDialog({
  intent,
  onClose,
}: {
  intent: AuthIntent;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { Icon, title, sub } = copy[intent];
  const returnTo =
    window.location.pathname + window.location.search + window.location.hash;

  useEffect(() => {
    const element = dialog.current;
    if (element?.showModal) element.showModal();
    else element?.setAttribute("open", "");
    return () => {
      if (element?.open) element.close?.();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      data-intent={intent}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.hero}>
        <Image
          unoptimized
          className={styles.heroImage}
          src="/images/auth-modal-hero.jpg"
          width={480}
          height={148}
          alt=""
        />
        <div className={styles.heroFade} aria-hidden="true" />
        <button
          type="button"
          className={styles.close}
          aria-label="Close sign in dialog"
          onClick={onClose}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.header}>
        <div className={styles.icon} data-intent={intent}>
          <Icon size={20} aria-hidden="true" />
        </div>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <p className={styles.sub}>{sub}</p>
      </div>
      <div className={styles.body}>
        <GoogleSignInLink
          href={signInHref(returnTo)}
          className={styles.google}
          brandMark
        />
        <ul className={styles.benefits}>
          <li>
            <Check size={13} aria-hidden="true" /> Instant reader access, no
            author setup required
          </li>
          <li>
            <Check size={13} aria-hidden="true" /> Private bookmarks and
            real-time reply alerts
          </li>
        </ul>
        <button type="button" className={styles.later} onClick={onClose}>
          Continue reading as guest
        </button>
      </div>
    </dialog>
  );
}
