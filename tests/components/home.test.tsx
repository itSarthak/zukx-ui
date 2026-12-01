// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import LoginPage from "@/app/login/page";

it("renders the application entry point with an inaccessible honeypot trap", () => {
  const { container } = render(<LoginPage />);

  expect(screen.getByRole("main")).toHaveTextContent("ZUKX");
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(screen.queryByRole("textbox")).toBeNull();

  const trapLink = container.querySelector('a[href="/api/client-verify"]');
  expect(trapLink).not.toBeNull();
  expect(trapLink).toHaveAttribute("tabindex", "-1");
  expect(trapLink?.closest('[aria-hidden="true"]')).not.toBeNull();

  const trapInput = container.querySelector('input[name="company_website"]');
  expect(trapInput).not.toBeNull();
  expect(trapInput).toHaveAttribute("tabindex", "-1");
  expect(trapInput).toHaveAttribute("autocomplete", "off");
});
