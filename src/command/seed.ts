import { MILESTONE_NAMES, type AutomationProject, type CommandState, type Milestone } from "./types.ts"

const STARTED = "2026-12-18"

function milestones(completed: string[] = [], notes: Record<string, string> = {}): Milestone[] {
  return MILESTONE_NAMES.map((name, index) => ({
    id: `m${index + 1}`,
    name,
    complete: completed.includes(name),
    notes: notes[name] ?? "",
    completedAt: completed.includes(name) ? STARTED : null,
    tasks: [],
  }))
}

function project(partial: Omit<AutomationProject, "milestones" | "documents" | "modifiedAt" | "startedAt" | "targetAt"> & { completed?: string[]; milestoneNotes?: Record<string, string> }): AutomationProject {
  return {
    ...partial,
    startedAt: STARTED,
    targetAt: "",
    modifiedAt: STARTED,
    milestones: milestones(partial.completed, partial.milestoneNotes),
    documents: [],
  }
}

export function seedState(): CommandState {
  const projects: AutomationProject[] = [
    project({
      id: "acquisitions-call-analyst",
      name: "AI Acquisitions Call Analyst",
      description: "Analyzes a completed seller-call transcript and returns a reviewable acquisition summary.",
      objective: "Help a person review seller motivation, property facts, and follow-up without sending any message.",
      status: "awaiting_integration",
      priority: "High",
      workflowVersion: "REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing",
      dependencies: "The V2 n8n webhook, the server-side analysis key, OpenRouter, and later Five9 administrator access.",
      blockers: "The V2 workflow is not active. Five9 is not connected. n8n cannot reach localhost, and the relay URL is still a placeholder.",
      notes: "Manual transcript testing is separate from live Five9 event reception. Dashboard integration is not complete until a real validated n8n report exists.",
      nextAction: "Import the V2 workflow as a new workflow, attach Header Auth and OpenRouter, then activate it only after review.",
      workflowKey: "acquisitions",
      completed: ["n8n workflow development"],
      milestoneNotes: {
        "External integration": "Five9 is not connected.",
        "Dashboard integration": "Local console exists. A validated live report has not been received.",
        "Production readiness": "Pending.",
      },
      historicalResults: [
        {
          id: "hist-acq-1",
          label: "Historical result, not a dashboard run",
          detail: "A manual transcript test was previously reported as passed. This app has not re-run that test.",
        },
      ],
    }),
    project({
      id: "motivated-seller-qualification",
      name: "AI Motivated Seller Qualification",
      description: "No workflow export has been imported for this project yet.",
      objective: "Qualify seller motivation for human review.",
      status: "under_development",
      priority: "Medium",
      workflowVersion: "Not imported",
      dependencies: "Workflow export not provided.",
      blockers: "No workflow export has been imported.",
      notes: "",
      nextAction: "Import the workflow export when it is ready.",
      workflowKey: null,
      historicalResults: [],
    }),
    project({
      id: "dead-lead-reactivation",
      name: "AI Dead Lead Reactivation Analyst",
      description: "Reviews a synthetic or uploaded lead list, ranks eligible leads, and prepares follow-up drafts for human review.",
      objective: "Show which inactive leads may deserve a reviewed follow-up, without contacting anyone or changing a CRM.",
      status: "awaiting_integration",
      priority: "High",
      workflowVersion: "REVA | Dead Lead Reactivation V1.2 - Lead List Intake",
      dependencies: "The V1.2 n8n webhook, the server-side reactivation key, and later an approved CRM connection.",
      blockers: "The V1.2 webhook is not live until the workflow is imported, credentialed, and activated. Live CRM integration and production deployment are pending.",
      notes: "V1.2 analyzes up to eight eligible candidates with AI per run. The original manual workflow is unchanged.",
      nextAction: "Import the V1.2 workflow as a separate workflow, attach the Header Auth credential, then activate it only after review.",
      workflowKey: "dead-lead",
      completed: ["n8n workflow development"],
      historicalResults: [
        {
          id: "hist-dead-1",
          label: "Historical result, not a dashboard run",
          detail: "Eligibility and ranking were previously reported as passed. AI recommendations were previously accepted for 8 of 8 eligible sample leads. This app has not re-run that test.",
        },
      ],
    }),
    ...[
      ["lead-nurturing", "AI Lead Nurturing"],
      ["speed-to-lead", "AI Speed-to-Lead"],
      ["crm-hygiene", "AI CRM Hygiene"],
      ["call-quality-assurance", "AI Call Quality Assurance"],
      ["cash-buyer-matching", "AI Cash Buyer Matching"],
      ["transaction-coordinator", "AI Transaction Coordinator"],
      ["property-research", "AI Property Research"],
    ].map(([id, name]) =>
      project({
        id,
        name,
        description: "No workflow export has been imported for this project yet.",
        objective: "Track this automation until a workflow export is available.",
        status: "under_development",
        priority: "Medium",
        workflowVersion: "Not imported",
        dependencies: "Workflow export not provided.",
        blockers: "No workflow export has been imported.",
        notes: "",
        nextAction: "Import the workflow export when it is ready.",
        workflowKey: null,
        historicalResults: [],
      }),
    ),
  ]

  return {
    projects,
    runs: [],
    activity: [
      {
        id: "seed-1",
        at: `${STARTED}T00:00:00.000Z`,
        text: "Project registry initialized from the command center brief. No dashboard test has been run.",
      },
    ],
  }
}
