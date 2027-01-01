import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchResult } from "../lib/types";

const searchMock = vi.hoisted(() => vi.fn());
const connectAccountMock = vi.hoisted(() => vi.fn());
const signOutAccountMock = vi.hoisted(() => vi.fn());
const accountStatusMock = vi.hoisted(() => vi.fn());
const refreshAccountMock = vi.hoisted(() => vi.fn());
vi.mock("../lib/api", () => ({
  api: {
    search: searchMock,
    connectAccount: connectAccountMock,
    signOutAccount: signOutAccountMock,
    accountStatus: accountStatusMock,
    refreshAccount: refreshAccountMock,
    accountPlaylists: vi.fn().mockResolvedValue([]),
  },
  errorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}));

import { handleAccountClosedEvent, useApp } from "./appStore";
import { setAndroidPlatform } from "../lib/platform";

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
  setAndroidPlatform(false);
  accountStatusMock.mockResolvedValue({ connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false });
  useApp.setState({ searchQuery: "", searchResult: null, searching: false, toast: null, account: null });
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

describe("appStore Android account bridge", () => {
  it("opens the native login WebView without calling Go ConnectAccount", async () => {
    setAndroidPlatform(true);
    const start = vi.fn();
    (window as unknown as { wails?: { stefaniStartGoogleLogin?: () => void } }).wails = {
      stefaniStartGoogleLogin: start,
    };
    await useApp.getState().connectAccount();
    expect(start).toHaveBeenCalledTimes(1);
    expect(connectAccountMock).not.toHaveBeenCalled();
    expect(useApp.getState().account?.connecting).toBe(true);
  });

  it("clears the native login cookies after Go clears the secure session", async () => {
    setAndroidPlatform(true);
    const clear = vi.fn();
    (window as unknown as { wails?: { stefaniClearGoogleSession?: () => void } }).wails = {
      stefaniClearGoogleSession: clear,
    };
    signOutAccountMock.mockResolvedValue(undefined);
    await useApp.getState().signOutAccount();
    expect(signOutAccountMock).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(useApp.getState().accountPlaylists).toEqual([]);
  });
});

describe("appStore account closed events", () => {
  it("maps blocked and cancelled issues to account state and clears account data", () => {
    useApp.setState({
      account: { connected: true, name: "Name", email: "name@example.com", avatar: "", playlists: 2, locked: false, connecting: false, expired: false },
      accountPlaylists: [{ id: "p1", title: "List", subtitle: "1", cover: "" }],
      homeFeed: [{ title: "Feed", items: [] }],
    });
    handleAccountClosedEvent({ data: { issue: "blocked" } });
    expect(useApp.getState().account).toMatchObject({ connected: false, connecting: false, loginIssue: "blocked" });
    expect(useApp.getState().accountPlaylists).toEqual([]);
    expect(useApp.getState().homeFeed).toEqual([]);
    expect(useApp.getState().toast?.message).toContain("Google no permite iniciar sesión");

    useApp.setState({ toast: null, account: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: true, expired: false } });
    handleAccountClosedEvent({ data: { issue: "cancelled" } });
    expect(useApp.getState().account?.loginIssue).toBe("cancelled");
    expect(useApp.getState().toast?.message).toContain("No se completó el inicio de sesión");
  });

  it("refreshes the account when the login window closes without an issue", async () => {
    refreshAccountMock.mockResolvedValue({ connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false });
    handleAccountClosedEvent({ data: { issue: "" } });
    await vi.waitFor(() => expect(refreshAccountMock).toHaveBeenCalledTimes(1));
  });
});
