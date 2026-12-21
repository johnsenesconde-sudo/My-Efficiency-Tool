import { seedState } from "@/command/seed"
import type { AutomationProject, CommandState } from "@/command/types"

function keyFor(email: string) {
  return `efficiency-command-center:${email}`
}

export function loadCommandState(email: string): CommandState {
  try {
    const raw = localStorage.getItem(keyFor(email))
    if (!raw) {
      const seeded = seedState()
      saveCommandState(email, seeded)
      return seeded
    }
    const parsed = JSON.parse(raw) as CommandState
    if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.runs)) return seedState()
    return migrateAcquisitions(migrateDeadLead(parsed))
  } catch {
    return seedState()
  }
}

export function saveCommandState(email: string, state: CommandState) {
  localStorage.setItem(keyFor(email), JSON.stringify(state))
}

export function touchProject(project: AutomationProject): AutomationProject {
  return { ...project, modifiedAt: new Date().toISOString() }
}

function migrateAcquisitions(state: CommandState): CommandState {
  return {
    ...state,
    projects: state.projects.map((project) => {
      if (project.id !== "acquisitions-call-analyst" || project.workflowVersion.includes("V2.0")) return project
      return {
        ...project,
        workflowVersion: "REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing",
        dependencies: "The V2 n8n webhook, the server-side analysis key, OpenRouter, and later Five9 administrator access.",
        blockers: "The V2 workflow is not active. Five9 is not connected. n8n cannot reach localhost, and the relay URL is still a placeholder.",
        notes: "Manual transcript testing is separate from live Five9 event reception. The earlier V1 manual result stays historical.",
        nextAction: "Import the V2 workflow as a new workflow, attach Header Auth and OpenRouter, then activate it only after review.",
      }
    }),
  }
}

function migrateDeadLead(state: CommandState): CommandState {
  return {
    ...state,
    projects: state.projects.map((project) => {
      if (project.id !== "dead-lead-reactivation" || project.workflowVersion.includes("V1.2")) return project
      return {
        ...project,
        workflowVersion: "REVA | Dead Lead Reactivation V1.2 - Lead List Intake",
        description: "Reviews a synthetic or uploaded lead list, ranks eligible leads, and prepares follow-up drafts for human review.",
        dependencies: "The V1.2 n8n webhook, the server-side reactivation key, and later an approved CRM connection.",
        blockers: "The V1.2 webhook is not live until the workflow is imported, credentialed, and activated. Live CRM integration and production deployment are pending.",
        notes: "V1.2 analyzes up to eight eligible candidates with AI per run. Ranked leads outside that batch did not receive AI analysis.",
        nextAction: "Import the V1.2 workflow as a separate workflow, attach the Header Auth credential, then activate it only after review.",
      }
    }),
  }
}
