// @vitest-environment jsdom
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProfileAvatar } from "@/features/engagement/components/ProfileAvatar";
import {
  DEFAULT_AVATARS,
  defaultAvatarSrc,
} from "@/features/engagement/default-avatars";

const asset = "0b1d7a52-2a4c-4f48-9a8d-6f6f6f6f6f6f";

function avatar(props: { assetId?: string; seed?: number }) {
  return render(
    <ProfileAvatar
      className="x"
      name="Mira Writer"
      tone={2}
      size={36}
      {...props}
    />,
  );
}

it("shows the uploaded picture when there is one, even if a seed is also given", () => {
  const { container } = avatar({ assetId: asset, seed: 7 });
  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    expect.stringMatching(new RegExp(`/media/${asset}$`)),
  );
});

it("shows a bundled illustration for a seed, the same one every time", () => {
  const first = avatar({ seed: 12345 }).container.querySelector("img");
  const again = avatar({ seed: 12345 }).container.querySelector("img");
  expect(first?.getAttribute("src")).toMatch(/\/avatars\/.+\.png$/);
  expect(again?.getAttribute("src")).toBe(first?.getAttribute("src"));
});

it("shows tinted initials when there is neither a picture nor a seed", () => {
  const { container } = avatar({});
  expect(container.querySelector("img")).toBeNull();
  expect(container).toHaveTextContent("MW");
});

it("falls back to initials when the illustration fails to load", () => {
  const { container } = avatar({ seed: 3 });
  fireEvent.error(container.querySelector("img")!);
  expect(container.querySelector("img")).toBeNull();
  expect(container).toHaveTextContent("MW");
});

it("maps any seed, including large and negative ones, onto the list", () => {
  for (const seed of [0, 1, 59, 60, 2_147_483_647, -5]) {
    expect(defaultAvatarSrc(seed)).toMatch(/^\/avatars\/[a-z]+-\d+\.png$/);
  }
});

it("only lists illustrations that exist in /public/avatars", () => {
  expect(DEFAULT_AVATARS.length).toBeGreaterThan(20);
  for (const name of DEFAULT_AVATARS) {
    expect(
      existsSync(join(process.cwd(), "public/avatars", `${name}.png`)),
    ).toBe(true);
  }
});
