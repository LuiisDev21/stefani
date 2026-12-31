import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchResult } from "../lib/types";

const searchMock = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({
  api: { search: searchMock },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

import { useApp } from "./appStore";

function result(query: string): SearchResult {
  return { query, items: [], providers: [], notice: "" };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  vi.clearAllMocks();
  useApp.setState({ searchQuery: "", searchResult: null, searching: false, toast: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("appStore search ordering", () => {
  it("keeps the latest query result when an older response resolves later", async () => {
    const first = deferred<SearchResult>();
    const second = deferred<SearchResult>();
    searchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const pendingFirst = useApp.getState().search("A");
    const pendingSecond = useApp.getState().search("B");

    second.resolve(result("B"));
    await pendingSecond;
    first.resolve(result("A"));
    await pendingFirst;

    expect(useApp.getState().searchQuery).toBe("B");
    expect(useApp.getState().searchResult?.query).toBe("B");
    expect(useApp.getState().searching).toBe(false);
  });

  it("ignores a stale error after a newer search succeeded", async () => {
    const first = deferred<SearchResult>();
    const second = deferred<SearchResult>();
    searchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    const pendingFirst = useApp.getState().search("A");
    const pendingSecond = useApp.getState().search("B");

    second.resolve(result("B"));
    await pendingSecond;
    first.reject(new Error("old search failed"));
    await pendingFirst;

    expect(useApp.getState().searchQuery).toBe("B");
    expect(useApp.getState().searchResult?.query).toBe("B");
    expect(useApp.getState().searching).toBe(false);
    expect(useApp.getState().toast).toBeNull();
  });

  it("invalidates an in-flight search when the query is cleared", async () => {
    const pending = deferred<SearchResult>();
    searchMock.mockReturnValueOnce(pending.promise);

    const request = useApp.getState().search("A");
    useApp.getState().clearSearch();
    pending.resolve(result("A"));
    await request;

    expect(useApp.getState().searchQuery).toBe("");
    expect(useApp.getState().searchResult).toBeNull();
    expect(useApp.getState().searching).toBe(false);
  });
});

describe("appStore toast lifetime", () => {
  it("keeps a newer toast alive when the previous toast timer expires", async () => {
    vi.useFakeTimers();

    useApp.getState().notify("ok", "first");
    await vi.advanceTimersByTimeAsync(1000);
    useApp.getState().notify("ok", "second");

    await vi.advanceTimersByTimeAsync(4300);
    expect(useApp.getState().toast?.message).toBe("second");

    await vi.advanceTimersByTimeAsync(1000);
    expect(useApp.getState().toast).toBeNull();
  });

  it("clears the active toast and timer on dismiss", async () => {
    vi.useFakeTimers();
    useApp.getState().notify("info", "dismiss me");
    useApp.getState().dismissToast();
    expect(useApp.getState().toast).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(useApp.getState().toast).toBeNull();
  });
});
