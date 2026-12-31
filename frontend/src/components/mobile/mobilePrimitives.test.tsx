import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MobileAction, MobileIconAction, MobileListRow, MobilePill, MobileProgress, MobileSurface } from "./index";

describe("mobile primitives", () => {
  it("renders token-driven surfaces", () => {
    render(<MobileSurface variant="card" selected>Contenido</MobileSurface>);
    const surface = screen.getByText("Contenido");
    expect(surface.className).toContain("m-surface-card");
    expect(surface).toHaveAttribute("data-selected", "true");
  });

  it("marks actions with the 48px touch target and loading state", () => {
    render(<MobileAction loading onClick={() => undefined}>Guardar</MobileAction>);
    const button = screen.getByRole("button", { name: "Guardar" });
    expect(button).toHaveAttribute("data-min-target", "48");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("data-loading", "true");
  });

  it("requires an accessible label on icon actions", () => {
    render(<MobileIconAction label="Cerrar">×</MobileIconAction>);
    expect(screen.getByRole("button", { name: "Cerrar" })).toHaveAttribute("data-min-target", "48");
  });

  it("exposes pressed state on pills", () => {
    render(<MobilePill active>Descargas</MobilePill>);
    expect(screen.getByRole("button", { name: "Descargas" })).toHaveAttribute("aria-pressed", "true");
  });

  it("renders rows and progress with accessible semantics", () => {
    const onClick = vi.fn();
    render(
      <>
        <MobileListRow title="Green Hills" subtitle="Ten Towers" onClick={onClick} selected />
        <MobileProgress value={42} max={100} label="Progreso" />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Green Hills/ }));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByRole("progressbar", { name: "Progreso" })).toHaveAttribute("aria-valuenow", "42");
  });
});
