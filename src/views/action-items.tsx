import type { ReactNode } from "react"
import { RecordList } from "@/components/record-list"
import { EmptyState, ErrorState, LoadingState } from "@/components/states"
import { useSession } from "@/session"

const NOTE =
  "Status changes are local to this preview and will not modify a mailbox. Newsletters and low-priority automated mail stay out of this queue."

export function ActionItems() {
  const { mode, rows } = useSession()
  const queue = rows.filter((row) => row.action.inActionQueue)
  return (
    <section>
      <header className="px-4 pt-4">
        <h1 className="text-lg font-semibold tracking-tight">Action Items</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">{NOTE}</p>
      </header>
      <Body mode={mode}>
        <RecordList
          rows={queue}
          filters
          editableStatus
          columns={["who", "ask", "deadline", "priority", "department", "draft", "status", "thread"]}
        />
      </Body>
    </section>
  )
}

function Body({
  mode,
  children,
}: {
  mode: ReturnType<typeof useSession>["mode"]
  children: ReactNode
}) {
  if (mode === "loading") return <LoadingState />
  if (mode === "error") return <ErrorState />
  if (mode !== "example") {
    return (
      <EmptyState
        title="No records"
        detail="No sync yet. The mailbox is not connected."
      />
    )
  }
  return children
}
