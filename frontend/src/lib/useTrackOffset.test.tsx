import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";
import { MAX_TRACK_OFFSET_MS, useTrackOffset } from "./useTrackOffset";

vi.mock("./api", () => ({
  api: {
    trackOffset: vi.fn(),
    saveTrackOffset: vi.fn(),
  },
}));

const trackOffset = vi.mocked(api.trackOffset);
const saveTrackOffset = vi.mocked(api.saveTrackOffset);

beforeEach(() => {
  vi.clearAllMocks();
  trackOffset.mockResolvedValue(0);
  saveTrackOffset.mockResolvedValue(undefined);
});

describe("useTrackOffset", () => {
  it("loads the offset saved for the track", async () => {
    trackOffset.mockResolvedValue(450);
    const { result } = renderHook(() => useTrackOffset("t1"));

    await waitFor(() => expect(result.current.offsetMs).toBe(450));
    expect(trackOffset).toHaveBeenCalledWith("t1");
  });

  it("stays at zero and saves nothing without a track", () => {
    const { result } = renderHook(() => useTrackOffset(undefined));
    expect(result.current.offsetMs).toBe(0);

    act(() => result.current.change(100));
    expect(saveTrackOffset).not.toHaveBeenCalled();
  });

  it("saves every correction for the current track", async () => {
    const { result } = renderHook(() => useTrackOffset("t1"));
    await waitFor(() => expect(trackOffset).toHaveBeenCalled());

    act(() => result.current.change(-200));
    expect(result.current.offsetMs).toBe(-200);
    expect(saveTrackOffset).toHaveBeenCalledWith("t1", -200);
  });

  it("clamps to the range the panel offers", async () => {
    const { result } = renderHook(() => useTrackOffset("t1"));
    await waitFor(() => expect(trackOffset).toHaveBeenCalled());

    act(() => result.current.change(MAX_TRACK_OFFSET_MS + 500));
    expect(result.current.offsetMs).toBe(MAX_TRACK_OFFSET_MS);
    expect(saveTrackOffset).toHaveBeenCalledWith("t1", MAX_TRACK_OFFSET_MS);

    act(() => result.current.change(-MAX_TRACK_OFFSET_MS - 500));
    expect(result.current.offsetMs).toBe(-MAX_TRACK_OFFSET_MS);
  });

  it("reset writes zero so the stored row is cleared", async () => {
    trackOffset.mockResolvedValue(300);
    const { result } = renderHook(() => useTrackOffset("t1"));
    await waitFor(() => expect(result.current.offsetMs).toBe(300));

    act(() => result.current.reset());
    expect(result.current.offsetMs).toBe(0);
    expect(saveTrackOffset).toHaveBeenCalledWith("t1", 0);
  });

  it("a read that fails leaves the panel usable", async () => {
    trackOffset.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useTrackOffset("t1"));
    await waitFor(() => expect(trackOffset).toHaveBeenCalled());

    expect(result.current.offsetMs).toBe(0);
  });
});
