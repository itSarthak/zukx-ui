// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Canvas } from "@/features/canvas/Canvas";
import { articleText } from "@/features/canvas/article-export";
import { blockTypes } from "@/features/canvas/blocks/block-registry";
import { PostsDashboard } from "@/features/posts/PostsDashboard";
import { postFixture } from "../fixtures/author-publishing";

const { openPosts } = vi.hoisted(() => ({ openPosts: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: openPosts }) }));

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  openPosts.mockClear();
});

it("switches open desktop menus on hover and leaves closed menus closed", () => {
  render(<Canvas post={{ ...postFixture, blocks: [] }} />);
  const file = screen.getByRole("button", { name: "File" });
  const edit = screen.getByRole("button", { name: "Edit" });
  const insert = screen.getByRole("button", { name: "Insert" });
  const enter = (trigger: HTMLElement, pointerType = "mouse") =>
    fireEvent(
      trigger,
      Object.assign(new MouseEvent("pointerover", { bubbles: true }), {
        pointerType,
      }),
    );

  enter(edit);
  expect(edit).toHaveAttribute("aria-expanded", "false");
  file.focus();
  fireEvent.click(file);
  enter(file);
  expect(file).toHaveAttribute("aria-expanded", "true");
  enter(edit);
  expect(edit).toHaveFocus();
  expect(screen.queryByRole("button", { name: "Make a Copy" })).toBeNull();
  expect(screen.getByRole("button", { name: "Undo edit" })).toBeInTheDocument();
  enter(insert, "touch");
  expect(edit).toHaveAttribute("aria-expanded", "true");
  enter(insert);
  expect(edit).toHaveAttribute("aria-expanded", "false");
  expect(insert).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(insert, { key: "Escape" });
  expect(insert).toHaveAttribute("aria-expanded", "false");
  enter(file);
  expect(file).toHaveAttribute("aria-expanded", "false");
});

it("orders File commands with icons, separators and hover submenus", async () => {
  const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    value: clipboard,
    configurable: true,
  });
  try {
    render(
      <Canvas post={{ ...postFixture, blocks: [] }} authorHandle="writer" />,
    );
    const toggle = screen.getByRole("button", { name: "File" });
    fireEvent.click(toggle);
    const panel = toggle.nextElementSibling! as HTMLElement;
    expect(
      Array.from(panel.children, (element) =>
        element.tagName === "HR" ? "separator" : element.textContent,
      ),
    ).toEqual([
      "Save",
      "New",
      "Make a Copy",
      "separator",
      "Import",
      "Share",
      "Download",
      "separator",
      "Unpublish",
      "Archive",
      "Delete post",
    ]);
    expect(
      panel.querySelectorAll("button > span:first-child > svg"),
    ).toHaveLength(9);
    expect(
      within(panel).getByRole("button", { name: "Delete post" }),
    ).toHaveAttribute("data-danger", "true");
    expect(
      within(panel).getByRole("button", { name: "Unpublish" }),
    ).toBeDisabled();
    const download = within(panel).getByRole("button", { name: "Download" });
    fireEvent.mouseEnter(download);
    expect(
      within(within(panel).getByRole("group", { name: "Download" }))
        .getAllByRole("button")
        .map((item) => item.textContent),
    ).toEqual(["PDF", "Markdown", "TXT"]);
    fireEvent.mouseEnter(within(panel).getByRole("button", { name: "Import" }));
    expect(
      within(within(panel).getByRole("group", { name: "Import" }))
        .getAllByRole("button")
        .map((item) => item.textContent),
    ).toEqual(["Markdown", "TXT"]);
    const share = within(panel).getByRole("button", { name: "Share" });
    fireEvent.mouseEnter(share);
    fireEvent.click(
      within(panel).getByRole("button", { name: "Copy wall link" }),
    );
    await waitFor(() =>
      expect(clipboard.writeText).toHaveBeenCalledWith(
        window.location.origin + "/@writer",
      ),
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

function importFile(format: "Markdown" | "TXT", file: File) {
  const toggle = screen.getByRole("button", { name: "File" });
  fireEvent.click(toggle);
  const panel = toggle.nextElementSibling as HTMLElement;
  fireEvent.mouseEnter(within(panel).getByRole("button", { name: "Import" }));
  const input = screen.getByTestId<HTMLInputElement>("canvas-import-input");
  const click = vi.spyOn(input, "click").mockImplementation(() => {});
  fireEvent.click(
    within(within(panel).getByRole("group", { name: "Import" })).getByRole(
      "button",
      { name: format },
    ),
  );
  expect(click).toHaveBeenCalledOnce();
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.change(input, { target: { files: [file] } });
  return input;
}

it("imports a Markdown file into a blank post, taking its title", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  const input = importFile(
    "Markdown",
    new File(["# Imported\n\nHello **world**\n\n1. one\n2. two\n"], "a.md", {
      type: "text/markdown",
    }),
  );
  expect(input.accept).toContain(".md");
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue(
      "Imported",
    ),
  );
  expect(
    screen.getAllByRole("textbox", { name: "Numbered list" }),
  ).toHaveLength(2);
  expect(within(screen.getByRole("main")).getByText("world").tagName).toBe(
    "STRONG",
  );
  expect(await screen.findByText("Imported “a.md”.")).toBeInTheDocument();
});

it("imports text below the active block, keeps the title, and undoes in one step", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        title: "Mine",
        blocks: [
          { id: "first", type: "text", text: "First" },
          { id: "last", type: "text", text: "Last" },
        ],
      }}
    />,
  );
  fireEvent.focus(screen.getByDisplayValue("First"));
  importFile(
    "TXT",
    new File(["Para one\nline two\n\nPara two"], "notes.txt", {
      type: "text/plain",
    }),
  );
  await waitFor(() =>
    expect(
      screen
        .getAllByRole<HTMLTextAreaElement>("textbox", { name: "Text" })
        .map((field) => field.value),
    ).toEqual(["First", "Para one\nline two", "Para two", "Last"]),
  );
  expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue(
    "Mine",
  );
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo edit" }));
  await waitFor(() =>
    expect(
      screen
        .getAllByRole<HTMLTextAreaElement>("textbox", { name: "Text" })
        .map((field) => field.value),
    ).toEqual(["First", "Last"]),
  );
});

