import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeSelect } from "@/theme"
import { useSession } from "@/session"

const NOT_CONNECTED =
  "Sign-in is not connected yet. Accounts will be created by an administrator in Supabase, and this app will not email invitations or magic links."

export function LoginScreen() {
  const { enterPreview } = useSession()
  const [notice, setNotice] = useState(false)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setNotice(true)
  }

  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <p className="text-sm font-semibold tracking-[0.22em]">EFFICIENCY</p>
        <div className="flex items-center gap-2">
          <label htmlFor="login-theme" className="text-xs text-muted-foreground">
            Theme
          </label>
          <ThemeSelect id="login-theme" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="border px-5 py-6">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Local preview. Real sign-in is not connected in this build. There is no public sign-up.
          </p>
          <form className="mt-5 grid gap-3" onSubmit={onSubmit}>
            <div className="grid gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            <Button type="submit" variant="outline" className="mt-1">
              Sign in
            </Button>
          </form>
          {notice ? (
            <p role="status" className="mt-4 text-sm leading-relaxed">
              {NOT_CONNECTED}
            </p>
          ) : null}
          <div className="mt-6 border-t pt-5">
            <h2 className="text-sm font-medium">Workspace preview</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Opens the app shell without an account. No mailbox is connected.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <Button type="button" onClick={() => enterPreview("disconnected")}>
                Preview the workspace
              </Button>
              <Button type="button" variant="ghost" onClick={() => enterPreview("example")}>
                View example layout
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
