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
    expect(translateLyrics).toHaveBeenCalledWith("t1", "es", ["unison", "google", "chrome"]);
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

  it("discards the in-memory answer and asks again when target or providers change", async () => {
    translateLyrics.mockImplementation(
      (trackId: string, target: string, providers: string[]) =>
        Promise.resolve({
          trackId,
          target,
          lines: { "l-1": `${target}:${providers.join(">")}` },
          source: "machine",
          notice: "",
        }),
    );
    const { result, rerender } = renderHook(
      ({ target, providers }: { target: string; providers: string[] }) =>
        useMachineTranslations("t4", true, false, target as never, providers as never),
      {
        initialProps: {
          target: "es",
          providers: ["unison", "google", "chrome"],
        },
      },
    );
    await waitFor(() =>
      expect(result.current.translations).toEqual({ "l-1": "es:unison>google>chrome" }),
    );

    rerender({ target: "fr", providers: ["google", "chrome", "unison"] });
    await waitFor(() =>
      expect(result.current.translations).toEqual({ "l-1": "fr:google>chrome>unison" }),
    );
    expect(translateLyrics).toHaveBeenLastCalledWith("t4", "fr", ["google", "chrome", "unison"]);

    // Going back to Spanish must request it again: the old answer was discarded.
    rerender({ target: "es", providers: ["unison", "google", "chrome"] });
    await waitFor(() => {
      expect(translateLyrics).toHaveBeenCalledTimes(3);
      expect(result.current.translations).toEqual({ "l-1": "es:unison>google>chrome" });
    });
  });
});
