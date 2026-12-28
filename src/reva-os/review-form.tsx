import { useState } from "react"
import { actorCanDecideReview, pendingTaskReviews, reviewDeniedReason } from "@/reva-os/engine"
import type { OsAction, OsState } from "@/reva-os/types"

export type RunAction = (action: OsAction) => Promise<{ ok: true; state: OsState } | { ok: false; error: string }>

export function ReviewDecisionForm({
  state,
  review,
  run,
  allowReject = false,
  onDecided,
}: {
  state: OsState
  review: ReturnType<typeof pendingTaskReviews>[number]
  run: RunAction
  allowReject?: boolean
  onDecided?: (message: string) => void
}) {
  const [comment, setComment] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)
  const canDecide = actorCanDecideReview(state, review)
  const denied = reviewDeniedReason(state, review)
  const reviewer = review.reviewerId ? state.people.find((row) => row.id === review.reviewerId && row.clientId === review.task.clientId) : null

  async function decide(decision: "Approved" | "Rejected" | "Revision Requested") {
    if (submitting) return
    setFormError(null)
    setFormSuccess(null)
    if (decision === "Revision Requested" && comment.trim().length < 8) {
      setFormError("Enter a revision comment of at least 8 characters.")
      return
    }
    setSubmitting(true)
    const result = await run({ type: "decideApproval", approvalId: review.approvalId, decision, comment })
    setSubmitting(false)
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    const message = decision === "Revision Requested" ? "Revision requested. The assigned VA can now see your comment." : decision === "Approved" ? "Submission approved." : "Submission rejected."
    setFormSuccess(message)
    onDecided?.(message)
  }

  if (!canDecide) {
    if (review.blockedReason) {
      return <p className="mt-3 text-sm text-[var(--status-bad)]" role="alert">{review.blockedReason}</p>
    }
    if (reviewer) {
      return <p className="mt-3 text-sm text-[var(--ink-soft)]">Waiting for {reviewer.name}&apos;s review.</p>
    }
    return denied ? <p className="mt-3 text-sm text-[var(--ink-soft)]">{denied}</p> : null
  }

  return (
    <div className="mt-3 grid gap-2">
      <label className="grid gap-1 text-sm">
        Revision comment
        <textarea
          className="min-h-24 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          aria-label="Revision comment"
          placeholder="Explain what the VA needs to change."
        />
      </label>
      <p className="text-xs text-[var(--ink-soft)]">A revision comment is required and must be at least 8 characters.</p>
      {formError ? <p className="text-sm text-[var(--status-bad)]" role="alert">{formError}</p> : null}
      {formSuccess ? <p className="text-sm text-[var(--status-ok)]" role="status">{formSuccess}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={submitting} className="rounded-full bg-[var(--reva-blue)] px-3 py-2 text-sm text-white disabled:opacity-60" onClick={() => void decide("Approved")}>{submitting ? "Submitting…" : "Approve"}</button>
        <button type="button" disabled={submitting} className="rounded-full border border-[var(--line)] px-3 py-2 text-sm disabled:opacity-60" onClick={() => void decide("Revision Requested")}>{submitting ? "Submitting…" : "Request Revision"}</button>
        {allowReject ? <button type="button" disabled={submitting} className="rounded-full border border-[var(--line)] px-3 py-2 text-sm disabled:opacity-60" onClick={() => void decide("Rejected")}>Reject</button> : null}
      </div>
    </div>
  )
}
