import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { SUPPORTED_LABELS } from "@/labels"
import { controlClass } from "@/lib/control"
import { TIMEZONES, formatWhen } from "@/lib/time"
import { deriveMetrics } from "@/lib/metrics"
import { useSession } from "@/session"
import { ThemeSelect } from "@/theme"

export function Settings() {
  const {
    mode,
    rows,
    syncRuns,
    timezone,
    setTimezone,
    hiddenLabels,
    toggleLabel,
    showEmail,
    setShowEmail,
    setMode,
  } = useSession()
  const metrics = deriveMetrics(rows, syncRuns)

  return (
    <section className="px-4 pt-4 pb-10">
      <h1 className="text-lg font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Preferences on this page are stored in this browser. They are not an account and they do not
        connect a mailbox.
      </p>

      <Block title="Preview state">
        <p className="text-sm leading-relaxed">
          The normal path is empty and disconnected. Example rows are not your mailbox.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setMode("disconnected")}>
            Show empty disconnected state
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setMode("example")}>
            View example layout
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setMode("loading")}>
            Show loading state
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setMode("error")}>
            Show error state
          </Button>
        </div>
      </Block>

      <Block title="Account">
        <p className="text-sm">Not signed in. This is a disconnected preview.</p>
      </Block>

      <Block title="Password and security">
        <p className="text-sm leading-relaxed">
          Accounts will be created by an administrator in Supabase. This app will not email
          invitations, password resets, or magic links. Multi-factor authentication will be
          administrator-approved later.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <Button type="button" variant="outline" size="sm" disabled>
            Change password
          </Button>
          <div className="flex items-center gap-2">
            <Switch id="mfa" disabled checked={false} />
            <Label htmlFor="mfa" className="text-sm font-normal text-muted-foreground">
              Multi-factor authentication
            </Label>
          </div>
        </div>
      </Block>

      <Block title="Timezone">
        <label className="grid max-w-xs gap-1 text-sm" htmlFor="timezone">
          Timezone
          <select
            id="timezone"
            className={controlClass}
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
      </Block>

      <Block title="Theme">
        <label className="grid max-w-xs gap-1 text-sm" htmlFor="settings-theme">
          Appearance
          <ThemeSelect id="settings-theme" />
        </label>
      </Block>

      <Block title="Integration">
        <p className="text-sm">Not connected</p>
      </Block>

      <Block title="Last successful synchronization">
        <p className="text-sm">
          {mode === "example" && metrics.lastSuccessAt
            ? formatWhen(metrics.lastSuccessAt, timezone, "Example timestamp: ")
            : "No successful sync yet"}
        </p>
        {mode === "example" ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Shown with the example layout. Not a sync of your mailbox.
          </p>
        ) : null}
      </Block>

      <Block title="How mail will arrive">
        <p className="max-w-3xl text-sm leading-relaxed">
          When a mailbox is linked later, an n8n workflow will send new mail into this app with an
          HTTPS POST. That step is not available in this build. There is no address here that accepts
          writes. The integration token will live only on the server and in n8n. It will not be placed
          in this frontend, and it is not a Vite environment variable.
        </p>
      </Block>

      <Block title="Token rotation">
        <p className="max-w-3xl text-sm leading-relaxed">
          Rotating the integration token will be an administrator action later. No secret is displayed
          in this app.
        </p>
      </Block>

      <Block title="Display preferences">
        <div className="flex items-center gap-2">
          <Switch
            id="show-email"
            checked={showEmail}
            onCheckedChange={(checked) => setShowEmail(checked)}
          />
          <Label htmlFor="show-email" className="font-normal">
            Show sender email on rows
          </Label>
        </div>
      </Block>

      <Block title="Label visibility">
        <p className="max-w-3xl text-sm leading-relaxed">
          Hidden labels stay out of the label list. Priority and department columns still show their
          values. A label that is not in this list still shows when a record has it. In the example
          layout, one row carries Field Ops so that behavior is visible.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {SUPPORTED_LABELS.map((label) => {
            const id = `label-${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`
            const visible = !hiddenLabels.includes(label)
            return (
              <li key={label} className="flex items-center justify-between gap-3 border px-3 py-2">
                <Label htmlFor={id} className="font-normal">
                  {label}
                </Label>
                <Switch
                  id={id}
                  checked={visible}
                  onCheckedChange={() => toggleLabel(label)}
                  aria-label={`${visible ? "Hide" : "Show"} ${label}`}
                />
              </li>
            )
          })}
        </ul>
      </Block>
      <Separator className="mt-8" />
    </section>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 border-t pt-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  )
}
