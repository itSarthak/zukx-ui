"use client";

import { useRef, useState } from "react";
import { Eye, FileText, Plus, Settings, Star } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import type { AuthorProfile } from "@/features/onboarding/profile";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import {
  setWorkspaceAppearance,
  useWorkspaceAppearance,
} from "@/shared/workspace-appearance";
import { WallPreview } from "./WallPreview";
import { createPost } from "./post-client";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";

export function PostsDashboard({
  posts,
  handle,
  next,
  profile,
  onOpen = (path) => window.location.assign(path),
}: {
  posts: PostSummary[];
  handle: string;
  next?: string | null;
  profile?: AuthorProfile;
  onOpen?: (path: string) => void;
}) {
  const [dialog, setDialog] = useState<"settings" | "wall" | null>(null);
  const [account, setAccount] = useState(profile);
  const { theme, palette } = useWorkspaceAppearance();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef<string | null>(null);

  async function create() {
    setCreating(true);
    setError(false);
    try {
      pending.current ??= crypto.randomUUID();
      const { id } = await createPost(pending.current);
      pending.current = null;
      onOpen("/posts/" + id);
    } catch {
      setError(true);
      setCreating(false);
    }
  }

  return (
    <div
      className={styles.surface}
      data-zukx-surface="workspace"
      data-theme={theme}
      data-palette={palette}
    >
      <a className={styles.skipLink} href="#posts-heading">
        Skip to posts
      </a>
      <header className={styles.chrome}>
        <div className={styles.bar}>
          <div className={styles.identity}>
            <Link href="/posts" aria-label="ZUKX posts">
              <Image
                unoptimized
                src="/prototype/images/zukx-inkpot.svg"
                alt=""
                width={29}
                height={29}
              />
            </Link>
            <span className={styles.divider} aria-hidden="true" />
            <span>@{handle}</span>
          </div>
          <nav aria-label="Workspace actions" className={styles.actions}>
            <button
              className={styles.primary}
              type="button"
              onClick={create}
              disabled={creating}
            >
              <Plus size={17} /> {creating ? "Creating…" : "Create blog"}
            </button>
            <button type="button" onClick={() => setDialog("wall")}>
              <Eye size={17} /> Preview wall
            </button>
            <button type="button" onClick={() => setDialog("settings")}>
              <Settings size={17} /> Settings
            </button>
          </nav>
        </div>
      </header>
      <main className={styles.main}>
        <section className={styles.sheet} aria-labelledby="posts-heading">
          <div className={styles.heading}>
            <h1 id="posts-heading" tabIndex={-1}>
              Posts
            </h1>
            <span>
              {posts.length} {posts.length === 1 ? "post" : "posts"}
            </span>
          </div>
          {error && (
            <p role="alert">We couldn’t create your draft. Try again.</p>
          )}
          {posts.length ? (
            <>
              <div className={styles.labels} aria-hidden="true">
                <span>Title</span>
                <span>Status</span>
              </div>
              <ul aria-label="Your posts" className={styles.list}>
                {posts.map((post) => (
                  <li
                    key={post.id}
                    title={new Date(post.updatedAt).toLocaleString()}
                  >
                    <Link href={"/posts/" + post.id}>
                      {post.title || "Untitled post"}
                    </Link>
                    <span className={styles.status} data-state={post.status}>
                      {post.status}
                    </span>
                    {post.featuredPosition !== null && (
                      <Star size={16} aria-label="Featured" />
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <section className={styles.empty}>
              <FileText aria-hidden="true" />
              <h2>No posts yet</h2>
              <p>Create a blog to start your first draft.</p>
              <button
                type="button"
                className={styles.primary}
                aria-label="Create your first blog"
                onClick={create}
                disabled={creating}
              >
                <Plus size={17} /> Create blog
              </button>
            </section>
          )}
          {next && (
            <Link href={"/posts?" + new URLSearchParams({ cursor: next })}>
              Next page
            </Link>
          )}
        </section>
      </main>
      {dialog === "settings" && (
        <SettingsDialog
          profile={account ?? { handle }}
          theme={theme}
          onTheme={(value) => setWorkspaceAppearance("theme", value)}
          onChange={setAccount}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "wall" && (
        <WallPreview theme={theme} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
