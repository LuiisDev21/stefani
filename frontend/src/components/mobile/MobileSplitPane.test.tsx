import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MobileSplitPane } from "./MobileSplitPane";

describe("MobileSplitPane", () => {
  it("renders primary and secondary slots with an accessible label", () => {
    render(
      <MobileSplitPane
        primary={<p>Lista</p>}
        secondary={<p>Cola</p>}
        secondaryLabel="Cola actual"
      />,
    );
    expect(screen.getByText("Lista")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Cola actual" })).toHaveTextContent("Cola");
  });
});
