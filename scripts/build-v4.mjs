import fs from "node:fs"
import crypto from "node:crypto"

const source = "docs/n8n/AI_Email_Sorter_V3_1_5_Dashboard_Mode_Fixed.json"
const workflow = JSON.parse(fs.readFileSync(source, "utf8"))
const id = () => crypto.randomUUID()

function nodeByName(name) {
  const node = workflow.nodes.find((item) => item.name === name)
  if (!node) throw new Error(`Missing node ${name}`)
  return node
}

nodeByName("Manual Scan and Dashboard").parameters.jsCode =
  "return {json:{sendDashboard:false,syncToApp:true,mode:\"manual_test\"}};"
nodeByName("Daily Scan and Dashboard").parameters.jsCode =
  "return {json:{sendDashboard:false,syncToApp:true,mode:\"daily\"}};"
nodeByName("Scan Only").parameters.jsCode =
  "return {json:{sendDashboard:false,syncToApp:false,mode:\"scan_only\"}};"
nodeByName("Capture Execution Mode1").parameters.jsCode = `const requestedMode = $json.mode;
const requestedDashboard = $json.sendDashboard;
const requestedSync = $json.syncToApp === true;
const expectedDashboard = {manual_test:false,daily:false,scan_only:false,app_sync:false};
const expectedSync = {manual_test:true,daily:true,scan_only:false,app_sync:true};
if (!Object.prototype.hasOwnProperty.call(expectedDashboard, requestedMode) || requestedDashboard !== expectedDashboard[requestedMode] || requestedSync !== expectedSync[requestedMode]) {
  throw new Error('Invalid start mode. Start from Scan Existing Emails, an enabled schedule trigger, or the Efficiency webhook.');
}
const manualTest = $execution.mode === 'test';
const mode = requestedMode === 'scan_only' && manualTest ? 'manual_test' : requestedMode;
return {json:{mode,sendDashboard:false,syncToApp:expectedSync[mode],requestedMode,executionMode:$execution.mode,sync_run_id:$json.sync_run_id || null,schema_version:$json.schema_version || '1.0',source:$json.source || null}};`

const collect = nodeByName("Collect Scan Results")
const collectNeedle = "sendDashboard:cfg.sendDashboard,mode:cfg.mode"
if (!collect.parameters.jsCode.includes(collectNeedle)) {
  throw new Error("Collect Scan Results no longer has the expected dashboard flag")
}
collect.parameters.jsCode = collect.parameters.jsCode.replace(
  collectNeedle,
  "sendDashboard:false,syncToApp:$('Capture Execution Mode1').first().json.syncToApp === true,mode:$('Capture Execution Mode1').first().json.mode",
)

const dashboardIf = nodeByName("Send Dashboard This Run?")
dashboardIf.parameters.conditions.conditions[0].leftValue = "={{ $json.syncToApp === true }}"

const inbox = nodeByName("Fetch Whole Inbox For Dashboard")
inbox.parameters.returnAll = true

function httpNode(name, path, position, bodyExpression) {
  return {
    parameters: {
      method: "POST",
      url: `https://{{EFFICIENCY_APP_URL}}/functions/v1/${path}`,
      authentication: "genericCredentialType",
      genericAuthType: "httpHeaderAuth",
      sendBody: true,
      specifyBody: "json",
      jsonBody: bodyExpression,
      options: {},
    },
    id: id(),
    name,
    type: "n8n-nodes-base.httpRequest",
    typeVersion: 4.2,
    position,
    onError: "continueErrorOutput",
    credentials: {
      httpHeaderAuth: {
        id: "SET_IN_N8N",
        name: "Efficiency Ingestion Bearer",
      },
    },
  }
}

function codeNode(name, jsCode, position) {
  return {
    parameters: { jsCode },
    id: id(),
    name,
    type: "n8n-nodes-base.code",
    typeVersion: 2,
    position,
  }
}

const webhook = {
  parameters: {
    httpMethod: "POST",
    path: "efficiency-inbox-sync",
    authentication: "headerAuth",
    responseMode: "responseNode",
    options: {},
  },
  id: id(),
  name: "Efficiency Webhook Trigger",
  type: "n8n-nodes-base.webhook",
  typeVersion: 2,
  position: [240, 760],
  webhookId: id(),
  credentials: {
    httpHeaderAuth: {
      id: "SET_IN_N8N",
      name: "X-Efficiency-Trigger-Key",
    },
  },
}

const validate = codeNode(
  "Validate Efficiency Request",
  `const body = $json.body ?? $json;
if (body.schema_version !== '1.0') throw new Error('Unsupported schema_version');
if (body.mode !== 'app_sync') throw new Error('Webhook only accepts mode app_sync');
if (body.source !== 'reva_efficiency') throw new Error('Unsupported source');
if (!body.sync_run_id) throw new Error('sync_run_id is required');
return {json:{schema_version:'1.0',sync_run_id:body.sync_run_id,mode:'app_sync',sendDashboard:false,syncToApp:true,requested_at:body.requested_at || new Date().toISOString(),source:'reva_efficiency'}};`,
  [520, 760],
)

