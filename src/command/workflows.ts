export type WorkflowNodeSummary = {
  name: string
  role: string
  systems: string[]
}

export const WORKFLOWS = {
  acquisitions: {
    title: "AI Acquisitions Call Analyst",
    version: "REVA | Five9 - AI Acquisitions Call Analyst V2.0 - Dashboard Testing",
    sourceFile: "docs/n8n/REVA_Five9_Acquisitions_Call_Analyst_V2_0_Dashboard_Testing.json",
    trigger: "Authenticated webhook POST /webhook/five9/acquisitions/v2/transcript-ready. Synthetic events use POST /webhook/five9/acquisitions/v2/test-event.",
    testPath: "/webhook-test/five9/acquisitions/v2/transcript-ready",
    auth: "Both app test endpoints use header authentication. The sticky note names the header X-REVA-ANALYSIS-KEY. The relay uses X-REVA-FIVE9-RELAY-KEY. Secrets are not in the export.",
    limitations: [
      "The V1 export remains in docs/n8n and must not be overwritten.",
      "The V2 export is inactive. Live VoiceStream, CTI, stream, and transcript gates are false.",
      "Five9 event relay still points at https://your-backend.invalid and is not a live Five9 connection.",
      "OpenRouter Chat Model sets openai/gpt-4.1-mini, temperature 0, and maxTokens 4000. The export has no credentials object.",
      "Basic LLM Chain receives the system message and user transcript from Build Structured AI Request.",
      "Transcripts are limited to 30,000 characters. Human review stays required.",
    ],
    nodes: [
      { name: "Five9 GET - Trust Verification", role: "Answers Five9 trust checks. Live trust is disabled and the hash is still a placeholder.", systems: ["Five9"] },
      { name: "Five9 POST - CTI Events", role: "Receives Five9 call events. Live events are disabled. CTI events are not transcripts.", systems: ["Five9"] },
      { name: "Five9 POST - Stream Status", role: "Receives Five9 subscription status. Live events are disabled.", systems: ["Five9"] },
      { name: "POST - Synthetic Event Test", role: "Authenticated entry point for internal synthetic events.", systems: ["n8n webhook"] },
      { name: "Configure Event Relay and Validate", role: "Validates a synthetic or live event and prepares a relay. The relay URL is still a placeholder.", systems: ["Five9", "REVA backend"] },
      { name: "Persist Event in Cursor Backend", role: "POSTs the event envelope to the backend relay. It must receive a durable acknowledgment.", systems: ["REVA backend"] },
      { name: "POST - Final Transcript Ready", role: "Authenticated entry point for a completed transcript.", systems: ["n8n webhook"] },
      { name: "Validate Final Transcript", role: "Checks IDs, authorization, source, and that the transcript is complete.", systems: [] },
      { name: "Build Structured AI Request", role: "Builds the system instructions, transcript payload, and expected schema.", systems: [] },
      { name: "Basic LLM Chain", role: "Sends the system instructions and transcript to the chat model.", systems: ["OpenRouter"] },
      { name: "OpenRouter Chat Model", role: "Calls OpenRouter with openai/gpt-4.1-mini. The export does not attach a credential.", systems: ["OpenRouter"] },
      { name: "Structured Output Parser", role: "Requires the model output to match the analysis schema.", systems: [] },
      { name: "Validate Output and Evidence", role: "Checks evidence as a literal transcript substring. Human review stays required.", systems: [] },
      { name: "Return Analysis to App Worker", role: "Returns the analysis to the caller. It does not send messages.", systems: [] },
    ] satisfies WorkflowNodeSummary[],
  },
  "dead-lead": {
    title: "AI Dead Lead Reactivation Analyst",
    version: "REVA | Dead Lead Reactivation V1.2 - Lead List Intake",
    sourceFile: "docs/n8n/REVA_Dead_Lead_Reactivation_V1_2_Lead_List_Intake.json",
    trigger: "Authenticated webhook POST /webhook/dead-lead-reactivation/test. The production URL is not registered until the workflow is active.",
    testPath: "/webhook-test/dead-lead-reactivation/test",
    auth: "Header auth is required. The header name is X-REVA-REACTIVATION-KEY. The secret is stored only on the local server.",
    limitations: [
      "The original manual V1 workflow is unchanged and is not replaced by this dashboard version.",
      "The V1.2 export sets header authentication, but it does not include the credential value or an n8n host.",
      "OpenRouter Chat Model has temperature and token options, but the export does not set a model or attach a credential.",
      "AI analyzes at most eight eligible candidates per run. Other ranked leads stay visible as not in the AI batch.",
      "The workflow must not send messages, place calls, or update CRM records.",
    ],
    nodes: [
      { name: "POST - Submit Lead List", role: "Authenticated entry point for a demo request or a normalized lead list.", systems: ["n8n webhook"] },
      { name: "Receive and Validate Lead List", role: "Accepts demo mode or a custom list. It rejects unauthorized or oversized custom lists.", systems: [] },
      { name: "Lead List Valid?", role: "Sends invalid requests back to the caller and continues only when the list is ready.", systems: [] },
      { name: "Reject Invalid Lead List", role: "Returns the validation error to the caller.", systems: [] },
      { name: "Eligibility and Rule-Based Ranking", role: "Applies eligibility rules and ranks leads before any AI call.", systems: [] },
      { name: "Any Eligible Leads?", role: "Skips the AI step when no lead is eligible.", systems: [] },
      { name: "Prepare Approved AI Batch", role: "Sends each eligible candidate to the model separately, up to the batch limit.", systems: [] },
      { name: "AI Reactivation Analyst", role: "Asks the model for a summary, evidence, and a follow-up draft for human review.", systems: ["OpenRouter"] },
      { name: "OpenRouter Chat Model", role: "Calls OpenRouter. The export does not set the model or attach a credential.", systems: ["OpenRouter"] },
      { name: "Structured Output Parser", role: "Requires one recommendation object per returned lead.", systems: [] },
      { name: "Validate AI and Build Review Report", role: "Checks evidence and builds a review report. It does not contact anyone.", systems: [] },
      { name: "Return Lead Review Report", role: "Returns the consolidated review report to the caller.", systems: [] },
    ] satisfies WorkflowNodeSummary[],
  },
} as const
