import type { DataMode } from "@/session"

export function Banners({ mode }: { mode: DataMode }) {
  return (
    <div>
      <p role="status" className="border-b px-4 py-2 text-sm">
        Preview only. No mailbox is connected.
      </p>
      {mode === "example" ? (
        <p role="status" className="border-b px-4 py-2 text-sm">
          Example layout. These rows are not your mailbox.
        </p>
      ) : null}
    </div>
  )
}
