import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { controlClass } from "@/lib/control"

export type ThemeChoice = "light" | "dark" | "system"
export type WorkspaceTheme = "reva" | "purchrock"

const THEME_KEY = "efficiency-theme"
const WORKSPACE_ATTR = "data-workspace"

const ThemeContext = createContext<{
  theme: ThemeChoice
  setTheme: (theme: ThemeChoice) => void
} | null>(null)

function readTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === "light" || value === "dark" || value === "system") return value
  } catch {
    /* storage unavailable */
  }
  return "dark"
}

function systemPrefersDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

function applyTheme(theme: ThemeChoice) {
  const dark = theme === "system" ? systemPrefersDark() : theme !== "light"
  document.documentElement.classList.toggle("dark", dark)
  document.documentElement.style.colorScheme = dark ? "dark" : "light"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeChoice>(readTheme)

  useEffect(() => {
    applyTheme(theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* storage unavailable */
    }
    if (theme !== "system") return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => applyTheme("system")
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [theme])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error("ThemeProvider is missing")
  return value
}

export function applyWorkspaceTheme(theme: WorkspaceTheme) {
  if (theme === "purchrock") document.documentElement.setAttribute(WORKSPACE_ATTR, "purchrock")
  else document.documentElement.removeAttribute(WORKSPACE_ATTR)
}

export function workspaceThemeFor(module: string, clientId: string | null | undefined): WorkspaceTheme {
  return module === "reva" && clientId === "purchrock" ? "purchrock" : "reva"
}

export function ThemeSelect({ id }: { id: string }) {
  const { theme, setTheme } = useTheme()
  return (
    <select
      id={id}
      className={controlClass}
      value={theme}
      onChange={(event) => setTheme(event.target.value as ThemeChoice)}
    >
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  )
}
