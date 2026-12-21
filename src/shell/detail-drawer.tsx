export interface DeskDetail {
  who: string
  ask: string
  deadline: string
  priority: string
  department: string
  draft: string
  status: string
  thread: string
}

/** Present for a future record. It stays closed while no mailbox rows exist. */
export function DetailDrawer({
  item,
  onClose,
}: {
  item: DeskDetail | null
  onClose: () => void
}) {
  if (!item) return null
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-black/30">
      <aside
        role="dialog"
        aria-label="Item detail"
        className="h-full w-full max-w-md overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-6 text-[var(--ink)]"
      >
        <button type="button" className="motion-spring text-sm text-[var(--reva-blue)]" onClick={onClose}>
          Close
        </button>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">{item.ask}</h2>
        <dl className="mt-6 grid gap-4 text-sm">
          <div>
            <dt className="text-[var(--ink-soft)]">Who</dt>
            <dd>{item.who}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Deadline</dt>
            <dd>{item.deadline}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Priority</dt>
            <dd>{item.priority}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Department</dt>
            <dd>{item.department}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Draft</dt>
            <dd>{item.draft}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Status</dt>
            <dd>{item.status}</dd>
          </div>
          <div>
            <dt className="text-[var(--ink-soft)]">Thread</dt>
            <dd>{item.thread}</dd>
          </div>
        </dl>
      </aside>
    </div>
  )
}