it("refuses a file of the wrong type without changing the post", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  importFile("Markdown", new File(["%PDF"], "a.pdf"));
  expect(
    await screen.findByText("Choose a Markdown file (.md)."),
  ).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Post title" })).toHaveValue("");
});

it("pairs every Edit, Format, Tools and Help command with an icon", () => {
  render(<Canvas post={{ ...postFixture, blocks: [] }} />);
  for (const [menu, labels] of [
    ["Edit", ["Undo edit", "Redo edit"]],
    ["Format", ["Bold", "Italic", "Inline code", "Link"]],
    ["Tools", ["Post outline"]],
    ["Help", ["Show shortcuts", "Product tour", "Features"]],
  ] as const) {
    const trigger = screen.getByRole("button", { name: menu });
    fireEvent.click(trigger);
    const commands = within(trigger.nextElementSibling as HTMLElement);
    expect(
      commands.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(labels);
    for (const label of labels) {
      expect(
        commands.getByRole("button", { name: label }).querySelector("svg"),
      ).toBeInTheDocument();
    }
  }
});

it("groups every Insert block type and inserts a subheading from its submenu", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  const trigger = screen.getByRole("button", { name: "Insert" });
  fireEvent.click(trigger);
  const commands = within(trigger.nextElementSibling as HTMLElement);
  const groups = commands.getAllByRole("button");
  expect(groups.map((button) => button.textContent)).toEqual([
    "Text & code",
    "Heading",
    "Lists",
    "Quotes",
    "Notes",
    "Layout",
    "Media & embeds",
  ]);

  const options: string[] = [];
  for (const group of groups) {
    expect(group.querySelector("svg")).toBeInTheDocument();
    fireEvent.mouseEnter(group);
    const submenu = commands.getByRole("group", { name: group.textContent! });
    for (const option of within(submenu).getAllByRole("button")) {
      expect(option.querySelector("svg")).toBeInTheDocument();
      options.push(option.textContent!);
    }
  }
  expect(options.sort()).toEqual(blockTypes.map(([, label]) => label).sort());

  const heading = commands.getByRole("button", {
    name: "Heading",
  });
  fireEvent.keyDown(heading, { key: "ArrowRight" });
  const headingMenu = within(commands.getByRole("group", { name: "Heading" }));
  await waitFor(() =>
    expect(headingMenu.getByRole("button", { name: "Heading" })).toHaveFocus(),
  );
  fireEvent.keyDown(headingMenu.getByRole("button", { name: "Heading" }), {
    key: "Escape",
  });
  expect(heading).toHaveFocus();
  expect(heading).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(heading);
  fireEvent.click(commands.getByRole("button", { name: "Subheading" }));
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Subheading" })).toHaveFocus(),
  );
});

it.each(["New", "Make a Copy"])(
  "opens the draft created by %s",
  async (command) => {
    const destination = "fd360d1d-4903-4d2a-9874-b1252c283c83";
    const send = vi.fn().mockResolvedValue(Response.json({ id: destination }));
    vi.stubGlobal("fetch", send);
    render(<Canvas post={{ ...postFixture, blocks: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: "File" }));
    fireEvent.click(screen.getByRole("button", { name: command }));
    await waitFor(() =>
      expect(openPosts).toHaveBeenCalledWith("/posts/" + destination),
    );
    const [url, request] = send.mock.calls[0];
    expect(url).toBe("/api/me/posts");
    expect(request.method).toBe("POST");
    expect(JSON.parse(request.body).copyFrom).toBe(
      command === "New" ? undefined : postFixture.id,
    );
    expect(request.headers["If-Match"]).toBe(
      command === "New" ? undefined : '"revision-1"',
    );
  },
);

it("requires confirmation before deleting the loaded revision", async () => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);
  render(<Canvas post={{ ...postFixture, blocks: [] }} />);
  fireEvent.click(screen.getByRole("button", { name: "File" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete post" }));
  const confirmation = screen.getByRole("dialog", {
    name: "Delete this post?",
  });
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Delete post" }),
  );
  await waitFor(() => expect(openPosts).toHaveBeenCalledWith("/"));
  expect(send).toHaveBeenCalledWith("/api/me/posts/" + postFixture.id, {
    method: "DELETE",
    headers: { "If-Match": '"revision-1"' },
  });
});

