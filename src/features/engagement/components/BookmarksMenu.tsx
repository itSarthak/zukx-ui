"use client";

import { Bookmark } from "lucide-react";
import { useLibrary } from "../state/library";
import notifications from "./notifications.module.css";

/** The header Bookmark button for signed-in readers; it opens the saved list. */
export function BookmarksMenu() {
  const library = useLibrary();
  if (!library) return null;
  const open = library.view === "bookmarks";
  return (
    <button
      type="button"
      className={notifications.bell}
      aria-label="Bookmarks"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={(event) =>
        open ? library.close() : library.open("bookmarks", event.currentTarget)
      }
    >
      <Bookmark size={18} aria-hidden="true" />
    </button>
  );
}