const respond = {
  parameters: {
    respondWith: "json",
    responseBody: "={{ { accepted: true, sync_run_id: $json.sync_run_id, status: 'accepted' } }}",
    options: { responseCode: 202 },
  },
  id: id(),
  name: "Respond to Efficiency",
  type: "n8n-nodes-base.respondToWebhook",
  typeVersion: 1.1,
  position: [800, 760],
}

const reportStarted = httpNode(
  "Report Synchronization Started",
  "sync-progress",
  [1080, 980],
  "={{ { schema_version: '1.0', sync_run_id: $json.sync_run_id, event_id: $json.sync_run_id + ':started', sequence: 1, status: 'running', stage: 'accepted', counts: {}, reported_at: new Date().toISOString() } }}",
)

const claimIf = {
  parameters: {
    conditions: {
      options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 1 },
      conditions: [
        {
          id: id(),
          leftValue:
            "={{ $('Capture Execution Mode1').first().json.syncToApp === true && !$('Capture Execution Mode1').first().json.sync_run_id }}",
          rightValue: "",
          operator: { type: "boolean", operation: "true", singleValue: true },
        },
      ],
      combinator: "and",
    },
    options: {},
  },
  id: id(),
  name: "Needs Scheduled Claim?",
  type: "n8n-nodes-base.if",
  typeVersion: 2,
  position: [1680, 1180],
}

const claim = httpNode(
  "Claim Scheduled Run",
  "sync-claim",
  [1960, 1040],
  "={{ { schema_version: '1.0', mode: 'daily', source: 'n8n_schedule' } }}",
)

const storeClaim = codeNode(
  "Store Scheduled Run Id",
  `const body = $json.body ?? $json;
const syncRunId = body.sync_run_id || $json.sync_run_id;
if (!syncRunId) throw new Error('Scheduled claim did not return sync_run_id');
return {json:{sync_run_id:syncRunId}};`,
  [2240, 1040],
)

const prepareEmails = codeNode(
  "Prepare Efficiency Email Records",
  `const mode = $('Capture Execution Mode1').first().json;
if (!mode.syncToApp) return [];
let syncRunId = mode.sync_run_id;
if (!syncRunId) {
  syncRunId = $('Store Scheduled Run Id').first().json.sync_run_id;
}
if (!syncRunId) throw new Error('sync_run_id is missing');
const messages = [];
for (const item of $input.all()) {
  const mail = item.json;
  if (!mail.id || !mail.threadId) continue;
  messages.push({
    provider: 'gmail',
    message_id: mail.id,
    thread_id: mail.threadId,
    subject: mail.subject || null,
    sender: { name: null, email: null },
    received_at: mail.internalDate ? new Date(Number(mail.internalDate)).toISOString() : null,
    labels: Array.isArray(mail.labelIds) ? mail.labelIds : [],
    body_text: typeof mail.snippet === 'string' ? mail.snippet : null,
    observed_at: new Date().toISOString()
  });
}
const batches = [];
for (let index = 0; index < messages.length; index += 25) {
  batches.push({json:{schema_version:'1.0',sync_run_id:syncRunId,batch_id:syncRunId + ':' + index,messages:messages.slice(index, index + 25)}});
}
if (!batches.length) batches.push({json:{schema_version:'1.0',sync_run_id:syncRunId,batch_id:syncRunId + ':empty',messages:[]}});
return batches;`,
  [2800, 860],
)

const syncEmails = httpNode(
  "Synchronize Email Records",
  "ingest-emails",
  [3080, 860],
  "={{ $json }}",
)

const prepareActions = codeNode(
  "Prepare Efficiency Action Records",
  `const mode = $('Capture Execution Mode1').first().json;
if (!mode.syncToApp) return [];
let syncRunId = mode.sync_run_id;
if (!syncRunId) syncRunId = $('Store Scheduled Run Id').first().json.sync_run_id;
if (!syncRunId) throw new Error('sync_run_id is missing');
const seen = new Set();
const actions = [];
for (const item of $input.all()) {
  const row = item.json;
  if (row.include !== true || !row.threadId || seen.has(row.threadId)) continue;
  seen.add(row.threadId);
  const verified = row.draftExists === true && typeof row.draftId === 'string' && row.draftId.length > 0;
  actions.push({
    thread_id: row.threadId,
    sender: { name: row.who || null, email: null },
    request: { summary: row.ask || null, original_quote: row.ask || null },
    deadline: { original_text: row.deadline || null, normalized_at: null, is_confirmed: false },
    priority: row.priority || null,
    labels: [row.priority, row.action].filter(Boolean),
    draft: verified
      ? { status: 'ready', exists: true, draft_id: row.draftId, verified_at: new Date().toISOString() }
      : { status: 'none', exists: false, draft_id: null },
    review: { required: false, reason: null }
  });
}
return [{json:{schema_version:'1.0',sync_run_id:syncRunId,snapshot_complete:true,actions}}];`,
  [3600, 640],
)

