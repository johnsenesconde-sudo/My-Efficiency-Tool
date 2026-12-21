import fs from "node:fs"
import crypto from "node:crypto"

const sourcePath = "C:/Users/Admin/Desktop/AI Project/docs/n8n/REVA_AI_Dead_Lead_Reactivation_V1.json"
const outPath = "C:/Users/Admin/Desktop/AI Project/docs/n8n/REVA_AI_Dead_Lead_Reactivation_V1_Dashboard_Webhook.json"
const workflow = JSON.parse(fs.readFileSync(sourcePath, "utf8"))

workflow.name = "REVA | AI Dead Lead Reactivation V1 - Dashboard Webhook Draft"
workflow.active = false

const manual = workflow.nodes.find((node) => node.name === "Manual Start - Run Demo")
if (!manual) throw new Error("Manual trigger missing")

const webhook = {
  parameters: {
    httpMethod: "POST",
    path: "dead-lead-reactivation/test",
    authentication: "headerAuth",
    responseMode: "responseNode",
    options: {},
  },
  id: crypto.randomUUID(),
  name: "Dashboard Test Webhook",
  type: "n8n-nodes-base.webhook",
  typeVersion: 2,
  position: manual.position,
  webhookId: crypto.randomUUID(),
  credentials: {
    httpHeaderAuth: {
      name: "REVA Dead Lead Test Auth",
    },
  },
}

const respond = {
  parameters: {
    options: {
      responseCode: 200,
      responseHeaders: {
        entries: [{ name: "Content-Type", value: "application/json; charset=utf-8" }],
      },
    },
  },
  id: crypto.randomUUID(),
  name: "Return Review Report",
  type: "n8n-nodes-base.respondToWebhook",
  typeVersion: 1.4,
  position: [manual.position[0] + 1400, manual.position[1]],
}

workflow.nodes = workflow.nodes.filter((node) => node.name !== "Manual Start - Run Demo")
workflow.nodes.push(webhook, respond)
workflow.connections["Dashboard Test Webhook"] = {
  main: [[{ node: "Load Sample CRM - 24 Leads", type: "main", index: 0 }]],
}
delete workflow.connections["Manual Start - Run Demo"]
workflow.connections["Validate AI and Build Review Report"] = {
  main: [[{ node: "Return Review Report", type: "main", index: 0 }]],
}

fs.writeFileSync(outPath, JSON.stringify(workflow, null, 2))
console.log("wrote", outPath)
