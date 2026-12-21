import { RecordList } from "@/components/record-list"
import { EmptyState, ErrorState, LoadingState } from "@/components/states"
import { useSession } from "@/session"

export function AllEmails() {
  const { mode, rows } = useSession()
  return (
    <section>
      <header className="px-4 pt-4">
        <h1 className="text-lg font-semibold tracking-tight">All Emails</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          In the example layout this includes newsletters, low-priority automated mail, and processed
          messages that are kept out of the action queue.
        </p>
      </header>
      {mode === "loading" ? (
        <LoadingState />
      ) : mode === "error" ? (
        <ErrorState />
      ) : mode !== "example" ? (
        <EmptyState title="No messages" detail="The mailbox is not connected." />
      ) : (
        <RecordList
          rows={rows}
          columns={["who", "subject", "priority", "department", "draft", "status", "queue", "labels"]}
        />
      )}
    </section>
  )
}
