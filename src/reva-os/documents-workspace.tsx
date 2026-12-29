import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  FileImage,
  FileText,
  Maximize2,
  Minimize2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import {
  DOCUMENT_CATEGORIES,
  documentActivityHistory,
  documentAnalysisForVersion,
  documentDisplayTitle,
  documentFileKindLabel,
  documentFileRequestUrl,
  documentKpis,
  documentOriginalFileName,
  documentReviewDecisions,
  documentRevisionCommentHint,
  documentRevisionCommentReady,
  documentStatusTone,
  documentVersionRecord,
  filterWorkspaceDocuments,
  latestDocumentRevisionComment,
  migrateDocumentRecord,
  nextDocumentResponsible,
  uniqueWorkspaceDocuments,
  type DocumentFilter,
} from "@/reva-os/document-center"
import { previewSupported } from "@/reva-os/document-storage"
import { CONTRACT_LEGAL_DISCLAIMER, findingsReviewQueue, migrateContractIntelligence } from "@/reva-os/contract-intelligence"
import { hasPermission } from "@/reva-os/permissions"
import type { RunAction } from "@/reva-os/review-form"
import type { ContractFinding, DocumentCategory, DocumentRecord, OsState } from "@/reva-os/types"

const fieldClass =
  "h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--desk)] px-3 text-sm text-[var(--ink)] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--reva-blue)]"

const FILTERS: { id: DocumentFilter; label: string }[] = [
  { id: "all", label: "All documents" },
  { id: "missing", label: "Missing" },
  { id: "uploaded", label: "Uploaded" },
  { id: "review", label: "In review" },
  { id: "revision", label: "Revision required" },
  { id: "approved", label: "Approved" },
]

type DetailTab = "preview" | "analysis" | "review" | "history"

function personName(state: OsState, id: string | null | undefined) {
  if (!id) return "—"
  return state.people.find((row) => row.id === id)?.name ?? id
}

function statusColor(status: DocumentRecord["status"]) {
  const tone = documentStatusTone(status)
  if (tone === "ok") return "var(--status-ok)"
  if (tone === "warn") return "var(--status-warn)"
  return "var(--ink-soft)"
}

async function fileToBase64(file: File) {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ""
  for (const value of bytes) binary += String.fromCharCode(value)
  return btoa(binary)
}

function FileKindIcon({ document, version }: { document: DocumentRecord; version?: number | null }) {
  const label = documentFileKindLabel(document, version)
  const Icon = label === "Image" ? FileImage : label === "PDF" || label === "DOCX" || label === "Text" ? FileText : File
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--desk)] text-[var(--ink-soft)]" aria-hidden="true">
      <Icon className="h-4 w-4" />
    </span>
  )
}

function StatusBadge({ status }: { status: DocumentRecord["status"] }) {
  const color = statusColor(status)
  return <span className="inline-flex w-fit rounded-full border px-2 py-0.5 text-xs font-medium" style={{ color, borderColor: color }}>{status}</span>
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = "secondary",
  describedBy,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  tone?: "primary" | "secondary"
  describedBy?: string
}) {
  const className = tone === "primary"
    ? "h-10 rounded-full bg-[var(--reva-blue)] px-3.5 text-sm font-medium text-white disabled:opacity-60"
    : "h-10 rounded-full border border-[var(--line)] px-3.5 text-sm disabled:opacity-60"
  return (
    <button type="button" className={className} onClick={onClick} disabled={disabled} aria-describedby={describedBy}>
      {children}
    </button>
  )
}

