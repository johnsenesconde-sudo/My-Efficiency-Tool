import { RecordList } from "@/components/record-list"
import { EmptyState, ErrorState, LoadingState } from "@/components/states"
import { useSession } from "@/session"

export function NeedsReview() {
  const { mode, rows } = useSession()
  const review = rows.filter((row) => row.action.needsReview)
  return (
    <section>
      <header className="px-4 pt-4">
        <h1 className="text-lg font-semibold tracking-tight">Needs Review</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Separate from the action queue. Blocked drafts stay here and are not listed as ready drafts.
        </p>
      </header>
      {mode === "loading" ? (
        <LoadingState />
      ) : mode === "error" ? (
        <ErrorState />
      ) : mode !== "example" ? (
        <EmptyState
          title="Nothing is waiting for review"
          detail="The mailbox is not connected."
        />
      ) : (
        <RecordList
          rows={review}
          columns={["who", "ask", "reason", "priority", "draft", "thread"]}
        />
      )}
    </section>
  )
}
