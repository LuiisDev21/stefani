import { describe, expect, it } from "vitest";
import {
  FEATURE_ID,
  validateFunctionalParityItem,
  validatePerformanceBudget,
  validatePerformanceReport,
  validatePerformanceScenario,
  validateResourceSample,
  type PerformanceReport,
} from "./perf-report-schema";

const scenario = {
  id: "desktop-idle-visible",
  platform: "desktop",
  state: "idle",
  dataset: "library-copy",
  durationMs: 30000,
  actions: [],
  metrics: ["cpuPercent", "ramWorkingSetBytes", "frameP95Ms"],
  environment: "desktop-ref",
};

const sample = {
  scenarioId: "desktop-idle-visible",
  phase: "baseline",
  cpuPercent: 4.2,
  gpuPercent: 1.1,
  ramWorkingSetBytes: 120000000,
  ramPrivateBytes: 90000000,
  frameP95Ms: null,
  frameSamples: 0,
  jsHeapBytes: null,
  domNodes: 1200,
  samples: 5,
  notes: "",
};

const report: PerformanceReport = {
  feature: FEATURE_ID,
  phase: "baseline",
  capturedAt: "2027-01-01T18:00:00-06:00",
  version: "v1.0.77",
  environment: "desktop-ref",
  scenarios: [scenario as PerformanceReport["scenarios"][number]],
  samples: [sample as PerformanceReport["samples"][number]],
  limitations: [],
  notes: "",
};

describe("perf-report-schema", () => {
  it("accepts a valid report and rejects missing constraints", () => {
    expect(validatePerformanceReport(report)).toEqual([]);
    expect(validatePerformanceScenario({ ...scenario, durationMs: 0 })).toContain("scenario.durationMs must be > 0");
    const duplicate = new Set(["desktop-idle-visible"]);
    expect(validatePerformanceScenario(scenario, duplicate).join(" ")).toContain("duplicated");
    expect(validateResourceSample({ ...sample, samples: 0 }, new Set([scenario.id]), []).join(" ")).toContain("integer >= 1");
    expect(validateResourceSample({ ...sample, scenarioId: "unknown" }, new Set([scenario.id]), []).join(" ")).toContain("unknown");
    expect(validateResourceSample({ ...sample, gpuPercent: null }, new Set([scenario.id]), []).join(" ")).toContain("GPU");
    expect(validatePerformanceReport({ ...report, feature: "otra" }).join(" ")).toContain("feature");
    expect(validatePerformanceReport({ ...report, samples: [] }).join(" ")).toContain("samples");
  });

  it("validates budget and parity constraints", () => {
    const budget = {
      id: "SC-002",
      scenarioId: scenario.id,
      metric: "cpu",
      baselineValue: 10,
      targetReductionPercent: 50,
      maxValue: null,
      status: "met",
      evidence: "sample-1",
    };
    expect(validatePerformanceBudget(budget)).toEqual([]);
    expect(validatePerformanceBudget({ ...budget, targetReductionPercent: 101 }).join(" ")).toContain("0..100");
    expect(validatePerformanceBudget({ ...budget, status: "ok" }).join(" ")).toContain("status");
    const item = { feature: "Inmersivo", platforms: ["desktop", "mobile"], evidence: ["e2e"], status: "pass" };
    expect(validateFunctionalParityItem(item)).toEqual([]);
    const seen = new Set(["Inmersivo"]);
    expect(validateFunctionalParityItem(item, seen).join(" ")).toContain("duplicated");
  });
});
