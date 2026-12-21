import { Skeleton } from "@/components/ui/skeleton"

export function LoadingState() {
  return (
    <div className="grid gap-2 p-4" aria-busy="true" aria-label="Loading preview">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-8 w-5/6" />
      <Skeleton className="h-8 w-2/3" />
    </div>
  )
}

export function ErrorState() {
  return (
    <div role="alert" className="m-4 border border-destructive/50 px-4 py-3">
      <p className="font-medium text-destructive">Mailbox data could not be shown.</p>
      <p className="mt-1 text-sm leading-relaxed">
        This is the error state in the preview. Nothing was contacted, and no mailbox is connected.
      </p>
    </div>
  )
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="px-4 py-6">
      <p className="font-medium">{title}</p>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground">{detail}</p>
    </div>
  )
}
