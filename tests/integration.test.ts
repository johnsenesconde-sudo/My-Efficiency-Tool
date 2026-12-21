import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import {
  assertBodySize,
  bearerMatches,
  draftIsVerified,
  isStaleRun,
  MAX_BODY_BYTES,
  progressCanApply,
  requireUserAuthorization,
  threadsToDeactivate,
  validateEmailBatch,
  validateReconcile,
} from "../supabase/functions/_shared/contract.ts"
import { emailTextToSafeText } from "../src/lib/email-text.ts"
import { deskStateFromRuns } from "../src/shell/sync-phase.ts"
import { projectProgress } from "../src/command/progress.ts"
import { seedState } from "../src/command/seed.ts"

const secret = "test-ingestion-secret"

test("ingestion auth rejects a bad secret and a missing header", () => {
  assert.equal(bearerMatches(null, secret), false)
  assert.equal(bearerMatches("Bearer wrong-secret", secret), false)
  assert.equal(bearerMatches(`Bearer ${secret}`, secret), true)
  assert.equal(bearerMatches("Basic abc", secret), false)
})

test("oversized bodies are rejected", () => {
  assert.equal(assertBodySize(MAX_BODY_BYTES).ok, true)
  const tooBig = assertBodySize(MAX_BODY_BYTES + 1)
  assert.equal(tooBig.ok, false)
})

test("a run with no recent heartbeat is stale", () => {
  const now = Date.parse("2026-12-17T18:00:00.000Z")
  assert.equal(isStaleRun("2026-12-17T17:44:00.000Z", now), true)
  assert.equal(isStaleRun("2026-12-17T17:50:00.000Z", now), false)
  assert.equal(isStaleRun(null, now), true)
})

test("a ready draft without a verified draft id is rejected", () => {
  const bad = validateEmailBatch({
    schema_version: "1.0",
    sync_run_id: "11111111-1111-4111-8111-111111111111",
    batch_id: "batch-1",
    messages: [
      {
        provider: "gmail",
        message_id: "m1",
        thread_id: "t1",
        draft: { status: "ready", exists: true, draft_id: "" },
      },
    ],
  })
  assert.equal(bad.ok, false)
  assert.equal(draftIsVerified({ status: "ready", exists: true, draft_id: "draft-1" }), true)
  const reconcile = validateReconcile({
    schema_version: "1.0",
    sync_run_id: "11111111-1111-4111-8111-111111111111",
    snapshot_complete: true,
    actions: [{ thread_id: "t1", draft: { status: "ready", exists: true } }],
  })
  assert.equal(reconcile.ok, false)
})

test("sync start refuses a caller with no user token", () => {
  const missing = requireUserAuthorization(null)
  assert.equal(missing.ok, false)
  if (!missing.ok) assert.equal(missing.status, 401)
  const ingestionOnly = requireUserAuthorization(`Bearer ${secret}`)
  assert.equal(ingestionOnly.ok, false)
})

test("an incomplete run does not remove existing action items", () => {
  assert.deepEqual(
    threadsToDeactivate({
      existingActive: ["t1", "t2"],
      incoming: ["t1"],
      snapshotComplete: false,
      runOpen: true,
    }),
    [],
  )
  assert.deepEqual(
    threadsToDeactivate({
      existingActive: ["t1", "t2"],
      incoming: ["t1"],
      snapshotComplete: true,
      runOpen: false,
    }),
    [],
  )
  assert.deepEqual(
    threadsToDeactivate({
      existingActive: ["t1", "t2"],
      incoming: ["t1"],
      snapshotComplete: true,
      runOpen: true,
    }),
    ["t2"],
  )
})

test("a later progress event cannot reopen a finished run", () => {
  assert.equal(progressCanApply({ runStatus: "completed", eventStatus: "running" }), false)
  assert.equal(progressCanApply({ runStatus: "running", eventStatus: "running" }), true)
})

test("a closed failed run does not keep the desk synchronizing", () => {
  const closed = deskStateFromRuns([
    {
      status: "failed",
      error: "This run went quiet after n8n accepted it and never wrote the result back. It was closed so the desk is not locked.",
      started_at: "2026-12-17T21:37:25.563Z",
      last_event_at: "2026-12-21T17:28:23.762Z",
    },
  ])
  assert.equal(closed.phase, "failed")
  assert.match(closed.detail, /closed so the desk is not locked/)
})

test("a quiet open run is not left synchronizing", () => {
  const now = Date.parse("2026-12-21T17:31:00.000Z")
  const stale = deskStateFromRuns(
    [
      {
        status: "running",
        error: null,
        started_at: "2026-12-17T21:37:25.563Z",
        last_event_at: "2026-12-17T21:37:26.544Z",
      },
    ],
    now,
  )
  assert.equal(stale.phase, "failed")
})

test("project progress comes from completed milestones", () => {
  const state = seedState()
  assert.equal(state.projects.length, 10)
  assert.equal(state.runs.length, 0)
  const acquisitions = state.projects.find((project) => project.id === "acquisitions-call-analyst")
  assert.ok(acquisitions)
  assert.equal(projectProgress(acquisitions), 10)
  assert.equal(acquisitions.historicalResults[0]?.label.includes("not a dashboard run"), true)
})

test("email text is escaped and the desk does not inject HTML", () => {
  const safe = emailTextToSafeText('<script>alert("x")</script>')
  assert.equal(safe.includes("<script>"), false)
  assert.match(safe, /&lt;script&gt;/)
  const views = fs.readFileSync("src/shell/workspace.tsx", "utf8")
  const panels = fs.readFileSync("src/shell/desk-panels.tsx", "utf8")
  assert.equal(views.includes("dangerouslySetInnerHTML"), false)
  assert.equal(panels.includes("dangerouslySetInnerHTML"), false)
  assert.equal(views.includes("mailto:"), false)
})
