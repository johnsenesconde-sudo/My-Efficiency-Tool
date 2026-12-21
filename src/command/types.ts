export const MILESTONE_NAMES = [
  "Research and planning",
  "Workflow design",
  "n8n workflow development",
  "AI configuration",
  "Synthetic data testing",
  "Error handling and validation",
  "External integration",
  "Dashboard integration",
  "User acceptance testing",
  "Production readiness",
] as const

export type ProjectStatus =
  | "under_development"
  | "demo_passed"
  | "awaiting_integration"
  | "production_ready"
  | "archived"

export type Milestone = {
  id: string
  name: string
  complete: boolean
  notes: string
  completedAt: string | null
  tasks: { id: string; title: string; done: boolean }[]
}

export type AutomationProject = {
  id: string
  name: string
  description: string
  objective: string
  status: ProjectStatus
  priority: "Critical" | "High" | "Medium" | "Low"
  workflowVersion: string
  startedAt: string
  targetAt: string
  modifiedAt: string
  dependencies: string
  blockers: string
  notes: string
  nextAction: string
  milestones: Milestone[]
  documents: { id: string; name: string; kind: string; addedAt: string }[]
  historicalResults: { id: string; label: string; detail: string }[]
  workflowKey: "acquisitions" | "dead-lead" | null
}

export type TestRun = {
  id: string
  projectId: string
  workflowVersion: string
  scenario: string
  status: "not_tested" | "queued" | "running" | "passed" | "failed" | "partial" | "timed_out" | "not_configured" | "blocked"
  request: unknown
  expected: unknown
  actual: unknown
  validation: string
  error: string | null
  startedAt: string
  finishedAt: string | null
  durationMs: number | null
  notes: string
  source: "dashboard" | "historical"
}

export type CommandState = {
  projects: AutomationProject[]
  runs: TestRun[]
  activity: { id: string; at: string; text: string }[]
}