it("applies the archived revision and makes the canvas read-only", async () => {
  const post = { ...postFixture, blocks: [...postFixture.blocks] };
  const send = vi
    .fn()
    .mockResolvedValue(
      Response.json({ ...post, revision: 2, status: "archived" }),
    );
  vi.stubGlobal("fetch", send);
  render(<Canvas post={post} />);
  fireEvent.click(screen.getByRole("button", { name: "File" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  fireEvent.click(
    within(
      screen.getByRole("dialog", { name: "Archive this post?" }),
    ).getByRole("button", { name: "Archive" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveAttribute(
      "readonly",
    ),
  );
  expect(screen.getByRole("button", { name: "Restore draft" })).toBeEnabled();
  expect(send).toHaveBeenCalledWith(
    "/api/me/posts/" + postFixture.id + "/archive",
    {
      method: "POST",
      headers: { "If-Match": '"revision-1"' },
    },
  );
});

it("exports structured article content while omitting private notes", () => {
  const article = {
    ...postFixture,
    title: "Test article",
    blocks: [
      { id: "heading", type: "heading" as const, text: "Section" },
      {
        id: "body",
        type: "text" as const,
        text: "Bold text",
        richText: "<strong>Bold</strong> text",
      },
      {
        id: "table",
        type: "table" as const,
        rows: [
          ["A", "B"],
          ["1", "2"],
        ],
      },
      { id: "note", type: "private-note" as const, text: "Private" },
    ],
  };
  expect(articleText(article, true, window.location.origin)).toBe(
    "# Test article\n\n## Section\n\n**Bold** text\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n",
  );
  expect(articleText(article, false, window.location.origin)).toBe(
    "Test article\n\nSection\n\nBold text\n\nA\tB\n1\t2\n",
  );
});

it("shares the searchable icon picker between Add a box and slash replacement", () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  fireEvent.click(screen.getByRole("button", { name: "Add a box" }));
  const addPicker = within(
    screen.getByRole("listbox", { name: "Block types" }),
  );
  expect(addPicker.getAllByRole("option")).toHaveLength(17);
  fireEvent.click(addPicker.getByRole("option", { name: "Text" }));
  expect(screen.getAllByRole("textbox", { name: "Text" })).toHaveLength(2);
  fireEvent.change(screen.getAllByRole("textbox", { name: "Text" })[1], {
    target: { value: "/" },
  });
  const picker = screen.getByRole("listbox", { name: "Block types" });
  expect(within(picker).getAllByRole("option")).toHaveLength(17);
  expect(picker.querySelectorAll("button svg")).toHaveLength(17);
  expect(blockTypes).toHaveLength(17);
  const search = screen.getByRole("searchbox", { name: "Find a block" });
  fireEvent.change(search, { target: { value: "table" } });
  fireEvent.keyDown(search, { key: "Enter" });
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(9);
  fireEvent.click(screen.getByRole("button", { name: "Add row" }));
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(12);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getAllByRole("textbox", { name: /^Row / })).toHaveLength(9);
});

it("labels the slash palette, searches aliases, restores reference order and returns focus on Escape", () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  const field = screen.getByRole("textbox", { name: "Text" });
  fireEvent.change(field, { target: { value: "/" } });
  const panel = screen.getByRole("dialog", { name: "Insert block" });
  expect(panel).toHaveAttribute("aria-modal", "false");
  const search = within(panel).getByRole("searchbox", { name: "Find a block" });
  expect(search).toHaveFocus();
  for (const [query, label] of [
    [" EYEBROW ", "Kicker"],
    ["grid", "Table"],
    ["photo", "Image"],
  ]) {
    fireEvent.change(search, { target: { value: query } });
    expect(within(panel).getAllByRole("option")).toEqual([
      within(panel).getByRole("option", { name: label }),
    ]);
  }
  fireEvent.change(search, { target: { value: "" } });
  expect(
    within(panel)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual([
    "Text",
    "Heading",
    "Subheading",
    "Subtitle",
    "Kicker",
    "Bulleted list",
    "Numbered list",
    "Block quote",
    "Pull quote",
    "Code block",
    "Table",
    "Divider",
    "Private note",
    "TK reminder",
    "Image",
    "HTML embed",
    "URL embed",
  ]);
  expect(
    document.getElementById(search.getAttribute("aria-activedescendant")!),
  ).toHaveTextContent("Text");
  fireEvent.keyDown(search, { key: "Escape" });
  expect(panel).not.toBeInTheDocument();
  expect(field).toHaveFocus();
  expect(field).toHaveValue("");
});

it("cancels slash image insertion without adding history and replaces the empty paragraph only on confirmation", async () => {
  const assetId = "fd360d1d-4903-4d2a-9874-b1252c283c83";
  const upload = vi.fn().mockResolvedValue(Response.json({ id: assetId }));
  vi.stubGlobal("fetch", upload);
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { id: "before", type: "text", text: "Before" },
          { id: "blank", type: "text", text: "" },
          { id: "after", type: "text", text: "After" },
        ],
      }}
    />,
  );
  const field = screen.getAllByRole("textbox", { name: "Text" })[1];
  fireEvent.change(field, { target: { value: "/" } });
  fireEvent.click(screen.getByRole("option", { name: "Image" }));
  expect(screen.getByText("Upload or paste your image")).toBeInTheDocument();
  expect(upload).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Image file"), {
    target: {
      files: [new File(["image"], "example.png", { type: "image/png" })],
    },
  });
  expect(
    await screen.findByRole("button", { name: "Edit alt text" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edit alt text" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Alternative text" }), {
    target: { value: "A sample image" },
  });
  expect(screen.getByRole("img", { name: "A sample image" })).toHaveAttribute(
    "src",
    "/api/me/assets/" + assetId + "/content",
  );
  const blocks = screen.getByRole("main").querySelectorAll("[data-kind]");
  expect(
    Array.from(blocks, (block) => block.getAttribute("data-kind")),
  ).toEqual(["text", "image", "text"]);
  expect(
    upload.mock.calls.filter(([url]) => url === "/api/me/assets"),
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getAllByRole("textbox", { name: "Text" })[1]).toHaveValue("");
});

it.each([
  [
    "URL embed",
    "Website URL",
    "https://example.com/",
    "Embedded website",
    "src",
  ],
  [
    "HTML embed",
    "HTML source",
    "<p>Preview content</p>",
    "Embedded content",
    "srcdoc",
  ],
])(
  "inserts a configured %s only after confirmation",
  (kind, field, value, title, attribute) => {
    render(
      <Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />,
    );
    const paragraph = screen.getByRole("textbox", { name: "Text" });
    fireEvent.change(paragraph, { target: { value: "/" } });
    fireEvent.click(screen.getByRole("option", { name: kind }));
    const label = "Insert " + kind;
    const dialog = within(screen.getByRole("dialog", { name: label }));
    expect(paragraph).toBeInTheDocument();
    expect(screen.queryByTitle(title)).toBeNull();
    fireEvent.change(dialog.getByRole("textbox", { name: field }), {
      target: { value },
    });
    fireEvent.click(dialog.getByRole("button", { name: label }));
    expect(paragraph).not.toBeInTheDocument();
    expect(screen.getByTitle(title).getAttribute(attribute)).toContain(value);
  },
);

it.each([
  ["Block quote", "block-quote"],
  ["Pull quote", "pull-quote"],
] as const)(
  "replaces an empty slash paragraph with an editable %s immediately",
  async (label, kind) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: [
            ...postFixture.blocks,
            { id: "next", type: "text", text: "Next" },
          ],
        }}
      />,
    );
    fireEvent.change(screen.getAllByRole("textbox", { name: "Text" })[0], {
      target: { value: "/" },
    });
    fireEvent.click(screen.getByRole("option", { name: label }));
    const quote = screen.getByRole("textbox", { name: label });
    expect(quote.closest("[data-kind]")).toHaveAttribute("data-kind", kind);
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveValue("Next");
    await waitFor(() => expect(quote).toHaveFocus());
  },
);

