// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { articleText } from "@/features/canvas/article-export";
import {
  ImportError,
  importArticle,
  importableFile,
  maxImportBytes,
} from "@/features/canvas/article-import";
import type { Block } from "@/features/canvas/blocks/block-registry";

const shape = (blocks: Block[]) =>
  blocks.map(({ type, text, richText, rows }) => ({
    type,
    ...(text !== undefined && { text }),
    ...(richText && { richText }),
    ...(rows && { rows }),
  }));

function markdown(source: string, takeTitle = true, fileName = "notes.md") {
  return importArticle(source, "markdown", { takeTitle, fileName });
}

describe("Markdown import", () => {
  it("maps headings, lists, quotes, code, rules and tables to blocks", () => {
    const result = markdown(
      [
        "# Field notes",
        "",
        "Intro **bold** and *italic* with `code`,",
        "wrapped onto a second line.",
        "",
        "## Section",
        "### Detail",
        "",
        "- one",
        "  - nested",
        "* two",
        "",
        "1. first",
        "2) second",
        "",
        "> quoted",
        "> still quoted",
        "",
        "```js",
        "const x = 1;",
        "",
        "x++;",
        "```",
        "",
        "***",
        "",
        "| A | B |",
        "| --- | --- |",
        "| 1 | a \\| b |",
      ].join("\n"),
    );
    expect(result.title).toBe("Field notes");
    expect(shape(result.blocks)).toEqual([
      {
        type: "text",
        text: "Intro bold and italic with code, wrapped onto a second line.",
        richText:
          "Intro <strong>bold</strong> and <em>italic</em> with <code>code</code>, wrapped onto a second line.",
      },
      { type: "heading", text: "Section" },
      { type: "subheading", text: "Detail" },
      { type: "bulleted-list", text: "one" },
      { type: "bulleted-list", text: "nested" },
      { type: "bulleted-list", text: "two" },
      { type: "numbered-list", text: "first" },
      { type: "numbered-list", text: "second" },
      { type: "block-quote", text: "quoted still quoted" },
      { type: "code", text: "const x = 1;\n\nx++;" },
      { type: "divider" },
      {
        type: "table",
        rows: [
          ["A", "B"],
          ["1", "a | b"],
        ],
      },
    ]);
    expect(result.omitted).toBe(false);
  });

  it("keeps a level-one heading as a block when the post already has a title", () => {
    const result = markdown("# Field notes\n\nBody", false);
    expect(result.title).toBeUndefined();
    expect(shape(result.blocks)).toEqual([
      { type: "heading", text: "Field notes" },
      { type: "text", text: "Body" },
    ]);
  });

  it("reads front matter titles, setext headings and hard line breaks", () => {
    const result = markdown(
      '---\ntitle: "From front matter"\ntags: [a]\n---\nPart one\n=======\n\nLine one  \nLine two\\\nLine three',
    );
    expect(result.title).toBe("From front matter");
    expect(shape(result.blocks)).toEqual([
      { type: "heading", text: "Part one" },
      {
        type: "text",
        text: "Line one\nLine two\nLine three",
        richText: "Line one<br>Line two<br>Line three",
      },
    ]);
  });

  it("falls back to the file name for the title", () => {
    expect(markdown("Just text", true, "Trip plan.md").title).toBe("Trip plan");
  });

  it("parses nested emphasis, strike, links and escapes, and drops unsafe links and images", () => {
    const result = markdown(
      "***both*** ~~gone~~ __strong__ snake_case_name \\*literal\\* " +
        "[site](<https://example.test/a b>) [bad](javascript:alert(1)) " +
        "<https://auto.test> ![alt](https://example.test/x.png)",
      false,
    );
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0].text).toBe(
      "both gone strong snake_case_name *literal* site bad) https://auto.test ",
    );
    expect(result.blocks[0].richText).toBe(
      "<strong><em>both</em></strong> <s>gone</s> <strong>strong</strong> snake_case_name *literal* " +
        '<a href="https://example.test/a%20b">site</a> bad) ' +
        '<a href="https://auto.test/">https://auto.test</a> ',
    );
    expect(result.omitted).toBe(true);
  });

  it("turns task list markers into check boxes", () => {
    expect(
      markdown("- [ ] todo\n- [x] done", false).blocks.map((b) => b.text),
    ).toEqual(["☐ todo", "☑ done"]);
  });

  it("round-trips a post exported as Markdown", () => {
    const draft = {
      title: "Round *trip*",
      blocks: [
        {
          id: "a",
          type: "text",
          text: "Plain 1. not a list # nor heading",
          richText: "Plain <strong>1. not a list</strong> # nor heading",
        },
        { id: "b", type: "heading", text: "Heading" },
        { id: "c", type: "subheading", text: "Sub" },
        { id: "d", type: "numbered-list", text: "one" },
        { id: "e", type: "numbered-list", text: "two" },
        { id: "f", type: "bulleted-list", text: "- dash" },
        { id: "g", type: "block-quote", text: "Quote" },
        { id: "h", type: "code", text: "```inner```" },
        { id: "i", type: "divider" },
        {
          id: "j",
          type: "table",
          rows: [
            ["H", "I"],
            ["a|b", "c"],
          ],
        },
        {
          id: "k",
          type: "text",
          text: "link",
          richText: '<a href="https://example.test/">link</a>',
        },
      ] as Block[],
    };
    const source = articleText(
      draft as Parameters<typeof articleText>[0],
      true,
      "https://zukx.test",
    );
    const result = markdown(source, true, "round-trip.md");
    expect(result.title).toBe("Round *trip*");
    expect(shape(result.blocks)).toEqual(shape(draft.blocks));
  });
});

