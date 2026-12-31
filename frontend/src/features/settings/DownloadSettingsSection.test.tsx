import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadSettings = vi.hoisted(() => vi.fn());
const pickFolder = vi.hoisted(() => vi.fn());
const saveSettings = vi.hoisted(() => vi.fn());

vi.mock("../../stores/downloadStore", () => {
  const state = {
    settings: { folder: "C:/A", defaultFolder: "C:/B", canChoose: true },
    error: "",
    loadSettings,
    pickFolder,
    saveSettings,
  };
  return { useDownloadStore: (selector: (value: typeof state) => unknown) => selector(state) };
});

import { DownloadSettingsSection } from "./DownloadSettingsSection";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("DownloadSettingsSection", () => {
  it("shows the current folder and opens the folder picker", () => {
    render(<DownloadSettingsSection />);
    expect(screen.getByText("C:/A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Elegir carpeta/ }));
    expect(pickFolder).toHaveBeenCalled();
  });

  it("restores the default folder", () => {
    render(<DownloadSettingsSection />);
    fireEvent.click(screen.getByRole("button", { name: /Usar carpeta por defecto/ }));
    expect(saveSettings).toHaveBeenCalledWith("");
  });
});
