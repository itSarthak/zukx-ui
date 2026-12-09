import type { NotificationItem } from "./api/client";

type AvailableItem = Extract<NotificationItem, { available: true }>;

/** A run of the headline; `strong` marks the parts worth emphasising (the person and the title). */
export type SummaryPart = { text: string; strong?: boolean };

/** The headline as parts, so the inbox can bold only the name and the article title. */
export function notificationParts(item: AvailableItem): SummaryPart[] {
  const who = { text: item.actor.displayName, strong: true };
  const title = { text: `“${item.postTitle}”`, strong: true };
  switch (item.kind) {
    case "comment_reply":
      return [who, { text: " replied to your comment on " }, title];
    case "post_like":
      return [who, { text: " liked " }, title];
    case "comment_like":
      return [who, { text: " liked your comment on " }, title];
    default:
      return [who, { text: " commented on " }, title];
  }
}

/** The same headline as plain text, for toasts. */
export function notificationSummary(item: AvailableItem): string {
  return notificationParts(item)
    .map((part) => part.text)
    .join("");
}
