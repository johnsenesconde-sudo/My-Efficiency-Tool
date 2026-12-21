import { RecordList } from "@/components/record-list"
import { EmptyState, ErrorState, LoadingState } from "@/components/states"
import { isReadyDraft } from "@/labels"
import { useSession } from "@/session"

export function Drafts() {
  const { mode, rows } = useSession()
  const ready = rows.filter((row) => isReadyDraft(row.draft))
  return (
    <section>
      <header className="px-4 pt-4">
        <h1 className="text-lg font-semibold tracking-tight">Drafts</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Verified drafts that are not blocked. There is no composer. This app does not send mail.
        </p>
      </header>
      {mode === "loading" ? (
        <LoadingState />
      ) : mode === "error" ? (
        <ErrorState />
      ) : mode !== "example" ? (
        <EmptyState
          title="No verified drafts"
          detail="The mailbox is not connected, so no draft is on file."
        />
      ) : (
        <RecordList
          rows={ready}
          threadHeading="Open original conversation"
          columns={["who", "subject", "ask", "priority", "deadline", "draft", "thread"]}
        />
      )}
    </section>
  )
}
