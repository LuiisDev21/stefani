import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const translateLyrics = vi.hoisted(() => vi.fn());
vi.mock("./api", () => ({ api: { translateLyrics } }));

import { resetMachineTranslationsForTests, useMachineTranslations } from "./useMachineTranslations";

beforeEach(() => {
  translateLyrics.mockReset();
  resetMachineTranslationsForTests();
});

describe("useMachineTranslations", () => {
  it("asks once and shares the answer between the lyric panel and the immersive view", async () => {
    translateLyrics.mockResolvedValue({
      trackId: "t1",
      target: "es",
      lines: { "l-1": "Hola" },
      source: "machine",
      notice: "",
    });

    const panel = renderHook(() => useMachineTranslations("t1", true, false));
    const immersive = renderHook(() => useMachineTranslations("t1", true, false));

    await waitFor(() => expect(panel.result.current.translations).toEqual({ "l-1": "Hola" }));
    await waitFor(() => expect(immersive.result.current.translations).toEqual({ "l-1": "Hola" }));
    expect(translateLyrics).toHaveBeenCalledTimes(1);
  });

  it("does not ask while translation is hidden or AI annotations exist", () => {
    const hidden = renderHook(() => useMachineTranslations("t2", false, false));
    const withAI = renderHook(() => useMachineTranslations("t2", true, true));

    expect(hidden.result.current.translations).toEqual({});
    expect(hidden.result.current.notice).toBe("");
    expect(withAI.result.current.translations).toEqual({});
    expect(translateLyrics).not.toHaveBeenCalled();
  });

  it("reports the notice and stays empty when the service fails", async () => {
    translateLyrics.mockResolvedValue({
      trackId: "t3",
      target: "es",
      lines: {},
      source: "machine",
      notice: "No se pudo traducir la letra.",
    });
    const { result } = renderHook(() => useMachineTranslations("t3", true, false));
    await waitFor(() => expect(result.current.notice).toBe("No se pudo traducir la letra."));
    expect(result.current.translations).toEqual({});
  });
});
