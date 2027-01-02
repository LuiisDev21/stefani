import { describe, expect, it } from "vitest";
import { FrameScheduler } from "./frameScheduler";

function fakeEnv() {
  const frames: Array<(timestamp: number) => void> = [];
  const ids: number[] = [];
  const cancelled: number[] = [];
  let nextId = 1;
  return {
    frames,
    cancelled,
    env: {
      requestFrame: (callback: (timestamp: number) => void) => {
        const id = nextId++;
        frames.push(callback);
        ids.push(id);
        return id;
      },
      cancelFrame: (id: number) => {
        cancelled.push(id);
        const index = ids.indexOf(id);
        if (index >= 0) {
          ids.splice(index, 1);
          frames.splice(index, 1);
        }
      },
      now: () => 0,
    },
    step(timestamp: number) {
      ids.shift();
      const callback = frames.shift();
      if (callback) callback(timestamp);
    },
  };
}

describe("FrameScheduler", () => {
  it("uses one shared frame for all subscribers and stops when the last one leaves", () => {
    const { frames, cancelled, env, step } = fakeEnv();
    const scheduler = new FrameScheduler(env);
    const calls: string[] = [];
    const stopA = scheduler.subscribe(() => calls.push("a"));
    const stopB = scheduler.subscribe(() => calls.push("b"));
    expect(frames).toHaveLength(1);
    step(16);
    expect(calls).toEqual(["a", "b"]);
    expect(frames).toHaveLength(1);
    stopA();
    stopB();
    expect(cancelled).toHaveLength(1);
    expect(scheduler.isScheduled()).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("pauses while hidden and resynchronizes when resumed", () => {
    const { frames, cancelled, env, step } = fakeEnv();
    const scheduler = new FrameScheduler(env);
    let calls = 0;
    scheduler.subscribe(() => {
      calls += 1;
    });
    expect(frames).toHaveLength(1);
    scheduler.setRunning(false);
    expect(cancelled).toHaveLength(1);
    expect(frames).toHaveLength(0);
    expect(calls).toBe(0);
    scheduler.setRunning(true);
    expect(frames).toHaveLength(1);
    step(32);
    expect(calls).toBe(1);
  });

  it("honours per-task cadence and releases one-shot requests", () => {
    const { frames, env, step } = fakeEnv();
    const scheduler = new FrameScheduler(env);
    const ticks: number[] = [];
    scheduler.subscribe((timestamp) => ticks.push(timestamp), { cadenceMs: 33 });
    let oneShot = 0;
    scheduler.requestFrame(() => {
      oneShot += 1;
    });
    step(16);
    expect(ticks).toEqual([16]);
    step(34);
    expect(ticks).toEqual([16]);
    step(50);
    expect(ticks).toEqual([16, 50]);
    expect(oneShot).toBe(1);
    expect(frames).toHaveLength(1);
  });

  it("does not schedule frames while not running", () => {
    const { frames, env } = fakeEnv();
    const scheduler = new FrameScheduler(env, false);
    const stop = scheduler.subscribe(() => undefined);
    expect(frames).toHaveLength(0);
    scheduler.setRunning(true);
    expect(frames).toHaveLength(1);
    stop();
    expect(frames).toHaveLength(0);
  });
});
