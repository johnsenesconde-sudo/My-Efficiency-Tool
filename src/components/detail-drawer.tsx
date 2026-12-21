import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { ACTION_STATUSES, deadlineText, draftClass, draftText, priorityClass, visibleLabels } from "@/labels"
import { controlClass } from "@/lib/control"
import { formatWhen } from "@/lib/time"
import { useSession } from "@/session"
import type { DeskRow } from "@/types"

const THREAD_TEXT = "Original thread links connect after the mailbox is linked."

export function DetailDrawer({
  row,
  onOpenChange,
}: {
  row: DeskRow | null
  onOpenChange: (open: boolean) => void
}) {
  const { setStatus, timezone, hiddenLabels } = useSession()
  const labels = row ? visibleLabels(row.conversation.labels, hiddenLabels) : []

  return (
    <Sheet open={row !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle>{row.conversation.subject}</SheetTitle>
              <SheetDescription>Example layout. This row is not your mailbox.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-3 px-4 pb-6 text-sm">
              <Field label="Sender" value={row.conversation.senderName} />
              <Field label="Email" value={row.conversation.senderEmail} />
              <Field label="Subject" value={row.conversation.subject} />
              <Field label="Original request" value={row.conversation.ask} />
              <Field label="Stated deadline" value={deadlineText(row.conversation.statedDeadline)} />
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Priority
                </p>
                <p className={`mt-0.5 ${priorityClass(row.conversation.priority)}`}>
                  {row.conversation.priority}
                </p>
              </div>
              <Field label="Department" value={row.conversation.department} />
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Labels
                </p>
                <p className="mt-0.5">{labels.length > 0 ? labels.join(", ") : "No visible labels"}</p>
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Draft
                </p>
                <p className={`mt-0.5 ${draftClass(row.draft)}`}>{draftText(row.draft)}</p>
              </div>
              <Field
                label="Received"
                value={formatWhen(row.conversation.receivedAt, timezone, "Example received: ")}
              />
              <Field
                label="Last synced"
                value={
                  row.conversation.lastSyncedAt
                    ? formatWhen(row.conversation.lastSyncedAt, timezone, "Example sync: ")
                    : "Not synced"
                }
              />
              <Field label="Human review" value={row.conversation.humanReviewStatus} />
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Status
                </p>
                <select
                  className={`${controlClass} mt-1`}
                  aria-label={`Status for ${row.conversation.senderName}`}
                  value={row.action.status}
                  onChange={(event) =>
                    setStatus(
                      row.action.id,
                      event.target.value as (typeof ACTION_STATUSES)[number],
                      row.conversation.senderName,
                    )
                  }
                >
                  {ACTION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Status changes are local to this preview and will not modify a mailbox.
                </p>
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Original conversation
                </p>
                <button
                  type="button"
                  disabled
                  className="mt-1 text-left text-sm leading-snug text-muted-foreground disabled:opacity-100"
                >
                  {THREAD_TEXT}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-0.5 leading-snug">{value}</p>
    </div>
  )
}
