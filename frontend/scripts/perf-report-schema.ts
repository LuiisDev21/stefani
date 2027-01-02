export type PerformancePhase = "baseline" | "after";
export type PerformancePlatform = "desktop" | "mobile";
export type ScenarioState =
  | "idle"
  | "hidden"
  | "background-paused"
  | "background-playing"
  | "playing"
  | "navigating"
  | "concurrent"
  | "long-session";
export type BudgetMetric = "cpu" | "gpu" | "ram" | "frame-p95" | "interaction-p95" | "memory-growth" | "startup";
export type BudgetStatus = "pending" | "met" | "not-met" | "not-measurable";
export type ParityStatus = "pass" | "fail" | "blocked";

export interface PerformanceScenario {
  id: string;
  platform: PerformancePlatform;
  state: ScenarioState;
  dataset: string;
  durationMs: number;
  actions: string[];
  metrics: string[];
  environment: string;
}

export interface ResourceSample {
  scenarioId: string;
  phase: PerformancePhase;
  cpuPercent: number;
  gpuPercent: number | null;
  ramWorkingSetBytes: number;
  ramPrivateBytes: number | null;
  frameP95Ms: number | null;
  frameSamples: number;
  jsHeapBytes: number | null;
  domNodes: number | null;
  samples: number;
  notes: string;
}

export interface PerformanceBudget {
  id: string;
  scenarioId: string;
  metric: BudgetMetric;
  baselineValue: number;
  targetReductionPercent: number;
  maxValue: number | null;
  status: BudgetStatus;
  evidence: string;
}

export interface FunctionalParityItem {
  feature: string;
  platforms: PerformancePlatform[];
  evidence: string[];
  status: ParityStatus;
}

export interface PerformanceReport {
  feature: string;
  phase: PerformancePhase;
  capturedAt: string;
  version: string;
  environment: string;
  scenarios: PerformanceScenario[];
  samples: ResourceSample[];
  limitations: string[];
  notes: string;
}

const platforms = new Set(["desktop", "mobile"]);
const phases = new Set(["baseline", "after"]);
const states = new Set([
  "idle",
  "hidden",
  "background-paused",
  "background-playing",
  "playing",
  "navigating",
  "concurrent",
  "long-session",
]);
const metrics = new Set(["cpu", "gpu", "ram", "frame-p95", "interaction-p95", "memory-growth", "startup"]);
const budgetStatuses = new Set(["pending", "met", "not-met", "not-measurable"]);
const parityStatuses = new Set(["pass", "fail", "blocked"]);

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function validatePerformanceScenario(value: unknown, ids: Set<string> = new Set()): string[] {
  const errors: string[] = [];
  if (!isObject(value)) return ["scenario must be an object"];
  const id = value.id;
  if (typeof id !== "string" || id.trim() === "") errors.push("scenario.id must be a non-empty string");
  else if (ids.has(id)) errors.push(`scenario.id duplicated: ${id}`);
  else ids.add(id);
  if (!platforms.has(value.platform as string)) errors.push("scenario.platform is invalid");
  if (!states.has(value.state as string)) errors.push("scenario.state is invalid");
  if (typeof value.dataset !== "string" || value.dataset.trim() === "") errors.push("scenario.dataset is required");
  if (typeof value.durationMs !== "number" || !Number.isFinite(value.durationMs) || value.durationMs <= 0) {
    errors.push("scenario.durationMs must be > 0");
  }
  if (!Array.isArray(value.actions) || value.actions.some((item) => typeof item !== "string")) {
    errors.push("scenario.actions must be a string array");
  }
  if (!Array.isArray(value.metrics) || value.metrics.length === 0 || value.metrics.some((item) => typeof item !== "string")) {
    errors.push("scenario.metrics must be a non-empty string array");
  }
  if (typeof value.environment !== "string" || value.environment.trim() === "") errors.push("scenario.environment is required");
  return errors;
}

export function validateResourceSample(value: unknown, scenarioIds?: Set<string>, limitations?: string[]): string[] {
  const errors: string[] = [];
  if (!isObject(value)) return ["sample must be an object"];
  if (typeof value.scenarioId !== "string" || value.scenarioId.trim() === "") errors.push("sample.scenarioId is required");
  else if (scenarioIds && !scenarioIds.has(value.scenarioId)) errors.push(`sample.scenarioId unknown: ${value.scenarioId}`);
  if (!phases.has(value.phase as string)) errors.push("sample.phase must be baseline|after");
  if (!finiteNonNegative(value.cpuPercent)) errors.push("sample.cpuPercent must be >= 0");
  if (value.gpuPercent !== null && !finiteNonNegative(value.gpuPercent)) errors.push("sample.gpuPercent must be >= 0 or null");
  if (value.gpuPercent === null && limitations && !limitations.some((item) => /gpu/i.test(item))) {
    errors.push("sample.gpuPercent null requires a GPU limitation");
  }
  if (!finiteNonNegative(value.ramWorkingSetBytes)) errors.push("sample.ramWorkingSetBytes must be >= 0");
  if (value.ramPrivateBytes !== null && !finiteNonNegative(value.ramPrivateBytes)) {
    errors.push("sample.ramPrivateBytes must be >= 0 or null");
  }
  if (value.frameP95Ms !== null && !finiteNonNegative(value.frameP95Ms)) errors.push("sample.frameP95Ms must be >= 0 or null");
  if (!finiteNonNegative(value.frameSamples)) errors.push("sample.frameSamples must be >= 0");
  if (value.jsHeapBytes !== null && !finiteNonNegative(value.jsHeapBytes)) errors.push("sample.jsHeapBytes must be >= 0 or null");
  if (value.domNodes !== null && !finiteNonNegative(value.domNodes)) errors.push("sample.domNodes must be >= 0 or null");
  if (typeof value.samples !== "number" || !Number.isInteger(value.samples) || value.samples < 1) {
    errors.push("sample.samples must be an integer >= 1");
  }
  if (typeof value.notes !== "string") errors.push("sample.notes must be a string");
  return errors;
}