it.each([
  ["a", "c", "before", ["b", "a", "c", "d"]],
  ["a", "c", "after", ["b", "c", "a", "d"]],
  ["d", "b", "before", ["a", "d", "b", "c"]],
  ["d", "b", "after", ["a", "b", "d", "c"]],
] as const)(
  "moves block %s to the marked side of block %s (%s)",
  (source, target, side, order) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: ["a", "b", "c", "d"].map((id) => ({
            id,
            type: "text",
            text: id,
          })),
        }}
      />,
    );
    const block = document.getElementById("block-" + target)!;
    vi.spyOn(block, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 100, 300, 100),
    );
    const dataTransfer = {
      types: ["application/x-zukx-block"],
      getData: () => source,
      files: [],
    };
    const drag = (event: string) =>
      fireEvent(
        block,
        Object.assign(
          new MouseEvent(event, {
            bubbles: true,
            cancelable: true,
            clientY: side === "before" ? 120 : 180,
          }),
          { dataTransfer },
        ),
      );
    drag("dragover");
    expect(block).toHaveAttribute("data-drop-side", side);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(block).not.toHaveAttribute("data-drop-side");
    drag("dragover");
    drag("drop");
    expect(block).not.toHaveAttribute("data-drop-side");
    expect(
      screen
        .getAllByRole<HTMLTextAreaElement>("textbox", { name: "Text" })
        .map((field) => field.value),
    ).toEqual(order);
  },
);

it("opens the flat style menu and changes the active block without losing its text", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ ...postFixture.blocks[0], text: "Keep this text" }],
      }}
    />,
  );
  fireEvent.focus(screen.getByRole("textbox", { name: "Text" }));
  const toolbar = within(
    screen.getByRole("group", { name: "Canvas controls" }),
  );
  const trigger = toolbar.getByRole("button", { name: "Block style" });
  expect(trigger).toHaveTextContent("Text");
  expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  expect(toolbar.queryByRole("button", { name: "Drop cap" })).toBeNull();
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const menu = within(screen.getByRole("menu", { name: "Block styles" }));
  expect(menu.getAllByRole("menuitem")).toHaveLength(12);
  const text = menu.getByRole("menuitem", { name: "Text" });
  const heading = menu.getByRole("menuitem", { name: "Heading" });
  expect(text).toHaveFocus();
  expect(heading.querySelector("svg")).toBeInTheDocument();
  fireEvent.keyDown(text, { key: "ArrowDown" });
  expect(heading).toHaveFocus();
  fireEvent.click(heading);
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(trigger).toHaveTextContent("Heading");
  const field = screen.getByRole("textbox", { name: "Heading" });
  expect(field).toHaveValue("Keep this text");
  await waitFor(() => expect(field).toHaveFocus());
});

it("opens the same picker from the gutter and end-of-document Add block actions", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { ...postFixture.blocks[0], text: "First" },
          { id: "last", type: "text", text: "Last" },
        ],
      }}
    />,
  );
  fireEvent.click(
    screen.getAllByRole("button", { name: "Insert box below" })[0],
  );
  fireEvent.click(screen.getByRole("option", { name: "Bulleted list" }));
  fireEvent.click(screen.getByRole("button", { name: "+ Add block" }));
  fireEvent.click(screen.getByRole("option", { name: "Private note" }));
  expect(
    within(screen.getByRole("main"))
      .getAllByRole("textbox")
      .map((field) => field.getAttribute("aria-label")),
  ).toEqual(["Post title", "Text", "Bulleted list", "Text", "Private note"]);
});

it("counts the title and table cells with the body and excludes author-only text and image alt text", () => {
  const post = {
    ...postFixture,
    title: "Post title",
    blocks: [
      { ...postFixture.blocks[0], text: "Two words" },
      { id: "private", type: "private-note" as const, text: "Author only" },
      { id: "reminder", type: "tk-reminder" as const, text: "Finish later" },
      {
        id: "table",
        type: "table" as const,
        rows: [["Column"], ["Two cells"]],
      },
      { id: "image", type: "image" as const, alt: "Image description" },
    ],
  };
  render(<Canvas post={post} />);
  expect(screen.getByText("7 words")).toBeInTheDocument();
  const block = screen.getByRole("textbox", { name: "Private note" });
  fireEvent.keyDown(block, { key: "ArrowUp", altKey: true });
  expect(
    screen
      .getAllByRole("textbox")
      .slice(0, 3)
      .map((field) => field.getAttribute("aria-label")),
  ).toEqual(["Post title", "Private note", "Text"]);
});

it("shows an editable toolbar title only above the sheet title's scroll boundary", () => {
  const { container } = render(
    <Canvas post={{ ...postFixture, title: "Original", blocks: [] }} />,
  );
  const sheetTitle = screen.getByRole("textbox", { name: "Post title" });
  const chrome = container.querySelector("header")!.parentElement!;
  vi.spyOn(chrome, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 150),
  );
  const position = vi
    .spyOn(sheetTitle, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 170, 600, 40));
  fireEvent.scroll(window);
  expect(
    screen.queryByRole("textbox", { name: "Toolbar post title" }),
  ).toBeNull();
  position.mockReturnValue(new DOMRect(0, 100, 600, 40));
  fireEvent.scroll(window);
  const toolbarTitle = screen.getByRole("textbox", {
    name: "Toolbar post title",
  });
  fireEvent.change(toolbarTitle, { target: { value: "Renamed article" } });
  expect(sheetTitle).toHaveValue("Renamed article");
  expect(screen.getByText("2 words")).toBeInTheDocument();
  position.mockReturnValue(new DOMRect(0, 170, 600, 40));
  fireEvent.scroll(window);
  expect(toolbarTitle).not.toBeInTheDocument();
});

it("persists workspace appearance across screens and previews the background choices", () => {
  const post = { ...postFixture, blocks: [...postFixture.blocks] };
  const { unmount } = render(<Canvas post={post} />);
  fireEvent.click(screen.getByLabelText("Appearance"));
  const popup = screen.getByRole("group", { name: "Appearance settings" });
  const choose = (name: string) =>
    fireEvent.click(within(popup).getByRole("radio", { name }));
  choose("Dark");
  choose("Blue");
  choose("Full width");
  choose("Grid");
  choose("Spacious");
  choose("Strong");
  expect(popup.querySelectorAll("[data-pattern]")).toHaveLength(3);
  const workspace = popup.closest("[data-zukx-surface]");
  expect(workspace).toHaveAttribute("data-spacing", "spacious");
  expect(workspace).toHaveAttribute("data-contrast", "strong");
  choose("Plain");
  expect(within(popup).getByRole("radio", { name: "Compact" })).toBeDisabled();
  choose("Grid");
  unmount();

  const dashboard = render(<PostsDashboard posts={[]} handle="writer" />);
  expect(dashboard.container.firstElementChild).toHaveAttribute(
    "data-theme",
    "dark",
  );
  expect(dashboard.container.firstElementChild).toHaveAttribute(
    "data-palette",
    "blue",
  );
  dashboard.unmount();
  render(<Canvas post={post} />);
  expect(screen.getByRole("main")).toHaveAttribute("data-width", "wide");
  const reopened = screen.getByRole("main").closest("[data-zukx-surface]");
  expect(reopened).toHaveAttribute("data-pattern", "grid");
  expect(reopened).toHaveAttribute("data-spacing", "spacious");
  expect(reopened).toHaveAttribute("data-contrast", "strong");
});

