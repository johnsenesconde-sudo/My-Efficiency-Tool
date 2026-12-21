// Supabase auth, RLS, and the n8n ingest API are the next phase and are intentionally not in this build.
import { useState } from "react"
import { Banners } from "@/components/banners"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { controlClass } from "@/lib/control"
import { useSession } from "@/session"
import { ThemeSelect } from "@/theme"
import { ActionItems } from "@/views/action-items"
import { AllEmails } from "@/views/all-emails"
import { Drafts } from "@/views/drafts"
import { NeedsReview } from "@/views/needs-review"
import { Overview } from "@/views/overview"
import { Settings } from "@/views/settings"

const NAV = [
  { id: "overview", label: "Overview" },
  { id: "actions", label: "Action Items" },
  { id: "drafts", label: "Drafts" },
  { id: "review", label: "Needs Review" },
  { id: "mail", label: "All Emails" },
  { id: "settings", label: "Settings" },
] as const

type ViewId = (typeof NAV)[number]["id"]

export function AppShell() {
  const { mode, setMode, leave } = useSession()
  const [view, setView] = useState<ViewId>("overview")

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2">
        <p className="text-sm font-semibold tracking-[0.22em]">EFFICIENCY</p>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="example-layout" className="text-xs font-normal">
              View example layout
            </Label>
            <Switch
              id="example-layout"
              checked={mode === "example"}
              onCheckedChange={(checked) => setMode(checked ? "example" : "disconnected")}
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="shell-theme" className="text-xs text-muted-foreground">
              Theme
            </label>
            <ThemeSelect id="shell-theme" />
          </div>
          <Button type="button" variant="outline" size="sm" onClick={leave}>
            Log out
          </Button>
        </div>
      </header>
      <Banners mode={mode} />
      <div className="flex min-h-0 flex-1">
        <nav className="hidden w-48 shrink-0 border-r md:block" aria-label="Sections">
          <ul className="grid py-2">
            {NAV.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`w-full border-l-2 px-4 py-2 text-left text-sm focus-visible:ring-3 focus-visible:ring-ring ${
                    view === item.id
                      ? "border-foreground font-medium"
                      : "border-transparent text-muted-foreground"
                  }`}
                  aria-current={view === item.id ? "page" : undefined}
                  onClick={() => setView(item.id)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <main className="min-w-0 flex-1">
          <div className="border-b px-4 py-2 md:hidden">
            <label className="grid gap-1 text-xs font-medium" htmlFor="section">
              Section
              <select
                id="section"
                className={controlClass}
                value={view}
                onChange={(event) => setView(event.target.value as ViewId)}
              >
                {NAV.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {view === "overview" ? <Overview /> : null}
          {view === "actions" ? <ActionItems /> : null}
          {view === "drafts" ? <Drafts /> : null}
          {view === "review" ? <NeedsReview /> : null}
          {view === "mail" ? <AllEmails /> : null}
          {view === "settings" ? <Settings /> : null}
        </main>
      </div>
    </div>
  )
}
