import type { AutomationProject, ProjectStatus } from "./types.ts"

export function projectProgress(project: AutomationProject) {
  if (project.milestones.length === 0) return 0
  const done = project.milestones.filter((milestone) => milestone.complete).length
  return Math.round((done / project.milestones.length) * 100)
}

export function statusLabel(status: ProjectStatus) {
  if (status === "under_development") return "Under development"
  if (status === "demo_passed") return "Passed demo testing"
  if (status === "awaiting_integration") return "Awaiting external integration"
  if (status === "production_ready") return "Production ready"
  return "Archived"
}