describe("Text import", () => {
  it("splits paragraphs on blank lines and keeps line breaks inside them", () => {
    const result = importArticle(
      "First line\nsecond line\r\n\r\n\r\nNext\n",
      "txt",
      {
        takeTitle: true,
        fileName: "Notes.txt",
      },
    );
    expect(result.title).toBe("Notes");
    expect(shape(result.blocks)).toEqual([
      { type: "text", text: "First line\nsecond line" },
      { type: "text", text: "Next" },
    ]);
  });

  it("does not parse Markdown syntax in plain text", () => {
    const result = importArticle("# Not a heading\n\n- not a list", "txt", {
      takeTitle: false,
      fileName: "a.txt",
    });
    expect(shape(result.blocks)).toEqual([
      { type: "text", text: "# Not a heading" },
      { type: "text", text: "- not a list" },
    ]);
  });

  it("uses the first line of a canvas download as the title", () => {
    for (const fileName of ["my-post.txt", "my-post (1).txt"]) {
      const result = importArticle("My Post\n\nBody", "txt", {
        takeTitle: true,
        fileName,
      });
      expect(result.title).toBe("My Post");
      expect(shape(result.blocks)).toEqual([{ type: "text", text: "Body" }]);
    }
  });

  it("rejects binary content", () => {
    expect(() =>
      importArticle("a\u0000b", "txt", { takeTitle: false, fileName: "a.txt" }),
    ).toThrow(ImportError);
  });
});

it("checks the file extension and size before reading", () => {
  const file = (name: string, size = 1) =>
    new File(["x".repeat(size)], name, { type: "text/plain" });
  expect(importableFile(file("a.md"), "markdown")).toBeNull();
  expect(importableFile(file("A.MARKDOWN"), "markdown")).toBeNull();
  expect(importableFile(file("a.txt"), "markdown")).toMatch(/Markdown/);
  expect(importableFile(file("a.txt"), "txt")).toBeNull();
  expect(importableFile(file("a.pdf"), "txt")).toMatch(/text file/);
  expect(importableFile(file("a.md", maxImportBytes + 1), "markdown")).toMatch(
    /too large/,
  );
});
