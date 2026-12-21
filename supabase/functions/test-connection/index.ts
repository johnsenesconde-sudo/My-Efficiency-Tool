import { requireUserAuthorization } from "../_shared/contract.ts"
import { json, preflight } from "../_shared/http.ts"

Deno.serve((request) => {
  const early = preflight(request)
  if (early) return early
  if (request.method !== "POST") return json({ error: "Use POST." }, 405)
  const auth = requireUserAuthorization(request.headers.get("Authorization"))
  if (!auth.ok) return json({ error: auth.error, state: "failed" }, auth.status)

  const webhookUrl = Deno.env.get("N8N_WEBHOOK_URL")?.trim() ?? ""
  const triggerSecret = Deno.env.get("N8N_TRIGGER_SECRET")?.trim() ?? ""
  const ingestionSecret = Deno.env.get("EFFICIENCY_INGESTION_SECRET")?.trim() ?? ""
  const configured = Boolean(webhookUrl && triggerSecret && ingestionSecret)
  if (!configured) {
    return json({
      configured: false,
      state: "not_configured",
      health_check: "not_deployed",
      message: "Integration not configured. The Edge Function secrets are missing.",
    }, 503)
  }
  return json({
    configured: true,
    state: "ready",
    health_check: "not_deployed",
    message: "Health check is not deployed yet. A request to the n8n webhook would start a scan, so this button does not call it.",
  }, 200)
})
