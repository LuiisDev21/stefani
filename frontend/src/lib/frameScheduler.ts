import { activity, type ActivityState } from "./activity";

export interface FrameSchedulerOptions {
  /** Minimum milliseconds between callbacks; 0 runs every frame. */
  cadenceMs?: number;
}

interface ScheduledTask {
  id: number;
  callback: (timestamp: number) => void;
  cadenceMs: number;
  lastRun: number;
}

export interface FrameSchedulerEnvironment {
  requestFrame: (callback: (timestamp: number) => void) => number;
  cancelFrame: (id: number) => void;
  now: () => number;
}

function defaultEnvironment(): FrameSchedulerEnvironment {
  return {
    requestFrame: (callback) =>
      (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
        ? window.requestAnimationFrame(callback)
        : setTimeout(() => callback(Date.now()), 16) as unknown as number),
    cancelFrame: (id) => {
      if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(id);
      } else {
        clearTimeout(id);
      }
    },
    now: () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now()),
  };
}

export class FrameScheduler {
  private tasks = new Map<number, ScheduledTask>();
  private nextId = 1;
  private frame = 0;
  private running: boolean;
  private env: FrameSchedulerEnvironment;

  constructor(env: Partial<FrameSchedulerEnvironment> = {}, initiallyRunning = true) {
    this.env = { ...defaultEnvironment(), ...env };
    this.running = initiallyRunning;
  }

  isRunning(): boolean {
    return this.running;
  }

  hasTasks(): boolean {
    return this.tasks.size > 0;
  }

  isScheduled(): boolean {
    return this.frame !== 0;
  }

  setRunning(running: boolean): void {
    if (this.running === running) return;
    this.running = running;
    if (!running) {
      this.cancel();
      return;
    }
    this.ensureFrame();
  }

  subscribe(callback: (timestamp: number) => void, options: FrameSchedulerOptions = {}): () => void {
    const id = this.nextId++;
    this.tasks.set(id, {
      id,
      callback,
      cadenceMs: Math.max(0, options.cadenceMs ?? 0),
      lastRun: -Infinity,
    });
    this.ensureFrame();
    return () => {
      this.tasks.delete(id);
      if (this.tasks.size === 0) this.cancel();
    };
  }

  /** Runs a one-shot callback on the next animation frame without keeping a loop alive. */
  requestFrame(callback: (timestamp: number) => void): () => void {
    if (!this.running) return () => undefined;
    const unsubscribe = this.subscribe((timestamp) => {
      unsubscribe();
      callback(timestamp);
    });
    return unsubscribe;
  }

  private ensureFrame(): void {
    if (!this.running || this.frame !== 0 || this.tasks.size === 0) return;
    this.frame = this.env.requestFrame((timestamp) => this.tick(timestamp));
  }

  private cancel(): void {
    if (this.frame === 0) return;
    this.env.cancelFrame(this.frame);
    this.frame = 0;
  }

  private tick(timestamp: number): void {
    this.frame = 0;
    if (!this.running) return;
    const tasks = [...this.tasks.values()];
    for (const task of tasks) {
      if (!this.tasks.has(task.id)) continue;
      if (task.cadenceMs > 0 && task.lastRun !== -Infinity && timestamp - task.lastRun < task.cadenceMs - 0.5) continue;
      task.lastRun = timestamp;
      task.callback(timestamp);
    }
    this.ensureFrame();
  }
}

export const frameScheduler = new FrameScheduler({}, true);

function syncRunning(state: ActivityState): void {
  frameScheduler.setRunning(state.foreground && state.screenOn);
}

if (typeof window !== "undefined") {
  syncRunning(activity.getSnapshot());
  activity.subscribe(() => syncRunning(activity.getSnapshot()));
}