it("tracks standard and wide outline visibility separately and jumps to indented subheadings", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ id: "sub", type: "subheading", text: "Section details" }],
      }}
    />,
  );
  const toggle = screen.getByRole("button", { name: "Toggle outline" });
  const outline = () =>
    screen.queryByRole("complementary", { name: "Post outline" });
  expect(outline()).toBeInTheDocument();
  const rail = outline();
  expect(
    within(outline()!).getByRole("navigation", { name: "Post headings" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tools" }));
  fireEvent.click(screen.getByRole("button", { name: "Post outline" }));
  expect(outline()).toBeNull();
  expect(rail).toHaveAttribute("inert");
  expect(rail).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByRole("dialog", { name: "Outline" })).toBeNull();
  fireEvent.click(screen.getByLabelText("Appearance"));
  fireEvent.click(screen.getByRole("radio", { name: "Full width" }));
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  fireEvent.pointerDown(toggle);
  fireEvent.click(toggle);
  expect(outline()).toBe(rail);
  const jump = within(outline()!).getByRole("button", {
    name: "Section details",
  });
  expect(jump).toHaveAttribute("data-depth", "2");
  const field = screen.getByRole("textbox", { name: "Subheading" });
  const target = field.closest("[data-kind]")!;
  const scroll = vi.fn();
  Object.defineProperty(target, "scrollIntoView", { value: scroll });
  fireEvent.click(jump);
  expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "smooth" });
  expect(outline()).toBeNull();
  await waitFor(() => expect(field).toHaveFocus());
  fireEvent.click(screen.getByLabelText("Appearance"));
  fireEvent.click(screen.getByRole("radio", { name: "Standard" }));
  expect(toggle).toHaveAttribute("aria-pressed", "false");
});

it("keeps the original image on upload failure and uses the authorized route after replacement", async () => {
  const oldAsset = "fd360d1d-4903-4d2a-9874-b1252c283c83";
  const newAsset = "fd360d1d-4903-4d2a-9874-b1252c283c84";
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 422 }))
    .mockResolvedValueOnce(Response.json({ id: newAsset }));
  vi.stubGlobal("fetch", send);
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { id: "image", type: "image", alt: "A diagram", assetId: oldAsset },
        ],
      }}
    />,
  );
  const file = new File(["content"], "image.png", { type: "image/png" });
  const replace = screen.getByLabelText("Image file");
  fireEvent.change(replace, { target: { files: [file] } });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We couldn’t upload this image",
  );
  expect(screen.getByRole("img", { name: "A diagram" })).toHaveAttribute(
    "src",
    "/api/me/assets/" + oldAsset + "/content",
  );
  fireEvent.change(replace, { target: { files: [file] } });
  await waitFor(() =>
    expect(screen.getByRole("img", { name: "A diagram" })).toHaveAttribute(
      "src",
      "/api/me/assets/" + newAsset + "/content",
    ),
  );
  expect(send).toHaveBeenCalledWith(
    "/api/me/assets",
    expect.objectContaining({ method: "POST" }),
  );
});

it("formats selected text with the keyboard and can undo it", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ ...postFixture.blocks[0], text: "Bold words" }],
      }}
    />,
  );
  const field = screen.getByRole("textbox", {
    name: "Text",
  }) as HTMLTextAreaElement;
  fireEvent.focus(field);
  field.setSelectionRange(0, 4);
  fireEvent.keyDown(field, { key: "b", ctrlKey: true });
  fireEvent.blur(field);
  expect(screen.getByText("Bold").tagName).toBe("STRONG");
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(await screen.findByRole("textbox", { name: "Text" })).toHaveValue(
    "Bold words",
  );
});

it("opens quick formatting from a context click and Shift+F10 and resets size without removing bold", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          {
            ...postFixture.blocks[0],
            text: "Word tail",
            richText: "<strong><small>Word</small></strong> tail",
          },
        ],
      }}
    />,
  );
  fireEvent.focus(screen.getByText("Word").closest("[data-block-field]")!);
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  field.setSelectionRange(0, 4);
  fireEvent.contextMenu(field, { clientX: 50, clientY: 180 });
  const quick = within(screen.getByRole("group", { name: "Quick formatting" }));
  const sizes = quick.getByRole("combobox", { name: "Text size" });
  expect(
    within(sizes).getByRole("option", { name: "Small" }),
  ).toBeInTheDocument();
  expect(
    within(sizes).getByRole("option", { name: "Large" }),
  ).toBeInTheDocument();
  fireEvent.change(sizes, { target: { value: "normal" } });
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus(),
  );
  fireEvent.blur(screen.getByRole("textbox", { name: "Text" }));
  const word = screen.getByText("Word");
  expect(word.tagName).toBe("STRONG");
  expect(word.closest("small")).toBeNull();

  fireEvent.focus(word.closest("[data-block-field]")!);
  const renewed = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  renewed.setSelectionRange(0, 4);
  fireEvent.keyDown(renewed, { key: "F10", shiftKey: true });
  const keyboardPanel = screen.getByRole("group", { name: "Quick formatting" });
  fireEvent.keyDown(
    within(keyboardPanel).getByRole("button", { name: "Bold" }),
    { key: "Escape" },
  );
  expect(keyboardPanel).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus(),
  );
  const restored = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  expect(restored.selectionStart).toBe(0);
  expect(restored.selectionEnd).toBe(4);
});