export function validatePerformanceReport(value: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(value)) return ["report must be an object"];
  if (value.feature !== "007-optimizacion-recursos-desktop-movil") errors.push("report.feature is invalid");
  if (!phases.has(value.phase as string)) errors.push("report.phase must be baseline|after");
  if (typeof value.capturedAt !== "string" || Number.isNaN(Date.parse(value.capturedAt))) {
    errors.push("report.capturedAt must be an ISO date");
  }
  if (typeof value.version !== "string" || value.version.trim() === "") errors.push("report.version is required");
  if (typeof value.environment !== "string" || value.environment.trim() === "") errors.push("report.environment is required");
  const limitations = Array.isArray(value.limitations) && value.limitations.every((item) => typeof item === "string")
    ? (value.limitations as string[])
    : null;
  if (!limitations) errors.push("report.limitations must be a string array");
  if (typeof value.notes !== "string") errors.push("report.notes must be a string");
  const scenarios = Array.isArray(value.scenarios) ? value.scenarios : [];
  if (!Array.isArray(value.scenarios)) errors.push("report.scenarios must be an array");
  const ids = new Set<string>();
  scenarios.forEach((scenario, index) => {
    for (const error of validatePerformanceScenario(scenario, ids)) errors.push(`scenarios[${index}]: ${error}`);
  });
  const samples = Array.isArray(value.samples) ? value.samples : [];
  if (!Array.isArray(value.samples)) errors.push("report.samples must be an array");
  samples.forEach((sample, index) => {
    for (const error of validateResourceSample(sample, ids, limitations ?? [])) errors.push(`samples[${index}]: ${error}`);
  });
  if (scenarios.length > 0 && samples.length === 0) errors.push("report.samples is empty");
  return errors;
}

export function validatePerformanceBudget(value: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(value)) return ["budget must be an object"];
  if (typeof value.id !== "string" || value.id.trim() === "") errors.push("budget.id is required");
  if (typeof value.scenarioId !== "string" || value.scenarioId.trim() === "") errors.push("budget.scenarioId is required");
  if (!metrics.has(value.metric as string)) errors.push("budget.metric is invalid");
  if (!finiteNonNegative(value.baselineValue)) errors.push("budget.baselineValue must be >= 0");
  if (
    typeof value.targetReductionPercent !== "number" ||
    !Number.isFinite(value.targetReductionPercent) ||
    value.targetReductionPercent < 0 ||
    value.targetReductionPercent > 100
  ) {
    errors.push("budget.targetReductionPercent must be 0..100");
  }
  if (value.maxValue !== null && !finiteNonNegative(value.maxValue)) errors.push("budget.maxValue must be >= 0 or null");
  if (!budgetStatuses.has(value.status as string)) errors.push("budget.status is invalid");
  if (typeof value.evidence !== "string") errors.push("budget.evidence must be a string");
  return errors;
}

export function validateFunctionalParityItem(value: unknown, features: Set<string> = new Set()): string[] {
  const errors: string[] = [];
  if (!isObject(value)) return ["parity item must be an object"];
  if (typeof value.feature !== "string" || value.feature.trim() === "") errors.push("parity.feature is required");
  else if (features.has(value.feature)) errors.push(`parity.feature duplicated: ${value.feature}`);
  else features.add(value.feature);
  if (!Array.isArray(value.platforms) || value.platforms.length === 0 || value.platforms.some((item) => !platforms.has(item as string))) {
    errors.push("parity.platforms must be non-empty desktop/mobile array");
  }
  if (!Array.isArray(value.evidence) || value.evidence.some((item) => typeof item !== "string")) {
    errors.push("parity.evidence must be a string array");
  }
  if (!parityStatuses.has(value.status as string)) errors.push("parity.status is invalid");
  if (value.status === "blocked" && (!Array.isArray(value.evidence) || value.evidence.length === 0)) {
    errors.push("parity.status blocked requires evidence");
  }
  return errors;
}

export const FEATURE_ID = "007-optimizacion-recursos-desktop-movil";
