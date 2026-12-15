import {
  Archive,
  Copy,
  Download,
  FilePlus2,
  FileUp,
  Files,
  FileText,
  Globe,
  GlobeLock,
  Link,
  Save,
  Share2,
  Trash2,
  Type,
  type LucideIcon,
} from "lucide-react";
import { CanvasMenuItems } from "./CanvasMenuItems";

export type FileAction =
  | "save"
  | "new"
  | "copy"
  | "wall"
  | "public"
  | "pdf"
  | "markdown"
  | "txt"
  | "import-markdown"
  | "import-txt"
  | "unpublish"
  | "archive"
  | "delete";

export function CanvasFileMenu({
  disabled,
  run,
}: {
  disabled: ReadonlySet<FileAction>;
  run: (action: FileAction) => void;
}) {
  function item(action: FileAction, label: string, icon: LucideIcon) {
    return {
      label,
      icon,
      danger: action === "delete",
      tone:
        action === "delete"
          ? ("danger" as const)
          : action === "archive" || action === "unpublish"
            ? ("warning" as const)
            : undefined,
      disabled: disabled.has(action),
      select: () => run(action),
    };
  }

  return (
    <CanvasMenuItems
      items={[
        item("save", "Save", Save),
        item("new", "New", FilePlus2),
        item("copy", "Make a Copy", Copy),
        null,
        {
          label: "Import",
          icon: FileUp,
          items: [
            item("import-markdown", "Markdown", FileText),
            item("import-txt", "TXT", Type),
          ],
        },
        {
          label: "Share",
          icon: Share2,
          items: [
            item("wall", "Copy wall link", Link),
            item("public", "Copy public link", Globe),
          ],
        },
        {
          label: "Download",
          icon: Download,
          items: [
            item("pdf", "PDF", Files),
            item("markdown", "Markdown", FileText),
            item("txt", "TXT", Type),
          ],
        },
        null,
        item("unpublish", "Unpublish", GlobeLock),
        item("archive", "Archive", Archive),
        item("delete", "Delete post", Trash2),
      ]}
    />
  );
}