it("inserts a link at the caret and edits its destination from within the link", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ ...postFixture.blocks[0], text: "Read today" }],
      }}
    />,
  );
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  fireEvent.focus(field);
  field.setSelectionRange(5, 5);
  fireEvent.keyDown(field, { key: "k", ctrlKey: true });
  const insert = within(screen.getByRole("dialog", { name: "Insert link" }));
  fireEvent.change(insert.getByRole("textbox", { name: "Link URL" }), {
    target: { value: "https://example.com/original" },
  });
  fireEvent.change(insert.getByRole("textbox", { name: "Display text" }), {
    target: { value: "the guide" },
  });
  fireEvent.click(insert.getByRole("button", { name: "Apply link" }));
  const linked = await waitFor(() => {
    const editing = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Text",
    });
    expect(editing).toHaveFocus();
    expect(editing.selectionStart).toBe(14);
    return editing;
  });
  expect(linked).toHaveValue("Read the guidetoday");
  linked.setSelectionRange(7, 7);
  fireEvent.keyDown(linked, { key: "k", ctrlKey: true });
  const edit = within(screen.getByRole("dialog", { name: "Edit link" }));
  const link = edit.getByRole("textbox", { name: "Link URL" });
  expect(link).toHaveValue("https://example.com/original");
  fireEvent.change(link, { target: { value: "https://example.com/updated" } });
  fireEvent.click(edit.getByRole("button", { name: "Apply link" }));
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus(),
  );
  const edited = screen.getByRole("textbox", { name: "Text" });
  fireEvent.change(edited, { target: { value: "Read the guidetoday." } });
  fireEvent.blur(edited);
  const anchor = screen.getByRole("link", { name: "the guide" });
  expect(anchor).toHaveAttribute("href", "https://example.com/updated");
});

it.each([
  ["Cmd", { metaKey: true }],
  ["Ctrl", { ctrlKey: true }],
])(
  "links highlighted text with %s+K, showing the text beside the URL",
  async (_, modifier) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: [{ ...postFixture.blocks[0], text: "Read the guide today" }],
        }}
      />,
    );
    const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Text",
    });
    fireEvent.focus(field);
    field.setSelectionRange(5, 14);
    fireEvent.keyDown(field, { key: "k", ...modifier });
    const dialog = within(screen.getByRole("dialog", { name: "Insert link" }));
    expect(dialog.getByRole("textbox", { name: "Display text" })).toHaveValue(
      "the guide",
    );
    const url = dialog.getByRole("textbox", { name: "Link URL" });
    expect(url).toHaveFocus();
    fireEvent.change(url, { target: { value: "https://example.com/guide" } });
    fireEvent.click(dialog.getByRole("button", { name: "Apply link" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus(),
    );
    const linked = screen.getByRole("textbox", { name: "Text" });
    expect(linked).toHaveValue("Read the guide today");
    fireEvent.blur(linked);
    expect(screen.getByRole("link", { name: "the guide" })).toHaveAttribute(
      "href",
      "https://example.com/guide",
    );
  },
);

it("changes a link's words from the dialog and keeps their styling", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          {
            ...postFixture.blocks[0],
            text: "Read the guide today",
            richText:
              'Read <a href="https://example.com/guide"><strong>the guide</strong></a> today',
          },
        ],
      }}
    />,
  );
  fireEvent.focus(screen.getByText("the guide").closest("[data-block-field]")!);
  const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  field.setSelectionRange(7, 7);
  fireEvent.keyDown(field, { key: "k", ctrlKey: true });
  const dialog = within(screen.getByRole("dialog", { name: "Edit link" }));
  const words = dialog.getByRole("textbox", { name: "Display text" });
  expect(words).toHaveValue("the guide");
  fireEvent.change(words, { target: { value: "this handbook" } });
  fireEvent.click(dialog.getByRole("button", { name: "Apply link" }));
  await waitFor(() =>
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus(),
  );
  const edited = screen.getByRole("textbox", { name: "Text" });
  expect(edited).toHaveValue("Read this handbook today");
  fireEvent.blur(edited);
  const anchor = screen.getByRole("link", { name: "this handbook" });
  expect(anchor).toHaveAttribute("href", "https://example.com/guide");
  expect(anchor.querySelector("strong")).toHaveTextContent("this handbook");
});

it("groups the format row, cycles a single alignment icon and toggles both list styles", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ ...postFixture.blocks[0], text: "Item" }],
      }}
    />,
  );
  const toolbar = within(
    screen.getByRole("group", { name: "Canvas controls" }),
  );
  expect(
    toolbar
      .getAllByRole("group")
      .map((group) => group.getAttribute("aria-label")),
  ).toEqual([
    "History",
    "Block style",
    "Inline formatting",
    "Alignment, lists and size",
  ]);
  expect(
    toolbar
      .getByRole("button", { name: "Add a box" })
      .closest('[aria-label="History"]'),
  ).toBeNull();
  expect(toolbar.queryByRole("button", { name: "Outline" })).toBeNull();
  fireEvent.focus(screen.getByRole("textbox", { name: "Text" }));
  for (const [from, to] of [
    ["left", "center"],
    ["center", "right"],
    ["right", "left"],
  ]) {
    fireEvent.click(
      toolbar.getByRole("button", { name: new RegExp("Alignment: " + from) }),
    );
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveStyle({
      textAlign: to,
    });
  }
  fireEvent.click(toolbar.getByRole("button", { name: "Bulleted list" }));
  expect(screen.getByRole("textbox", { name: "Bulleted list" })).toHaveValue(
    "Item",
  );
  fireEvent.click(toolbar.getByRole("button", { name: "Numbered list" }));
  expect(screen.getByRole("textbox", { name: "Numbered list" })).toHaveValue(
    "Item",
  );
  fireEvent.click(toolbar.getByRole("button", { name: "Numbered list" }));
  expect(screen.getByRole("textbox", { name: "Text" })).toHaveValue("Item");
});

