"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { Block } from "@/features/canvas/blocks/block-registry";
import {
  sanitizedRichText,
  sanitizedRichTextSsr,
} from "@/features/canvas/clipboard";
import { SafeEmbed } from "@/shared/ui/SafeEmbed";
import Image from "next/image";
import styles from "./reader-body.module.css";

function Inline({ block }: { block: Block }) {
  const target = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (target.current && block.richText) {
      target.current.innerHTML = sanitizedRichText(block.richText);
    }
  }, [block.richText, block.text]);
  if (block.richText) {
    return (
      <span
        ref={target}
        dangerouslySetInnerHTML={{
          __html: sanitizedRichTextSsr(block.richText),
        }}
      />
    );
  }
  return <span ref={target}>{block.text}</span>;
}

function ReaderBlock({
  block,
  mediaPath,
}: {
  block: Block;
  mediaPath: (id: string) => string;
}) {
  const attrs = {
    id: "reader-" + block.id,
    className: styles.block,
    "data-type": block.type,
    "data-align": block.alignment,
    "data-dropcap": block.dropCap || undefined,
  };
  const content = <Inline block={block} />;
  switch (block.type) {
    case "heading":
      return (
        <h2 {...attrs} tabIndex={-1}>
          {content}
        </h2>
      );
    case "subheading":
      return (
        <h3 {...attrs} tabIndex={-1}>
          {content}
        </h3>
      );
    case "block-quote":
    case "pull-quote":
      return <blockquote {...attrs}>{content}</blockquote>;
    case "code":
      return <pre {...attrs}>{block.text}</pre>;
    case "divider":
      return <hr {...attrs} />;
    case "table": {
      const [header, ...body] = block.rows ?? [];
      return (
        <div {...attrs} tabIndex={0} role="region" aria-label="Table">
          <table>
            {header && (
              <thead>
                <tr>
                  {header.map((cell, x) => (
                    <th key={x} scope="col">
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {body.map((row, y) => (
                <tr key={y}>
                  {row.map((cell, x) => (
                    <td key={x}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "image":
      return block.assetId ? (
        <figure {...attrs}>
          <Image
            unoptimized
            src={mediaPath(block.assetId)}
            alt={block.decorative ? "" : (block.alt ?? "")}
            width={680}
            height={540}
          />
        </figure>
      ) : null;
    case "html-embed":
    case "url-embed":
      return (
        <div {...attrs}>
          <SafeEmbed
            html={block.html}
            url={block.url}
            height={block.height}
            scripts={block.scripts}
          />
        </div>
      );
    default:
      return <p {...attrs}>{content}</p>;
  }
}

export function ReaderBody({
  blocks,
  owner = false,
}: {
  blocks: Block[];
  owner?: boolean;
}) {
  const mediaPath = (id: string) =>
    owner
      ? "/api/me/assets/" + encodeURIComponent(id) + "/content"
      : "/media/" + encodeURIComponent(id);
  const output: ReactNode[] = [];
  for (let index = 0; index < blocks.length; ) {
    const block = blocks[index];
    const list =
      block.type === "numbered-list"
        ? "ol"
        : block.type === "bulleted-list"
          ? "ul"
          : null;
    if (!list) {
      output.push(
        <ReaderBlock key={block.id} block={block} mediaPath={mediaPath} />,
      );
      index++;
      continue;
    }
    const items: ReactNode[] = [];
    while (blocks[index]?.type === block.type) {
      const item = blocks[index++];
      items.push(
        <li className={styles.block} key={item.id}>
          <Inline block={item} />
        </li>,
      );
    }
    const List = list;
    output.push(
      <List className={styles.list} key={block.id}>
        {items}
      </List>,
    );
  }
  return output;
}
