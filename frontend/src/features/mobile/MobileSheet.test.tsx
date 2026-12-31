import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileSheet } from "./MobileSheet";
import { useApp } from "../../stores/appStore";

vi.mock("../../components/layout/StudyPanel", () => ({ StudyPanel: () => <p>Letra de prueba</p> }));
vi.mock("../../components/layout/QueuePanel", () => ({ QueuePanel: () => <p>Cola de prueba</p> }));
vi.mock("../../components/layout/AboutPanel", () => ({ AboutPanel: () => <p>Acerca de prueba</p> }));

afterEach(() => cleanup());

describe("MobileSheet", () => {
  it("renders the active sheet and closes from its button", () => {
    const closePanel = vi.fn();
    useApp.setState({ panelOpen: true, sidePanel: "lyrics", closePanel } as never);
    render(<MobileSheet />);
    expect(screen.getByRole("dialog", { name: "Letra" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar panel" }));
    expect(closePanel).toHaveBeenCalled();
  });

  it("renders nothing when closed", () => {
    useApp.setState({ panelOpen: false } as never);
    const { container } = render(<MobileSheet />);
    expect(container).toBeEmptyDOMElement();
  });
});
