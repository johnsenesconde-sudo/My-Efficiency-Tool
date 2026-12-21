import { type ReactNode } from "react"
import { ErrorState } from "@/components/states"
import { Skeleton } from "@/components/ui/skeleton"
import { deriveMetrics } from "@/lib/metrics"
import { formatWhen } from "@/lib/time"
import { useSession } from "@/session"

export function Overview() {
  const { mode, rows, syncRuns, timezone } = useSession()
  if (mode === "loading") {
    return (
      <Page title="Overview" detail="Loading the preview.">
        <div className="grid grid-cols-2 border-t border-l lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="border-r border-b p-3">
              <Skeleton className="h-12 w-full" />
            </div>
          ))}
        </div>
      </Page>
    )
  }
  if (mode === "error") {
    return (
      <Page title="Overview" detail="The preview is showing the error state.">
        <ErrorState />
      </Page>
    )
  }
  if (mode !== "example") {
    return (
      <Page
        title="Overview"
        detail="No mailbox is connected, and no records have synced."
      >
        <div className="grid grid-cols-2 border-t border-l lg:grid-cols-4">
          <Metric label="Outstanding action items" value="0" />
          <Metric label="Drafts waiting for review" value="0" />
          <Metric label="Requests with a stated deadline" value="0" />
          <Metric label="Critical priority" value="0" />
          <Metric label="High priority" value="0" />
          <Metric label="Needs manual review" value="0" />
          <Metric label="Unprocessed messages and sync errors" value="Not connected" />
          <Metric label="Last successful synchronization" value="No successful sync yet" />
        </div>
      </Page>
    )
  }

  const metrics = deriveMetrics(rows, syncRuns)
  return (
    <Page
      title="Overview"
      detail="These counts are derived from the example rows. They are not your mailbox."
    >
      <div className="grid grid-cols-2 border-t border-l lg:grid-cols-4">
        <Metric label="Outstanding action items" value={String(metrics.outstanding)} />
        <Metric label="Drafts waiting for review" value={String(metrics.draftsWaiting)} />
        <Metric label="Requests with a stated deadline" value={String(metrics.statedDeadlines)} />
        <Metric label="Critical priority" value={String(metrics.critical)} />
        <Metric label="High priority" value={String(metrics.high)} />
        <Metric label="Needs manual review" value={String(metrics.needsReview)} />
        <Metric
          label="Unprocessed messages and sync errors"
          value={`${metrics.unprocessed} unprocessed, ${metrics.syncErrors} sync error`}
          hint="Example sync error. No mailbox was contacted."
        />
        <Metric
          label="Last successful synchronization"
          value={
            metrics.lastSuccessAt
              ? formatWhen(metrics.lastSuccessAt, timezone, "Example timestamp: ")
              : "No successful sync yet"
          }
          hint="Shown with the example layout. Not a sync of your mailbox."
        />
      </div>
    </Page>
  )
}

function Page({
  title,
  detail,
  children,
}: {
  title: string
  detail: string
  children: ReactNode
}) {
  return (
    <section>
      <header className="px-4 pt-4 pb-3">
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">{detail}</p>
      </header>
      {children}
    </section>
  )
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-r border-b px-3 py-3">
      <h2 className="text-[0.7rem] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </h2>
      <p className="mt-1 text-base leading-snug font-semibold">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  )
}