const reconcile = httpNode(
  "Reconcile Efficiency Action Queue",
  "reconcile-actions",
  [3880, 640],
  "={{ $json }}",
)

const prepareComplete = codeNode(
  "Complete Efficiency Synchronization",
  `const mode = $('Capture Execution Mode1').first().json;
let syncRunId = mode.sync_run_id;
if (!syncRunId) syncRunId = $('Store Scheduled Run Id').first().json.sync_run_id;
if (!syncRunId) throw new Error('sync_run_id is missing');
return [{json:{schema_version:'1.0',sync_run_id:syncRunId,status:'completed',snapshot_complete:true,counts:{},completed_at:new Date().toISOString()}}];`,
  [4160, 640],
)

const complete = httpNode(
  "Post Efficiency Completion",
  "sync-complete",
  [4440, 640],
  "={{ $json }}",
)

workflow.nodes.push(
  webhook,
  validate,
  respond,
  reportStarted,
  claimIf,
  claim,
  storeClaim,
  prepareEmails,
  syncEmails,
  prepareActions,
  reconcile,
  prepareComplete,
  complete,
)

function link(from, outputIndex, to) {
  const current = workflow.connections[from] ?? { main: [] }
  while (current.main.length <= outputIndex) current.main.push([])
  current.main[outputIndex].push({ node: to, type: "main", index: 0 })
  workflow.connections[from] = current
}

link("Efficiency Webhook Trigger", 0, "Validate Efficiency Request")
link("Validate Efficiency Request", 0, "Respond to Efficiency")
link("Respond to Efficiency", 0, "Capture Execution Mode1")
link("Respond to Efficiency", 0, "Report Synchronization Started")

workflow.connections["Collect Scan Results"].main[0] = [
  { node: "Needs Scheduled Claim?", type: "main", index: 0 },
]
link("Needs Scheduled Claim?", 0, "Claim Scheduled Run")
link("Needs Scheduled Claim?", 1, "Send Dashboard This Run?")
link("Claim Scheduled Run", 0, "Store Scheduled Run Id")
link("Store Scheduled Run Id", 0, "Send Dashboard This Run?")

link("Fetch Whole Inbox For Dashboard", 0, "Prepare Efficiency Email Records")
link("Prepare Efficiency Email Records", 0, "Synchronize Email Records")
link("Loop Dashboard Threads", 0, "Prepare Efficiency Action Records")
link("Prepare Efficiency Action Records", 0, "Reconcile Efficiency Action Queue")
link("Reconcile Efficiency Action Queue", 0, "Complete Efficiency Synchronization")
link("Complete Efficiency Synchronization", 0, "Post Efficiency Completion")

delete workflow.connections["Build HTML Dashboard"]
delete workflow.connections["Prepare Self Only Dashboard Email"]
delete workflow.connections["Send HTML Dashboard To Myself"]
delete workflow.connections["Apply Dashboard Processed Label"]

const targets = new Set([
  "Prepare Self Only Dashboard Email",
  "Send HTML Dashboard To Myself",
  "Apply Dashboard Processed Label",
  "Dashboard Delivery Result",
])
for (const [from, value] of Object.entries(workflow.connections)) {
  value.main = (value.main ?? []).map((branch) => (branch ?? []).filter((item) => !targets.has(item.node)))
  if (targets.has(from)) delete workflow.connections[from]
}

fs.mkdirSync("docs/n8n", { recursive: true })
fs.writeFileSync(
  "docs/n8n/AI_Email_Sorter_V4_0_Efficiency_Integration.json",
  JSON.stringify(workflow, null, 2),
)
const again = JSON.parse(fs.readFileSync("docs/n8n/AI_Email_Sorter_V4_0_Efficiency_Integration.json", "utf8"))
const names = new Set(again.nodes.map((node) => node.name))
const banned = ["Prepare Self Only Dashboard Email", "Send HTML Dashboard To Myself"]
for (const [from, value] of Object.entries(again.connections)) {
  for (const branch of value.main ?? []) {
    for (const item of branch ?? []) {
      if (banned.includes(item.node) || banned.includes(from)) {
        throw new Error(`Email delivery still linked: ${from} -> ${item.node}`)
      }
    }
  }
}
console.log(JSON.stringify({ nodes: again.nodes.length, hasWebhook: names.has("Efficiency Webhook Trigger"), valid: true }))