it("splits a formatted block at the selection and rejoins at the original boundary", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          {
            id: "rich",
            type: "heading",
            text: "Before / after",
            richText: "<strong>Before / after</strong>",
          },
        ],
      }}
    />,
  );
  const sheet = within(screen.getByRole("main"));
  fireEvent.focus(sheet.getByText("Before / after").parentElement!);
  const heading = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Heading",
  });
  heading.setSelectionRange(6, 9);
  fireEvent.keyDown(heading, { key: "Enter" });
  const tail = await waitFor(() => {
    const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Text",
    });
    expect(field).toHaveFocus();
    return field;
  });
  expect(tail).toHaveValue("after");
  expect(tail.selectionStart).toBe(0);
  expect(sheet.getByText("Before").tagName).toBe("STRONG");
  fireEvent.keyDown(tail, { key: "Backspace" });
  await waitFor(() => {
    const joined = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Heading",
    });
    expect(joined).toHaveFocus();
    expect(joined).toHaveValue("Beforeafter");
    expect(joined.selectionStart).toBe(6);
  });
  expect(screen.queryByRole("textbox", { name: "Text" })).toBeNull();
});

it.each([
  ["heading", "Heading", "Backspace"],
  ["code", "Code block", "Backspace"],
  ["block-quote", "Block quote", "Delete"],
] as const)(
  "deletes an empty %s block and moves the caret to the end of the one above",
  async (type, label, key) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: [
            { id: "above", type: "text", text: "First. Last sentence." },
            { id: "empty", type, text: "" },
          ],
        }}
      />,
    );
    const empty = screen.getByRole("textbox", { name: label });
    fireEvent.focus(empty);
    fireEvent.keyDown(empty, { key });
    expect(screen.queryByRole("textbox", { name: label })).toBeNull();
    await waitFor(() => {
      const above = screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Text",
      });
      expect(above).toHaveFocus();
      expect(above.selectionStart).toBe("First. Last sentence.".length);
    });
  },
);

it("deletes an empty first block and moves to the start of the next", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          { id: "empty", type: "heading", text: "" },
          { id: "below", type: "text", text: "Body" },
        ],
      }}
    />,
  );
  const empty = screen.getByRole("textbox", { name: "Heading" });
  fireEvent.focus(empty);
  fireEvent.keyDown(empty, { key: "Backspace" });
  expect(screen.queryByRole("textbox", { name: "Heading" })).toBeNull();
  await waitFor(() => {
    const below = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "Text",
    });
    expect(below).toHaveFocus();
    expect(below.selectionStart).toBe(0);
  });
});

it("keeps the only block when Backspace or Delete is pressed in it", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ id: "only", type: "code", text: "" }],
      }}
    />,
  );
  const only = screen.getByRole("textbox", { name: "Code block" });
  fireEvent.focus(only);
  fireEvent.keyDown(only, { key: "Backspace" });
  fireEvent.keyDown(only, { key: "Delete" });
  expect(screen.getByRole("textbox", { name: "Code block" })).toBe(only);
});

it("continues a numbered list on Enter and leaves it from an empty item", async () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ id: "one", type: "numbered-list", text: "First" }],
      }}
    />,
  );
  const first = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Numbered list",
  });
  fireEvent.focus(first);
  first.setSelectionRange(5, 5);
  fireEvent.keyDown(first, { key: "Enter" });
  const second = await waitFor(() => {
    const items = screen.getAllByRole<HTMLTextAreaElement>("textbox", {
      name: "Numbered list",
    });
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveFocus();
    return items[1];
  });
  expect(second).toHaveValue("");
  fireEvent.keyDown(second, { key: "Enter" });
  await waitFor(() => {
    expect(
      screen.getAllByRole("textbox", { name: "Numbered list" }),
    ).toHaveLength(1);
    expect(screen.getByRole("textbox", { name: "Text" })).toHaveFocus();
  });
});

it.each(["numbered-list", "bulleted-list"] as const)(
  "turns a %s item into text on Backspace at its start, then follows text rules",
  async (type) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: [
            { id: "above", type, text: "Above" },
            { id: "item", type, text: "Item" },
          ],
        }}
      />,
    );
    const label = type === "numbered-list" ? "Numbered list" : "Bulleted list";
    const item = screen.getAllByRole<HTMLTextAreaElement>("textbox", {
      name: label,
    })[1];
    fireEvent.focus(item);
    item.setSelectionRange(0, 0);
    fireEvent.keyDown(item, { key: "Backspace" });
    const text = await waitFor(() => {
      const field = screen.getByRole<HTMLTextAreaElement>("textbox", {
        name: "Text",
      });
      expect(field).toHaveValue("Item");
      return field;
    });
    text.setSelectionRange(0, 0);
    fireEvent.keyDown(text, { key: "Backspace" });
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: label })).toHaveValue(
        "AboveItem",
      ),
    );
  },
);

it("hands title focus to the body, clears the active block on return, and converts typed prefixes", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  const title = screen.getByRole("textbox", { name: "Post title" });
  expect(title.tagName).toBe("TEXTAREA");
  fireEvent.keyDown(title, { key: "Enter" });
  const body = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Text",
  });
  await waitFor(() => expect(body).toHaveFocus());
  expect(body.closest("[data-active]")).toHaveAttribute("data-active", "true");
  fireEvent.focus(title);
  expect(body.closest("[data-active]")).toHaveAttribute("data-active", "false");
  fireEvent.change(body, { target: { value: "##" } });
  fireEvent.input(body, {
    target: { value: "## " },
    inputType: "insertText",
    data: " ",
  });
  const subheading = screen.getByRole("textbox", { name: "Subheading" });
  expect(subheading).toHaveValue("");
  await waitFor(() => expect(subheading).toHaveFocus());
  const grip = screen.getByRole("button", { name: "Block actions" });
  expect(grip).toHaveAttribute("draggable", "true");
  const sheet = within(screen.getByRole("main"));
  expect(sheet.queryByRole("button", { name: "Delete block" })).toBeNull();
  fireEvent.click(grip);
  expect(sheet.getByRole("button", { name: "Delete block" })).toBeVisible();
  fireEvent.keyDown(grip, { key: "Escape" });
  expect(grip).toHaveAttribute("aria-expanded", "false");
});

it("groups typing in the same field until the 850 ms idle window expires", () => {
  const clock = vi.spyOn(Date, "now");
  try {
    render(
      <Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />,
    );
    const body = screen.getByRole("textbox", { name: "Text" });
    const original = (body as HTMLTextAreaElement).value;
    clock.mockReturnValue(1000);
    fireEvent.change(body, { target: { value: "a" } });
    clock.mockReturnValue(1850);
    fireEvent.change(body, { target: { value: "ab" } });
    clock.mockReturnValue(2701);
    fireEvent.change(body, { target: { value: "abc" } });
    const undo = screen.getByRole("button", { name: "Undo" });
    fireEvent.click(undo);
    expect(body).toHaveValue("ab");
    fireEvent.click(undo);
    expect(body).toHaveValue(original);
  } finally {
    clock.mockRestore();
  }
});

