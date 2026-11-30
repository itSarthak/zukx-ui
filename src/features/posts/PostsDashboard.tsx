"use client";

import { useRef, useState } from "react";
import { FileText, Plus, Star } from "lucide-react";
import Link from "next/link";
import type { PostSummary } from "./posts";
import styles from "./posts.module.css";

export function PostsDashboard({
  posts,
  handle,
  next,
  onOpen = (path) => window.location.assign(path),
}: {
  posts: PostSummary[];
  handle: string;
  next?: string | null;
  onOpen?: (path: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef<string | null>(null);

  async function create() {
    setCreating(true);
    setError(false);
    try {
      pending.current ??= crypto.randomUUID();
      const response = await fetch("/api/me/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: pending.current }),
      });
      if (!response.ok) throw new Error("Create failed");
      const { id } = await response.json();
      if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id))
        throw new Error("Missing draft ID");
      pending.current = null;
      onOpen("/posts/" + id);
    } catch {
      setError(true);
      setCreating(false);
    }
  }

  return (
    <div className={styles.surface}>
      <header className={styles.bar}>
        <strong>ZUKX</strong>
        <span>@{handle}</span>
        <form action="/auth/sign-out" method="post">
          <button type="submit">Sign out</button>
        </form>
      </header>
      <main className={styles.main}>
        <div className={styles.heading}>
          <h1>Posts</h1>
          <button type="button" onClick={create} disabled={creating}>
            <Plus size={17} />
            {creating ? "Creating…" : "Create blog"}
          </button>
        </div>
        {error && <p role="alert">We couldn’t create your draft. Try again.</p>}
        {posts.length ? (
          <ul className={styles.list}>
            {posts.map((post) => (
              <li
                key={post.id}
                title={new Date(post.updatedAt).toLocaleString()}
              >
                {post.featuredPosition !== null && (
                  <Star size={16} aria-label="Featured" />
                )}
                <Link href={"/posts/" + post.id}>
                  {post.title || "Untitled post"}
                </Link>
                <span>{post.status}</span>
              </li>
            ))}
          </ul>
        ) : (
          <section className={styles.empty}>
            <FileText aria-hidden="true" />
            <h2>Your first post starts here.</h2>
            <p>Write something new or paste a draft you already have.</p>
          </section>
        )}
        {next && (
          <Link href={"/posts?" + new URLSearchParams({ cursor: next })}>
            Next page
          </Link>
        )}
      </main>
    </div>
  );
}
