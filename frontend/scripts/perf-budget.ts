import type {
  FunctionalParityItem,
  PerformanceBudget,
  ResourceSample,
} from "./perf-report-schema";

export interface BudgetSummary {
  met: string[];
  notMet: string[];
  notMeasurable: string[];
  pending: string[];
  parityFailures: string[];
  parityBlocked: string[];
}

function findAfterSample(scenarioId: string, after: ResourceSample[]): ResourceSample | undefined {
  return after.find((sample) => sample.scenarioId === scenarioId && sample.phase === "after");
}

function metricValue(metric: PerformanceBudget["metric"], sample: ResourceSample): number | null {
  switch (metric) {
    case "cpu":
      return sample.cpuPercent;
    case "gpu":
      return sample.gpuPercent;
    case "ram":
      return sample.ramWorkingSetBytes;
    case "frame-p95":
      return sample.frameP95Ms;
    case "interaction-p95":
      return null;
    case "memory-growth":
      return null;
    case "startup":
      return null;
  }
}

/** Applies the budget rules from contracts/performance-contract.md to a capture. */
export function evaluateBudget(budget: PerformanceBudget, after: ResourceSample[]): PerformanceBudget {
  const sample = findAfterSample(budget.scenarioId, after);
  if (!sample) {
    return { ...budget, status: "not-measurable", evidence: budget.evidence || "missing after sample" };
  }
  const value = metricValue(budget.metric, sample);
  if (value === null) {
    // Metrics without a direct field in ResourceSample (interaction/long session/startup)
    // are recorded by the local harness and checked manually; keep pending/missing explicit.
    return { ...budget, status: budget.status === "pending" ? "pending" : budget.status };
  }
  const target = budget.baselineValue * (1 - budget.targetReductionPercent / 100);
  const withinMax = budget.maxValue === null || value <= budget.maxValue;
  const met = value <= target && withinMax;
  return {
    ...budget,
    status: met ? "met" : "not-met",
    evidence: budget.evidence || `after=${value}`,
  };
}

export function summarizeBudgets(budgets: PerformanceBudget[], parity: FunctionalParityItem[]): BudgetSummary {
  return {
    met: budgets.filter((budget) => budget.status === "met").map((budget) => budget.id),
    notMet: budgets.filter((budget) => budget.status === "not-met").map((budget) => budget.id),
    notMeasurable: budgets.filter((budget) => budget.status === "not-measurable").map((budget) => budget.id),
    pending: budgets.filter((budget) => budget.status === "pending").map((budget) => budget.id),
    parityFailures: parity.filter((item) => item.status === "fail").map((item) => item.feature),
    parityBlocked: parity.filter((item) => item.status === "blocked").map((item) => item.feature),
  };
}
