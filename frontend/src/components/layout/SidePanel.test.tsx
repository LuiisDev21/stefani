import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { installMemoryStorage } from "../../test/memoryStorage";
import { SIDE_PANEL_WIDTH_KEY, SidePanel } from "./SidePanel";

beforeEach(() => {
  installMemoryStorage();
});

describe("SidePanel shared resize", () => {
  it("resizes from the keyboard, persists and reuses the width on another tab", async () => {
    const user = userEvent.setup();
    const first = render(
      <SidePanel label="Letra" resizeLabel="Cambiar el ancho del panel de letras">
        Letras
      </SidePanel>,
    );
    const separator = screen.getByRole("separator", { name: "Cambiar el ancho del panel de letras" });
    expect(separator).toHaveAttribute("aria-valuenow", "400");

    separator.focus();
    await user.keyboard("{ArrowLeft}");
    expect(separator).toHaveAttribute("aria-valuenow", "424");
    expect(window.localStorage.getItem(SIDE_PANEL_WIDTH_KEY)).toBe("424");

    first.unmount();
    render(
      <SidePanel label="Cola" resizeLabel="Cambiar el ancho del panel de la cola">
        Cola
      </SidePanel>,
    );
    const queueSeparator = screen.getByRole("separator", { name: "Cambiar el ancho del panel de la cola" });
    expect(queueSeparator).toHaveAttribute("aria-valuenow", "424");

    await user.dblClick(queueSeparator);
    expect(queueSeparator).toHaveAttribute("aria-valuenow", "400");
  });

  it("clamps the width at the shared limits", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SidePanel label="About" resizeLabel="Cambiar el ancho del panel de información">
        Acerca
      </SidePanel>,
    );
    const separator = screen.getByRole("separator", { name: "Cambiar el ancho del panel de información" });
    separator.focus();
    for (let i = 0; i < 40; i += 1) await user.keyboard("{ArrowLeft}");
    expect(separator).toHaveAttribute("aria-valuenow", "1100");
    rerender(
      <SidePanel label="About" resizeLabel="Cambiar el ancho del panel de información">
        Acerca
      </SidePanel>,
    );
    for (let i = 0; i < 40; i += 1) await user.keyboard("{ArrowRight}");
    expect(separator).toHaveAttribute("aria-valuenow", "320");
  });
});