it("creates the first body block from the title and lets textareas insert native newlines", async () => {
  render(<Canvas post={{ ...postFixture, blocks: [] }} />);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Post title" }), {
    key: "Enter",
  });
  const body = screen.getByRole("textbox", { name: "Text" });
  await waitFor(() => expect(body).toHaveFocus());
  expect(fireEvent.keyDown(body, { key: "Enter", shiftKey: true })).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Block actions" }));
  fireEvent.click(screen.getByRole("button", { name: "Change Text type" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Code block" }));
  const code = screen.getByRole("textbox", { name: "Code block" });
  expect(fireEvent.keyDown(code, { key: "Enter" })).toBe(true);
  expect(screen.getAllByRole("textbox")).toHaveLength(2);
});

it.each([
  ["", "plain", "plain"],
  ["<p><u>marked</u></p>", "marked", "<u>marked</u>"],
])(
  "retains surrounding inline marks during paste (%s)",
  (html, plain, markup) => {
    render(
      <Canvas
        post={{
          ...postFixture,
          blocks: [
            {
              id: "formatted",
              type: "text",
              text: "Left middle right",
              richText: "<strong>Left</strong> middle <em>right</em>",
            },
          ],
        }}
      />,
    );
    fireEvent.focus(screen.getByText("Left"));
    const field = screen.getByRole("textbox", {
      name: "Text",
    }) as HTMLTextAreaElement;
    field.setSelectionRange(5, 11);
    fireEvent.paste(field, {
      clipboardData: {
        files: [],
        getData: (type: string) => (type === "text/html" ? html : plain),
      },
    });
    expect(field).toHaveValue("Left " + plain + " right");
    fireEvent.blur(field);
    expect(screen.getByText("Left").parentElement?.innerHTML).toBe(
      "<strong>Left</strong> " + markup + " <em>right</em>",
    );
  },
);

it("returns focus to the File trigger after closing the PDF print preview", async () => {
  vi.spyOn(window, "print").mockImplementation(() => {});
  render(<Canvas post={{ ...postFixture, blocks: [...postFixture.blocks] }} />);
  const opener = screen.getByRole("button", { name: "File" });
  fireEvent.click(opener);
  fireEvent.mouseEnter(screen.getByRole("button", { name: "Download" }));
  const pdf = screen.getByRole("button", { name: "PDF" });
  pdf.focus();
  fireEvent.click(pdf);
  const dialog = await screen.findByRole("dialog", { name: "Reader preview" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(opener).toHaveFocus();
});

it("renders bold and italic formatting immediately inside the active block on Cmd+B / Cmd+I", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [{ id: "live-1", type: "text", text: "Hello world" }],
      }}
    />,
  );
  const field = screen.getByRole("textbox", {
    name: "Text",
  }) as HTMLTextAreaElement;
  fireEvent.focus(field);
  field.setSelectionRange(6, 11);
  fireEvent.keyDown(field, { key: "b", metaKey: true });

  expect(field).toHaveAttribute("data-rich", "true");
  const blockEl = document.getElementById("block-live-1");
  expect(blockEl?.querySelector("strong")?.textContent).toBe("world");

  field.setSelectionRange(0, 5);
  fireEvent.keyDown(field, { key: "i", metaKey: true });
  expect(blockEl?.querySelector("em")?.textContent).toBe("Hello");
});

it("does not leak richPreview DOM nodes into proseStack across blur and refocus", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          {
            id: "leak-1",
            type: "text",
            text: "Hello world",
            richText: "Hello <strong>world</strong>",
          },
        ],
      }}
    />,
  );
  const blockEl = document.getElementById("block-leak-1")!;
  const preview = blockEl.querySelector("[data-block-field]") as HTMLElement;
  expect(preview.tagName).toBe("DIV");

  fireEvent.focus(preview);
  const field = within(blockEl).getByRole("textbox", { name: "Text" });
  expect(field.parentElement?.childNodes.length).toBe(2);

  fireEvent.blur(field);
  const previewAgain = blockEl.querySelector(
    "[data-block-field]",
  ) as HTMLElement;
  fireEvent.focus(previewAgain);

  const fieldAgain = within(blockEl).getByRole("textbox", { name: "Text" });
  expect(fieldAgain.parentElement?.childNodes.length).toBe(2);
  expect(
    Array.from(fieldAgain.parentElement?.children ?? []).map(
      (el) => el.tagName,
    ),
  ).toEqual(["DIV", "TEXTAREA"]);
});

it("marks toolbar and QuickFormat buttons pressed for active formatting and converts WhatsApp inline shortcuts", () => {
  render(
    <Canvas
      post={{
        ...postFixture,
        blocks: [
          {
            id: "wa-1",
            type: "text",
            text: "Hello world",
            richText: "Hello <strong>world</strong>",
          },
        ],
      }}
    />,
  );
  const blockEl = document.getElementById("block-wa-1")!;
  fireEvent.focus(blockEl.querySelector("[data-block-field]")!);
  const field = within(blockEl).getByRole("textbox", {
    name: "Text",
  }) as HTMLTextAreaElement;
  field.setSelectionRange(6, 11);
  fireEvent.select(field);

  const toolbar = screen.getByRole("group", { name: "Canvas controls" });
  expect(within(toolbar).getByRole("button", { name: "Bold" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    within(toolbar).getByRole("button", { name: "Italic" }),
  ).toHaveAttribute("aria-pressed", "false");

  fireEvent.contextMenu(field, { clientX: 120, clientY: 120 });
  const quick = screen.getByRole("group", { name: "Quick formatting" });
  expect(within(quick).getByRole("button", { name: "Bold" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  fireEvent.focus(blockEl.querySelector("[data-block-field]")!);
  const field2 = within(blockEl).getByRole("textbox", {
    name: "Text",
  }) as HTMLTextAreaElement;
  fireEvent.change(field2, {
    target: { value: "Hello world *wow*" },
  });
  expect(blockEl.querySelectorAll("strong")[1]?.textContent).toBe("wow");
  expect(field2.value).toBe("Hello world wow");
});
