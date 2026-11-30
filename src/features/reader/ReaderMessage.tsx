import { ReaderShell } from "./ReaderShell";
import { wallPath } from "./reader-links";
import type { ReaderNotice } from "./reader-types";
import styles from "./reader.module.css";

export function noticeTitle(notice: ReaderNotice) {
  if (notice.state === "private") return "This account is private.";
  if (notice.state === "moved") return "Post not found or this post has moved.";
  return "Page not found.";
}

export function ReaderMessage({ notice }: { notice: ReaderNotice }) {
  const handle = "handle" in notice ? notice.handle : undefined;
  return (
    <ReaderShell handle={handle}>
      <div className={styles.publicShell + " " + styles.publicTagPage}>
        <h1>{noticeTitle(notice)}</h1>
        {notice.state === "moved" && handle && (
          <a href={wallPath(handle)}>Return to the author wall</a>
        )}
      </div>
    </ReaderShell>
  );
}
