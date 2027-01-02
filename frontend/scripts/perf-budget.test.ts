import { describe, expect, it } from "vitest";
import { evaluateBudget, summarizeBudgets } from "./perf-budget";
import type { FunctionalParityItem, PerformanceBudget, ResourceSample } from "./perf-report-schema";

const afterSample: ResourceSample = {
  scenarioId: "desktop-idle-visible",
  phase: "after",
  cpuPercent: 2,
  gpuPercent: 0.5,
  ramWorkingSetBytes: 50,
  ramPrivateBytes: null,
  frameP95Ms: 10,
  frameSamples: 60,
  jsHeapBytes: null,
  domNodes: 100,
  samples: 3,
  notes: "",
};

const budget = (overrides: Partial<PerformanceBudget> = {}): PerformanceBudget => ({
  id: "SC-002",
  scenarioId: "desktop-idle-visible",
  metric: "cpu",
  baselineValue: 10,
  targetReductionPercent: 50,
  maxValue: null,
  status: "pending",
  evidence: "",
  ...overrides,
});

describe("perf-budget", () => {
  it("marks met only when an after sample meets the reduction and absolute cap", () => {
    expect(evaluateBudget(budget(), [afterSample]).status).toBe("met");
    expect(evaluateBudget(budget({ targetReductionPercent: 90 }), [afterSample]).status).toBe("not-met");
    expect(evaluateBudget(budget({ maxValue: 1 }), [afterSample]).status).toBe("not-met");
    expect(evaluateBudget(budget(), []).status).toBe("not-measurable");
    expect(evaluateBudget(budget({ metric: "gpu" }), [afterSample]).status).toBe("met");
  });

  it("does not count missing metrics as met and reports parity failures", () => {
    const result = evaluateBudget(budget({ metric: "interaction-p95" }), [afterSample]);
    expect(result.status).toBe("pending");
    const parity: FunctionalParityItem[] = [
      { feature: "Inmersivo", platforms: ["desktop"], evidence: ["e2e"], status: "pass" },
      { feature: "Temas", platforms: ["mobile"], evidence: [], status: "fail" },
    ];
    const summary = summarizeBudgets([result, budget({ id: "SC-003", status: "not-measurable" })], parity);
    expect(summary.pending).toEqual(["SC-002"]);
    expect(summary.notMeasurable).toEqual(["SC-003"]);
    expect(summary.parityFailures).toEqual(["Temas"]);
  });
});
