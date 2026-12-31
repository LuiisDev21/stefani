import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileTabBar } from "./MobileTabBar";
import { resetHapticThrottle } from "../../lib/haptics";
import { useApp } from "../../stores/appStore";

afterEach(() => {
  cleanup();
  delete (window as unknown as { wails?: unknown }).wails;
});

describe("mobile haptics", () => {
  it("requests selection feedback when changing tabs and is silent without a bridge", () => {
    const stefaniHaptic = vi.fn();
    (window as unknown as { wails: { stefaniHaptic: typeof stefaniHaptic } }).wails = { stefaniHaptic };
    resetHapticThrottle();
    useApp.setState({ go: vi.fn() } as never);
    render(<MobileTabBar active="home" onSelect={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(stefaniHaptic).toHaveBeenCalledWith("selection");
    delete (window as unknown as { wails?: unknown }).wails;
    resetHapticThrottle();
    fireEvent.click(screen.getByRole("button", { name: "Listas" }));
    expect(stefaniHaptic).toHaveBeenCalledTimes(1);
  });
});
