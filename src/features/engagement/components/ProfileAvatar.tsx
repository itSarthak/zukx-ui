"use client";

import Image from "next/image";
import { useState } from "react";
import { imagePath } from "@/features/reader/reader-links";
import { initials } from "../comment-time";
import { defaultAvatarSrc } from "../default-avatars";
import styles from "./profile-avatar.module.css";

/**
 * A person's avatar: their profile image when the API provides one, otherwise a bundled
 * illustration picked by the API's stable seed (private accounts, or no picture set), otherwise
 * tinted initials. The wrapper keeps the caller's class (size, border, tone) so they look the same
 * at rest, and a failed image load quietly falls back to the initials.
 */
export function ProfileAvatar({
  name,
  tone,
  assetId,
  seed,
  className,
  size,
}: {
  name: string;
  tone: number;
  assetId?: string | null;
  /** Picks a bundled illustration when there is no public picture. */
  seed?: number | null;
  className: string;
  /** Rendered pixel size, used to request a sharp enough image. */
  size: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = assetId
    ? imagePath(assetId)
    : typeof seed === "number"
      ? defaultAvatarSrc(seed)
      : null;
  const showImage = !!src && failed !== src;
  return (
    <span
      className={`${className} ${styles.root}`}
      data-avatar-tone={tone}
      data-has-image={showImage || undefined}
      aria-hidden="true"
    >
      {showImage ? (
        <Image
          unoptimized
          className={styles.image}
          src={src}
          width={size * 2}
          height={size * 2}
          alt=""
          onError={() => setFailed(src)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
