// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Home from "@/app/page";

it("renders the application entry point", () => {
  render(<Home />);

  expect(screen.getByRole("main")).toHaveTextContent("ZUKX");
});