function CollapsibleSection({ title, defaultOpen = true, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  return (
    <details className="rounded-2xl border border-[var(--line)] bg-[var(--desk)] p-3" open={defaultOpen}>
      <summary className="cursor-pointer text-sm font-medium text-[var(--ink)]">{title}</summary>
      <div className="mt-3 grid gap-3">{children}</div>
    </details>
  )
}

export function DocumentsWorkspace({
  state,
  run,
  accessToken,
  onReload,
}: {
  state: OsState
  run: RunAction
  accessToken: string
  onReload: () => Promise<void>
}) {
  const [filter, setFilter] = useState<DocumentFilter>("all")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("")
  const [dealId, setDealId] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [listShare, setListShare] = useState(42)
  const splitRef = useRef<HTMLDivElement | null>(null)
  const kpis = documentKpis(state)
  const findingsQueue = findingsReviewQueue(state)
  const deals = state.deals.filter((row) => row.clientId === state.selectedClientId)
  const rows = useMemo(
    () => filterWorkspaceDocuments(state, { search, category, dealId, status: filter }),
    [state, search, category, dealId, filter],
  )
  const selected = uniqueWorkspaceDocuments(state).find((row) => row.id === selectedId) ?? null
  const canUpload = hasPermission(state, "documents")
  const compactList = Boolean(selected)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function startResize(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    const host = splitRef.current
    if (!host) return
    const startX = event.clientX
    const startShare = listShare
    const width = host.getBoundingClientRect().width
    function onMove(moveEvent: PointerEvent) {
      const next = startShare + ((moveEvent.clientX - startX) / width) * 100
      setListShare(Math.min(62, Math.max(28, next)))
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Document Center</h1>
          <p className="mt-0.5 max-w-2xl text-sm text-[var(--ink-soft)]">
            Deal files for this workspace. Each document keeps its own ID, even when filenames match.
          </p>
        </div>
        {canUpload ? (
          <button type="button" className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white" onClick={() => setUploading(true)}>
            <Upload className="h-4 w-4" />
            Upload document
          </button>
        ) : (
          <p className="text-sm text-[var(--status-warn)]">The current sandbox role does not have documents permission in the active workspace configuration.</p>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <KpiButton label="Documents" value={kpis.total} onClick={() => setFilter("all")} />
        <KpiButton label="In review" value={kpis.review} tone="warn" onClick={() => setFilter("review")} />
        <KpiButton label="Revision required" value={kpis.revision} tone="warn" onClick={() => setFilter("revision")} />
        <KpiButton label="Missing" value={kpis.missing} tone="warn" onClick={() => setFilter("missing")} />
        <KpiButton label="Findings to review" value={findingsQueue.length} tone="warn" onClick={() => { if (findingsQueue[0]) setSelectedId(findingsQueue[0].document.id) }} />
      </div>

      {findingsQueue.length > 0 ? (
        <details className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium">AI findings waiting for review · {findingsQueue.length}</summary>
          <p className="mt-2 text-sm text-[var(--ink-soft)]">Open a document to confirm, correct, or reject findings. This is not a legal review.</p>
          <div className="mt-3 grid gap-2">
            {findingsQueue.slice(0, 8).map(({ document, finding }) => (
              <button key={finding.id} type="button" className="rounded-xl border border-[var(--line)] px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]" onClick={() => setSelectedId(document.id)}>
                <span className="font-medium">{documentDisplayTitle(document)}</span>
                <span className="text-[var(--ink-soft)]"> · {document.id} · {finding.label}</span>
              </button>
            ))}
          </div>
        </details>
      ) : null}

      <div className="grid gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3">
        <div className="grid gap-2 md:grid-cols-4">
          <input className={fieldClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, filename, ID, or deal" aria-label="Search documents" />
          <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {DOCUMENT_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
          <select className={fieldClass} value={dealId} onChange={(event) => setDealId(event.target.value)} aria-label="Filter by deal">
            <option value="">All deals</option>
            {deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.id}</option>)}
          </select>
          <select className={fieldClass} value={filter} onChange={(event) => setFilter(event.target.value as DocumentFilter)} aria-label="Filter by status">
            {FILTERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>
      </div>

      <div ref={splitRef} className={`grid min-h-[32rem] gap-0 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] ${selected ? "lg:grid-cols-[minmax(16rem,var(--doc-list))_0.5rem_minmax(22rem,1fr)]" : ""}`} style={selected ? { ["--doc-list" as string]: `${listShare}%` } : undefined}>
        <div className={`min-w-0 ${selected ? "hidden lg:block" : ""}`}>
          <DocumentList
            state={state}
            rows={rows}
            selectedId={selectedId}
            compact={compactList}
            onSelect={setSelectedId}
          />
        </div>
        {selected ? (
          <>
            <button
              type="button"
              aria-label="Resize document list"
              className="hidden cursor-col-resize bg-[var(--line)] lg:block"
              onPointerDown={startResize}
            />
            <DocumentDetailsPanel
              key={`${selected.id}:${selected.version}`}
              state={state}
              document={selected}
              run={run}
              accessToken={accessToken}
              onReload={onReload}
              onClose={() => setSelectedId(null)}
            />
          </>
        ) : null}
      </div>

      {uploading ? <UploadDrawer state={state} accessToken={accessToken} onClose={() => setUploading(false)} onUploaded={async (documentId) => { setUploading(false); await onReload(); if (documentId) setSelectedId(documentId) }} /> : null}
    </section>
  )
}

function DocumentList({
  state,
  rows,
  selectedId,
  compact,
  onSelect,
}: {
  state: OsState
  rows: DocumentRecord[]
  selectedId: string | null
  compact: boolean
  onSelect: (id: string) => void
}) {
  const columns = compact
    ? "lg:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem]"
    : "xl:grid-cols-[2.25rem_minmax(0,1.5fr)_7rem_6.5rem_8.5rem_4.5rem_7.5rem_8.5rem_6.5rem]"
  return (
    <div className="h-full overflow-auto">
      <div className={`hidden gap-3 border-b border-[var(--line)] px-3 py-2 text-xs font-medium text-[var(--ink-soft)] ${compact ? "lg:grid" : "xl:grid"} ${columns}`}>
        <span className="sr-only">Type</span>
        <span>Document</span>
        {compact ? <span>Status</span> : (
          <>
            <span>Deal</span>
            <span>Category</span>
            <span>Status</span>
            <span>Version</span>
            <span>Responsible</span>
            <span>Updated</span>
            <span>ID</span>
          </>
        )}
      </div>
      {rows.length === 0 ? <p className="px-4 py-8 text-sm text-[var(--ink-soft)]">No documents match this view.</p> : null}
      {rows.map((document) => {
        const title = documentDisplayTitle(document)
        const original = documentOriginalFileName(document)
        return (
          <button
            key={`${document.clientId}:${document.id}`}
            type="button"
            className={`grid w-full gap-2 border-b border-[var(--line)] px-3 py-2.5 text-left last:border-b-0 hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--reva-blue)] ${compact ? "lg:grid-cols-[2.25rem_minmax(0,1fr)_6.5rem] lg:items-center" : "xl:grid-cols-[2.25rem_minmax(0,1.5fr)_7rem_6.5rem_8.5rem_4.5rem_7.5rem_8.5rem_6.5rem] xl:items-center"} ${selectedId === document.id ? "bg-[var(--surface-2)]" : ""}`}
            onClick={() => onSelect(document.id)}
          >
            <FileKindIcon document={document} />
            <span className="min-w-0">
              <span className="block truncate font-medium text-[var(--ink)]">{title}</span>
              <span className="block truncate text-xs text-[var(--ink-soft)]">{original !== title ? `${original} · ` : ""}{document.id} · {document.dealId}</span>
            </span>
            {compact ? <StatusBadge status={document.status} /> : (
              <>
                <span className="text-sm">{document.dealId}</span>
                <span className="truncate text-sm text-[var(--ink-soft)]">{document.category}</span>
                <StatusBadge status={document.status} />
                <span className="text-sm">{document.version || "—"}</span>
                <span className="truncate text-sm text-[var(--ink-soft)]">{nextDocumentResponsible(state, document)}</span>
                <span className="text-sm text-[var(--ink-soft)]">{document.updatedAt.slice(0, 10)}</span>
                <span className="text-xs text-[var(--ink-soft)]">{document.id}</span>
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}

function FindingCard({ finding }: { finding: ContractFinding }) {
  return (
    <article className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">
      <p className="font-medium">{finding.label}</p>
      <p className="mt-1">{finding.detail}</p>
      <p className="mt-1 text-xs text-[var(--ink-soft)]">{finding.confidence} · {finding.status.replaceAll("_", " ")} · {finding.documentId} · version {finding.version}</p>
      <p className="mt-1 text-xs text-[var(--ink-soft)]">Evidence: {finding.evidence}</p>
      {finding.correctedValue ? <p className="mt-1">Corrected value: {finding.correctedValue}</p> : null}
      {finding.reviewComment ? <p className="mt-1">Review comment: {finding.reviewComment}</p> : null}
    </article>
  )
}

function KpiButton({ label, value, onClick, tone }: { label: string; value: number; onClick: () => void; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "var(--status-bad)" : tone === "warn" ? "var(--status-warn)" : "var(--ink)"
  return (
    <button type="button" className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-left hover:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--reva-blue)]" onClick={onClick}>
      <p className="text-xs text-[var(--ink-soft)]">{label}</p>
      <p className="mt-0.5 text-xl font-semibold" style={{ color }}>{value}</p>
    </button>
  )
}

function UploadDrawer({
  state,
  accessToken,
  onClose,
  onUploaded,
  documentId,
}: {
  state: OsState
  accessToken: string
  onClose: () => void
  onUploaded: (documentId?: string) => Promise<void>
  documentId?: string
}) {
  const deals = state.deals.filter((row) => row.clientId === state.selectedClientId)
  const [dealId, setDealId] = useState(deals[0]?.id ?? "")
  const [category, setCategory] = useState<DocumentCategory | "">("")
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const missingDeal = !documentId && !dealId
  const missingCategory = !documentId && !category
  const missingFile = !file

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-5 shadow-xl md:max-w-xl" aria-label="Upload document">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold">{documentId ? "Upload a new version" : "Upload document"}</h2>
        <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm" onClick={onClose}>Close</button>
      </div>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">Use a fictional PDF, DOCX, JPEG, PNG, or WEBP file. Maximum size 8 MB. Files are stored privately and never executed.</p>
      <form className="mt-4 grid gap-3" onSubmit={(event) => {
        event.preventDefault()
        if (missingDeal || missingCategory || missingFile || !file) return
        setSubmitting(true)
        setError(null)
        void fileToBase64(file).then(async (contentBase64) => {
          const response = await fetch("/api/reva-os/documents/upload", {
            method: "POST",
            headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              dealId,
              category,
              fileName: file.name,
              mimeType: file.type,
              contentBase64,
              documentId,
            }),
          })
          const body = await response.json() as { ok: boolean; error?: string; state?: OsState }
          if (!response.ok || !body.ok) throw new Error(body.error || "The document upload failed.")
          const created = body.state?.documents.find((row) => row.clientId === state.selectedClientId && row.sanitizedFileName === file.name.replace(/[^\w.\- ()]/g, "_"))
          await onUploaded(documentId ?? created?.id)
        }).catch((err: unknown) => setError(err instanceof Error ? err.message : "The document upload failed.")).finally(() => setSubmitting(false))
      }}>
        {!documentId ? (
          <>
            <label className="grid gap-1 text-sm">
              Deal
              <select className={fieldClass} value={dealId} onChange={(event) => setDealId(event.target.value)} aria-label="Associated deal">
                <option value="">Select a deal</option>
                {deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.id} · {deal.address}</option>)}
              </select>
              {missingDeal ? <span className="text-[var(--status-warn)]">Select a deal in this workspace.</span> : null}
            </label>
            <label className="grid gap-1 text-sm">
              Category
              <select className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)} aria-label="Document category">
                <option value="">Select a category</option>
                {DOCUMENT_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
              </select>
              {missingCategory ? <span className="text-[var(--status-warn)]">Select a document category.</span> : null}
            </label>
          </>
        ) : null}
        <label className="grid gap-1 text-sm">
          File
          <input className={fieldClass} type="file" accept=".pdf,.docx,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          {missingFile ? <span className="text-[var(--status-warn)]">Choose a PDF, DOCX, or approved image file.</span> : null}
        </label>
        {error ? <p className="text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
        <button type="submit" disabled={submitting || missingDeal || missingCategory || missingFile} className="h-11 rounded-full bg-[var(--reva-blue)] px-4 text-sm font-medium text-white disabled:opacity-60">
          {submitting ? "Uploading…" : "Upload"}
        </button>
      </form>
    </aside>
  )
}

function DocumentDetailsPanel({
  state,
  document,
  run,
  accessToken,
  onReload,
  onClose,
}: {
  state: OsState
  document: DocumentRecord
  run: RunAction
  accessToken: string
  onReload: () => Promise<void>
  onClose: () => void
}) {
  const migrated = migrateDocumentRecord(document)
  const [tab, setTab] = useState<DetailTab>("preview")
  const [viewedVersion, setViewedVersion] = useState(migrated.version)
  const [comment, setComment] = useState("")
  const [reviewComment, setReviewComment] = useState("")
  const [findingComment, setFindingComment] = useState("")
  const [correctedValue, setCorrectedValue] = useState("")
  const [followUpComment, setFollowUpComment] = useState("")
  const [assignedTo, setAssignedTo] = useState("")
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewState, setPreviewState] = useState<"idle" | "loading" | "ready" | "error">("idle")
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [versionUpload, setVersionUpload] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [page, setPage] = useState(1)
  const intelligence = migrateContractIntelligence(migrated.intelligence)
  const viewingCurrent = viewedVersion === migrated.version
  const versionMeta = documentVersionRecord(migrated, viewedVersion)
  const analysis = documentAnalysisForVersion(migrated, viewedVersion)
  const vas = state.people.filter((row) => row.clientId === state.selectedClientId && row.role === "va")
  const canAnalyze = hasPermission(state, "documents") && migrated.status !== "Missing" && viewingCurrent
  const canReviewFindings = hasPermission(state, "documents") && viewingCurrent
  const canDecideFollowUp = (state.perspective === "client" || state.perspective === "csm") && (hasPermission(state, "approvals") || hasPermission(state, "tasks"))
  const revision = latestDocumentRevisionComment(migrated)
  const revisionHint = documentRevisionCommentHint(reviewComment)
  const activities = documentActivityHistory(state, migrated)
  const decisions = documentReviewDecisions(migrated)
  const actor = state.people.find((row) => row.clientId === state.selectedClientId && row.role === state.perspective)
  const canSubmit = hasPermission(state, "documents") && ["Uploaded", "Revision Required"].includes(migrated.status) && (state.perspective !== "va" || !migrated.uploadedBy || migrated.uploadedBy === actor?.id || !state.accessAccountId)
  const canDecide = (state.perspective === "client" || state.perspective === "csm") && hasPermission(state, "approvals") && migrated.status === "In Review" && actor?.id === migrated.reviewerId
  const canUploadVersion = hasPermission(state, "documents") && migrated.status !== "Missing" && migrated.status !== "In Review"
  const deniedReview = migrated.status === "In Review" && !canDecide
    ? (state.perspective === "va" ? "A VA cannot approve or request a revision." : `Only the designated reviewer, ${personName(state, migrated.reviewerId)}, can approve or request a revision for this submission.`)
    : null
  const previewKind = versionMeta?.kind ?? migrated.fileKind
  const previewMime = versionMeta?.mimeType ?? migrated.mimeType
  const previewName = versionMeta?.fileName ?? documentOriginalFileName(migrated)
  const canPreview = previewSupported(previewKind, previewMime) || previewKind === "legacy-text" || Boolean(!versionMeta?.storageId && migrated.content)

  useEffect(() => {
    let objectUrl: string | null = null
    setPreviewUrl(null)
    setPreviewError(null)
    if (migrated.status === "Missing") {
      setPreviewState("idle")
      return
    }
    if (!canPreview) {
      setPreviewState("idle")
      return
    }
    setPreviewState("loading")
    void fetch(documentFileRequestUrl(migrated.id, viewedVersion), {
      headers: { Authorization: `Bearer ${accessToken}` },
    }).then(async (response) => {
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Preview failed." })) as { error?: string }
        throw new Error(body.error || "Preview failed.")
      }
      const blob = await response.blob()
      objectUrl = URL.createObjectURL(blob)
      setPreviewUrl(objectUrl)
      setPreviewState("ready")
    }).catch((err: unknown) => {
      setPreviewState("error")
      setPreviewError(err instanceof Error ? err.message : "Preview failed.")
    })
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [accessToken, canPreview, migrated.content, migrated.id, migrated.status, viewedVersion])

  async function download() {
    const response = await fetch(documentFileRequestUrl(migrated.id, viewedVersion, true), {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "Download failed." })) as { error?: string }
      setError(body.error || "Download failed.")
      return
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = window.document.createElement("a")
    link.href = url
    link.download = previewName
    link.click()
    URL.revokeObjectURL(url)
  }

  function analyze() {
    setAnalyzing(true)
    setError(null)
    void fetch("/api/reva-os/documents/analyze", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: migrated.id }),
    }).then(async (response) => {
      const body = await response.json() as { ok: boolean; error?: string }
      if (!response.ok || !body.ok) throw new Error(body.error || "Document analysis failed.")
      await onReload()
      setNotice("Mock analysis finished. Review the extracted fields and findings. This is not a legal determination.")
      setTab("analysis")
    }).catch((err: unknown) => setError(err instanceof Error ? err.message : "Document analysis failed.")).finally(() => setAnalyzing(false))
  }

  const viewer = (
    <DocumentViewer
      document={migrated}
      previewUrl={previewUrl}
      previewState={previewState}
      previewError={previewError}
      previewKind={previewKind}
      previewName={previewName}
      zoom={zoom}
      page={page}
      expanded={expanded}
      onZoom={setZoom}
      onPage={setPage}
      onExpand={() => setExpanded((value) => !value)}
      onDownload={() => void download()}
    />
  )

  return (
    <section className="flex min-h-[32rem] min-w-0 flex-col bg-[var(--surface)]" aria-label={`${migrated.id} details`}>
      <div className="border-b border-[var(--line)] px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <FileKindIcon document={migrated} version={viewedVersion} />
            <div className="min-w-0">
              <p className="text-xs text-[var(--ink-soft)]">{migrated.id} · {migrated.dealId}</p>
              <h2 className="truncate text-lg font-semibold">{documentDisplayTitle(migrated)}</h2>
              <p className="truncate text-sm text-[var(--ink-soft)]">{previewName} · {migrated.category}</p>
            </div>
          </div>
          <button type="button" className="rounded-full border border-[var(--line)] px-3 py-2 text-sm lg:hidden" onClick={onClose}>Back</button>
          <button type="button" className="hidden rounded-full border border-[var(--line)] px-3 py-2 text-sm lg:inline-flex" onClick={onClose}>Close</button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge status={migrated.status} />
          <span className="text-[var(--ink-soft)]">Version {viewedVersion}{viewingCurrent ? " · current" : " · previous"}</span>
          <span className="text-[var(--ink-soft)]">{nextDocumentResponsible(state, migrated)}</span>
        </div>
        {revision ? <p className="mt-2 text-sm">{revision.missing ? revision.text : `Revision comment: ${revision.text}`}</p> : null}
        {!viewingCurrent ? <p className="mt-2 text-sm text-[var(--status-warn)]">You are viewing a previous version. Review and analysis actions apply to the current version.</p> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          {canAnalyze ? <ActionButton tone="primary" disabled={analyzing} onClick={analyze}>{analyzing ? "Analyzing…" : "Analyze Document"}</ActionButton> : null}
          {migrated.status !== "Missing" ? <ActionButton onClick={() => void download()}><span className="inline-flex items-center gap-1.5"><Download className="h-4 w-4" />Download</span></ActionButton> : null}
          {canUploadVersion ? <ActionButton onClick={() => setVersionUpload(true)}>Upload new version</ActionButton> : null}
          {canSubmit ? (
            <ActionButton tone="primary" onClick={() => {
              void run({ type: "submitDocument", documentId: migrated.id, comment }).then((result) => {
                if (!result.ok) setError(result.error)
                else setNotice("Submitted for review.")
              })
            }}>Submit for review</ActionButton>
          ) : null}
          {canDecide ? (
            <>
              <ActionButton tone="primary" onClick={() => {
                void run({ type: "decideDocumentReview", documentId: migrated.id, decision: "Approved", comment: reviewComment }).then((result) => {
                  if (!result.ok) setError(result.error)
                  else setNotice("Document approved.")
                })
              }}>Approve</ActionButton>
              <ActionButton
                disabled={!documentRevisionCommentReady(reviewComment)}
                describedBy="document-revision-comment-hint"
                onClick={() => {
                  void run({ type: "decideDocumentReview", documentId: migrated.id, decision: "Revision Required", comment: reviewComment }).then((result) => {
                    if (!result.ok) setError(result.error)
                    else setNotice("Revision requested.")
                  })
                }}
              >Request revision</ActionButton>
            </>
          ) : null}
        </div>
        {canDecide && !documentRevisionCommentReady(reviewComment) ? (
          <p id="document-revision-comment-hint" className="mt-2 text-sm text-[var(--ink-soft)]" role="status">
            {revisionHint ?? "Request revision needs a reviewer comment of at least 8 characters."} Type the comment on the Review tab.
          </p>
        ) : canDecide ? (
          <p id="document-revision-comment-hint" className="mt-2 text-sm text-[var(--ink-soft)]">This comment is long enough to request a revision. Approve does not need a comment.</p>
        ) : null}
        {deniedReview ? <p className="mt-2 text-sm text-[var(--status-warn)]">{deniedReview}</p> : null}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] px-4 py-2">
        {([["preview", "Preview"], ["analysis", "AI Analysis"], ["review", "Review"], ["history", "History"]] as const).map(([id, label]) => (
          <button key={id} type="button" className={`rounded-full border px-3 py-1.5 text-sm ${tab === id ? "border-[var(--reva-blue)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`} onClick={() => { setTab(id); setExpanded(false) }}>
            {label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "preview" ? viewer : null}

        {tab === "analysis" ? (
          <div className="grid gap-3">
            <p className="text-sm text-[var(--ink-soft)]">{CONTRACT_LEGAL_DISCLAIMER}</p>
            <p className="text-sm text-[var(--ink-soft)]">Extracted fields stay attached to {migrated.id} version {viewedVersion}. Original files are preserved.</p>
            {intelligence.ocrRequired && viewingCurrent ? <p className="text-sm text-[var(--status-warn)]">OCR is required before these fields can be confirmed.</p> : null}
            {viewingCurrent && intelligence.extractionStatus === "needs_re_review" ? <p className="text-sm text-[var(--status-warn)]">A new document version was uploaded. Re-run analysis before relying on earlier findings.</p> : null}
            <CollapsibleSection title="Extracted information">
              {analysis.fields.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No extracted information is stored for this version yet. Use Analyze Document on the current version.</p> : analysis.fields.map((field) => (
                <article key={`${field.documentId}-${field.version}-${field.key}`} className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">
                  <p className="font-medium">{field.label}</p>
                  <p className="mt-1">{field.value ?? "Missing"}</p>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">{field.confidence} · {field.documentId} · version {field.version}</p>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">Evidence: {field.evidence || "None"}</p>
                </article>
              ))}
              {viewingCurrent && intelligence.extractedText ? <pre className="whitespace-pre-wrap rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">{intelligence.extractedText}</pre> : null}
            </CollapsibleSection>
            <CollapsibleSection title="AI findings">
              {analysis.findings.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No AI findings are stored for this version.</p> : analysis.findings.map((finding) => (
                <FindingCard key={finding.id} finding={finding} />
              ))}
            </CollapsibleSection>
            <CollapsibleSection title="Review and verification">
              <p className="text-sm text-[var(--ink-soft)]">Confirm, correct, or reject each finding. Corrections need the new value and a comment of at least 8 characters.</p>
              {viewingCurrent && intelligence.lastAnalyzedVersion !== migrated.version && intelligence.extractionStatus === "needs_re_review" ? <p className="text-sm text-[var(--status-warn)]">Re-analyze this version before reviewing findings.</p> : null}
              {!viewingCurrent ? <p className="text-sm text-[var(--ink-soft)]">Finding review is available on the current version.</p> : null}
              {analysis.findings.filter((row) => row.kind !== "legal_disclaimer").length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No findings are waiting for verification.</p> : analysis.findings.filter((row) => row.kind !== "legal_disclaimer").map((finding) => (
                <article key={finding.id} className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">
                  <FindingCard finding={finding} />
                  {canReviewFindings && (finding.status === "pending_review" || finding.status === "needs_re_review") && intelligence.lastAnalyzedVersion === migrated.version ? (
                    <>
                      <label className="grid gap-1">
                        Corrected value
                        <input className={fieldClass} value={correctedValue} onChange={(event) => setCorrectedValue(event.target.value)} />
                      </label>
                      <label className="grid gap-1">
                        Review comment
                        <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={findingComment} onChange={(event) => setFindingComment(event.target.value)} />
                      </label>
                      {findingComment.trim().length > 0 && findingComment.trim().length < 8 ? <p className="text-[var(--status-warn)]">Enter at least 8 characters to correct or reject a finding.</p> : null}
                      <div className="flex flex-wrap gap-2">
                        <ActionButton tone="primary" onClick={() => {
                          void run({ type: "reviewContractFinding", documentId: migrated.id, findingId: finding.id, decision: "confirmed", comment: findingComment }).then((result) => {
                            if (!result.ok) setError(result.error)
                            else { setNotice("Finding confirmed."); setFindingComment(""); setCorrectedValue("") }
                          })
                        }}>Confirm</ActionButton>
                        <ActionButton disabled={correctedValue.trim().length < 1 || findingComment.trim().length < 8} onClick={() => {
                          void run({ type: "reviewContractFinding", documentId: migrated.id, findingId: finding.id, decision: "corrected", correctedValue, comment: findingComment }).then((result) => {
                            if (!result.ok) setError(result.error)
                            else { setNotice("Finding corrected."); setFindingComment(""); setCorrectedValue("") }
                          })
                        }}>Correct</ActionButton>
                        <ActionButton disabled={findingComment.trim().length < 8} onClick={() => {
                          void run({ type: "reviewContractFinding", documentId: migrated.id, findingId: finding.id, decision: "rejected", comment: findingComment }).then((result) => {
                            if (!result.ok) setError(result.error)
                            else { setNotice("Finding rejected."); setFindingComment(""); setCorrectedValue("") }
                          })
                        }}>Reject</ActionButton>
                      </div>
                    </>
                  ) : null}
                </article>
              ))}
            </CollapsibleSection>
            <CollapsibleSection title="Proposed follow-up actions">
              <p className="text-sm text-[var(--ink-soft)]">Proposed deadlines and tasks stay pending until a Client or CSM approves them. Approval creates a workspace task.</p>
              {analysis.proposals.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No proposed follow-up tasks are stored for this version.</p> : analysis.proposals.map((proposal) => (
                <article key={proposal.id} className="grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm">
                  <p className="font-medium">{proposal.title}</p>
                  <p>{proposal.description}</p>
                  <p className="text-xs text-[var(--ink-soft)]">{proposal.status.replaceAll("_", " ")} · {proposal.documentId} · version {proposal.version}{proposal.dueAt ? ` · ${proposal.dueAt.slice(0, 10)}` : ""}</p>
                  {proposal.createdTaskId ? <p>Created task {proposal.createdTaskId}</p> : null}
                  {canDecideFollowUp && viewingCurrent && proposal.status === "pending_approval" ? (
                    <>
                      <label className="grid gap-1">
                        Assign to VA
                        <select className={fieldClass} value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)}>
                          <option value="">Use the deal VA</option>
                          {vas.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">
                        Decision comment
                        <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={followUpComment} onChange={(event) => setFollowUpComment(event.target.value)} />
                      </label>
                      {followUpComment.trim().length > 0 && followUpComment.trim().length < 8 ? <p className="text-[var(--status-warn)]">Enter at least 8 characters to reject a proposed follow-up.</p> : null}
                      <div className="flex flex-wrap gap-2">
                        <ActionButton tone="primary" onClick={() => {
                          void run({ type: "decideProposedFollowUp", documentId: migrated.id, proposalId: proposal.id, decision: "approved", comment: followUpComment, assignedTo: assignedTo || undefined }).then((result) => {
                            if (!result.ok) setError(result.error)
                            else { setNotice("Follow-up approved and task created."); setFollowUpComment("") }
                          })
                        }}>Approve and create task</ActionButton>
                        <ActionButton disabled={followUpComment.trim().length < 8} onClick={() => {
                          void run({ type: "decideProposedFollowUp", documentId: migrated.id, proposalId: proposal.id, decision: "rejected", comment: followUpComment }).then((result) => {
                            if (!result.ok) setError(result.error)
                            else { setNotice("Proposed follow-up rejected."); setFollowUpComment("") }
                          })
                        }}>Reject proposal</ActionButton>
                      </div>
                    </>
                  ) : null}
                  {proposal.status === "pending_approval" && !canDecideFollowUp ? <p className="text-[var(--status-warn)]">Only an authorized Client or CSM can approve or reject this proposed follow-up.</p> : null}
                </article>
              ))}
            </CollapsibleSection>
          </div>
        ) : null}

        {tab === "review" ? (
          <div className="grid gap-3">
            <article className="rounded-2xl border border-[var(--line)] p-3 text-sm">
              <p className="font-medium">Submission status</p>
              <p className="mt-1">{migrated.status}</p>
              <p className="mt-1 text-[var(--ink-soft)]">Designated reviewer: {personName(state, migrated.reviewerId)}</p>
              <p className="mt-1 text-[var(--ink-soft)]">Submitted by: {personName(state, migrated.submittedBy)}</p>
            </article>
            {(migrated.comments ?? []).length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No comments are recorded on this document.</p> : (migrated.comments ?? []).map((row) => (
              <article key={row.id} className="rounded-xl border border-[var(--line)] p-3 text-sm">
                <p className="font-medium">{personName(state, row.authorId)} · {row.kind}</p>
                <p className="mt-1 whitespace-pre-wrap">{row.text}</p>
                <p className="mt-1 text-xs text-[var(--ink-soft)]">{row.createdAt}</p>
              </article>
            ))}
            {migrated.status === "Revision Required" && !(migrated.comments ?? []).some((row) => row.kind === "revision") ? <p className="text-sm">Revision feedback was not recorded on this historical document.</p> : null}
            <label className="grid gap-1 text-sm">
              Add a comment
              <textarea className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm" value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
            <ActionButton disabled={comment.trim().length < 2} onClick={() => {
              void run({ type: "addDocumentComment", documentId: migrated.id, comment }).then((result) => {
                if (!result.ok) setError(result.error)
                else { setComment(""); setNotice("Comment saved.") }
              })
            }}>Save comment</ActionButton>
            {canDecide ? (
              <div className="grid gap-2">
                <label className="grid gap-1 text-sm">
                  Reviewer comment
                  <textarea
                    className="min-h-20 rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm"
                    value={reviewComment}
                    onChange={(event) => setReviewComment(event.target.value)}
                    aria-describedby="document-revision-comment-hint"
                    placeholder="Explain what needs to change. At least 8 characters to request a revision."
                  />
                </label>
                {revisionHint ? (
                  <p className="text-sm text-[var(--ink-soft)]" role="status">{revisionHint}</p>
                ) : (
                  <p className="text-sm text-[var(--ink-soft)]">This comment is long enough to request a revision. Approve does not need a comment.</p>
                )}
              </div>
            ) : null}
            {canUploadVersion ? <ActionButton onClick={() => setVersionUpload(true)}>Upload new version</ActionButton> : null}
          </div>
        ) : null}

        {tab === "history" ? (
          <div className="grid gap-3">
            <CollapsibleSection title="Versions">
              {(migrated.versions ?? []).length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No version history is recorded.</p> : [...(migrated.versions ?? [])].reverse().map((row) => (
                <button
                  key={`${migrated.id}-v${row.version}`}
                  type="button"
                  className={`rounded-xl border p-3 text-left text-sm ${viewedVersion === row.version ? "border-[var(--reva-blue)] bg-[var(--surface-2)]" : "border-[var(--line)]"}`}
                  onClick={() => { setViewedVersion(row.version); setTab("preview"); setPage(1) }}
                >
                  <p className="font-medium">Version {row.version}{row.version === migrated.version ? " · current" : " · previous"}</p>
                  <p className="text-[var(--ink-soft)]">{row.fileName} · {personName(state, row.uploadedBy)} · {row.uploadedAt.slice(0, 10)}</p>
                </button>
              ))}
            </CollapsibleSection>
            <CollapsibleSection title="Previous analyses">
              {(intelligence.analysisHistory ?? []).filter((row) => row.documentId === migrated.id).length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No analysis history is recorded.</p> : (intelligence.analysisHistory ?? []).filter((row) => row.documentId === migrated.id).map((runRow) => (
                <article key={runRow.id} className="rounded-xl border border-[var(--line)] p-3 text-sm">
                  <p className="font-medium">{runRow.id} · version {runRow.version} · {runRow.mode}</p>
                  <p className="text-[var(--ink-soft)]">{runRow.completedAt} · OCR {runRow.ocrRequired ? "required" : "not required"} · external calls {runRow.externalCalls}</p>
                  <p className="mt-1">{runRow.notes.join(" ")}</p>
                </article>
              ))}
            </CollapsibleSection>
            <CollapsibleSection title="Review decisions">
              {decisions.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No review decisions are recorded on this document.</p> : decisions.map((row) => (
                <article key={row.id} className="rounded-xl border border-[var(--line)] p-3 text-sm">
                  <p className="font-medium">{personName(state, row.authorId)} · {row.kind}</p>
                  <p className="mt-1 whitespace-pre-wrap">{row.text}</p>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">{row.createdAt}</p>
                </article>
              ))}
              {migrated.status === "Revision Required" && !(migrated.comments ?? []).some((row) => row.kind === "revision") ? <p className="text-sm">Revision feedback was not recorded on this historical document.</p> : null}
            </CollapsibleSection>
            <CollapsibleSection title="Activity timeline">
              {activities.length === 0 ? <p className="text-sm text-[var(--ink-soft)]">No document activity is recorded.</p> : activities.map((row) => (
                <p key={row.id} className="text-sm">{row.createdAt.slice(0, 16).replace("T", " ")} · {row.text}</p>
              ))}
            </CollapsibleSection>
          </div>
        ) : null}

        {notice ? <p className="mt-3 text-sm text-[var(--status-ok)]">{notice}</p> : null}
        {error ? <p className="mt-3 text-sm text-[var(--status-bad)]" role="alert">{error}</p> : null}
      </div>

      {expanded ? (
        <div className="fixed inset-0 z-50 grid bg-[var(--desk)] p-4">
          <div className="flex items-center justify-between gap-3 pb-3">
            <p className="font-medium">{documentDisplayTitle(migrated)} · version {viewedVersion}</p>
            <ActionButton onClick={() => setExpanded(false)}><span className="inline-flex items-center gap-1.5"><Minimize2 className="h-4 w-4" />Close expanded preview</span></ActionButton>
          </div>
          <div className="min-h-0 overflow-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3">{viewer}</div>
        </div>
      ) : null}

      {versionUpload ? <UploadDrawer state={state} accessToken={accessToken} documentId={migrated.id} onClose={() => setVersionUpload(false)} onUploaded={async () => { setVersionUpload(false); await onReload() }} /> : null}
    </section>
  )
}

function DocumentViewer({
  document,
  previewUrl,
  previewState,
  previewError,
  previewKind,
  previewName,
  zoom,
  page,
  expanded,
  onZoom,
  onPage,
  onExpand,
  onDownload,
}: {
  document: DocumentRecord
  previewUrl: string | null
  previewState: "idle" | "loading" | "ready" | "error"
  previewError: string | null
  previewKind: DocumentRecord["fileKind"]
  previewName: string
  zoom: number
  page: number
  expanded: boolean
  onZoom: (value: number) => void
  onPage: (value: number) => void
  onExpand: () => void
  onDownload: () => void
}) {
  const pdfSrc = previewUrl && previewKind === "pdf" ? `${previewUrl}#page=${page}&zoom=${zoom}` : previewUrl
  return (
    <div className="grid gap-3">
      {document.status === "Missing" ? <p className="text-sm text-[var(--status-warn)]">This required document is still missing.</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton disabled={zoom <= 60} onClick={() => onZoom(Math.max(60, zoom - 10))}><span className="inline-flex items-center gap-1"><ZoomOut className="h-4 w-4" />Zoom out</span></ActionButton>
        <span className="text-sm text-[var(--ink-soft)]">{zoom}%</span>
        <ActionButton disabled={zoom >= 180} onClick={() => onZoom(Math.min(180, zoom + 10))}><span className="inline-flex items-center gap-1"><ZoomIn className="h-4 w-4" />Zoom in</span></ActionButton>
        {previewKind === "pdf" ? (
          <>
            <ActionButton disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))}><span className="inline-flex items-center gap-1"><ChevronLeft className="h-4 w-4" />Previous page</span></ActionButton>
            <span className="text-sm text-[var(--ink-soft)]">Page {page}</span>
            <ActionButton onClick={() => onPage(page + 1)}><span className="inline-flex items-center gap-1">Next page<ChevronRight className="h-4 w-4" /></span></ActionButton>
          </>
        ) : null}
        <ActionButton onClick={onExpand}><span className="inline-flex items-center gap-1.5">{expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}{expanded ? "Exit expanded preview" : "Expand preview"}</span></ActionButton>
        {document.status !== "Missing" ? <ActionButton onClick={onDownload}>Download</ActionButton> : null}
      </div>
      {previewState === "loading" ? <p className="text-sm text-[var(--ink-soft)]">Loading preview…</p> : null}
      {previewState === "error" ? <p className="text-sm text-[var(--status-bad)]" role="alert">{previewError}</p> : null}
      {previewKind === "legacy-text" || (!document.storageId && document.content) ? <pre className="whitespace-pre-wrap rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3 text-sm">{document.content}</pre> : null}
      {previewState === "idle" && document.status !== "Missing" && previewKind !== "docx" && previewKind !== "legacy-text" && !previewUrl ? <p className="text-sm text-[var(--ink-soft)]">Preview is not available for this file. Download it to review the contents.</p> : null}
      {previewUrl && previewKind === "image" ? (
        <div className="overflow-auto rounded-xl border border-[var(--line)] bg-[var(--desk)] p-3">
          <img src={previewUrl} alt={previewName} className="mx-auto max-h-[36rem] rounded-lg" style={{ transform: `scale(${zoom / 100})`, transformOrigin: "top center" }} />
        </div>
      ) : null}
      {previewUrl && previewKind === "pdf" ? <iframe title={`${previewName} preview`} src={pdfSrc ?? undefined} className={`${expanded ? "h-[calc(100vh-10rem)]" : "h-[32rem]"} w-full rounded-xl border border-[var(--line)] bg-[var(--desk)]`} /> : null}
      {previewKind === "docx" ? <p className="text-sm text-[var(--ink-soft)]">DOCX preview is not available in the browser. Download the file to review it. The file is never executed.</p> : null}
    </div>
  )
}
