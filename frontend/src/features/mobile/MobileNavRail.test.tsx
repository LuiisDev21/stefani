import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileNavRail } from "./MobileNavRail";
import { useApp } from "../../stores/appStore";

afterEach(() => cleanup());

describe("MobileNavRail", () => {
  it("exposes the five destinations with active state and touch targets", () => {
    const onSelect = vi.fn();
    render(<MobileNavRail active="home" onSelect={onSelect} />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(nav).toBeInTheDocument();
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
    for (const button of buttons) expect(button).toHaveAttribute("data-min-target", "48");
    expect(screen.getByRole("button", { name: "Buscar" })).toHaveAttribute("title", "Buscar");
  });

  it("navigates and reports the selected tab", () => {
    const go = vi.fn();
    useApp.setState({ go } as never);
    const onSelect = vi.fn();
    render(<MobileNavRail active="home" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Listas" }));
    expect(go).toHaveBeenCalledWith("playlists");
    expect(onSelect).toHaveBeenCalledWith("playlists");
  });
});
