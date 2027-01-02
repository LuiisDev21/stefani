import { describe, expect, it } from "vitest";
import {
  ActivityModel,
  applyAndroidForegroundEvent,
  applyWindowVisibilityPayload,
  attentionOf,
} from "./activity";

describe("ActivityModel", () => {
  it("derives attention and pauses animation when hidden or locked", () => {
    const model = new ActivityModel();
    model.resetForTests();
    model.update({ foreground: true, screenOn: true, reducedMotion: false }, "initial");
    expect(attentionOf(model.getSnapshot())).toEqual({ canAnimate: true, canPublishClock: true, shouldRefreshUi: true });

    model.setForeground(false);
    expect(attentionOf(model.getSnapshot())).toMatchObject({ canAnimate: false, canPublishClock: false, shouldRefreshUi: false });
    model.setForeground(true);
    model.setScreenOn(false);
    expect(attentionOf(model.getSnapshot())).toMatchObject({ canAnimate: false, canPublishClock: false });
    model.setScreenOn(true);
    model.setReducedMotion(true);
    expect(attentionOf(model.getSnapshot())).toMatchObject({ canAnimate: false, canPublishClock: true, shouldRefreshUi: true });
  });

  it("notifies only real state changes and keeps updatedAt monotonic", () => {
    const model = new ActivityModel();
    model.resetForTests();
    let calls = 0;
    const off = model.subscribe(() => {
      calls += 1;
    });
    const before = model.getSnapshot().updatedAt;
    model.setForeground(true, "visibility");
    expect(calls).toBe(0);
    model.setForeground(false, "visibility");
    const first = model.getSnapshot().updatedAt;
    expect(first).toBeGreaterThan(before);
    model.setForeground(false, "visibility");
    expect(calls).toBe(1);
    expect(model.getSnapshot().source).toBe("visibility");
    expect(model.getSnapshot().updatedAt).toBeGreaterThanOrEqual(first);
    off();
  });

  it("handles desktop and Android lifecycle payloads, including duplicates and unknown events", () => {
    const model = new ActivityModel();
    model.resetForTests();
    model.update({ foreground: true, screenOn: true, reducedMotion: false, memoryPressure: false }, "initial");

    applyWindowVisibilityPayload(model, { data: { visible: false, minimised: false, focused: false } });
    expect(model.getSnapshot().foreground).toBe(false);
    applyWindowVisibilityPayload(model, { data: JSON.stringify({ visible: true, minimised: true, focused: true }) });
    expect(model.getSnapshot().foreground).toBe(false);
    applyWindowVisibilityPayload(model, { data: { visible: true, minimised: false, focused: true } });
    expect(model.getSnapshot().foreground).toBe(true);

    applyAndroidForegroundEvent(model, { data: { foreground: false } });
    expect(model.getSnapshot().source).toBe("android-lifecycle");
    expect(model.getSnapshot().foreground).toBe(false);
    model.setMemoryPressure(true);
    expect(model.getSnapshot().memoryPressure).toBe(true);
    applyAndroidForegroundEvent(model, { data: { foreground: true } });
    expect(model.getSnapshot().foreground).toBe(true);
    expect(model.getSnapshot().memoryPressure).toBe(false);

    const snapshot = model.getSnapshot();
    applyAndroidForegroundEvent(model, { data: "not-json" });
    applyWindowVisibilityPayload(model, { data: 42 });
    expect(model.getSnapshot()).toEqual(snapshot);
  });
});
