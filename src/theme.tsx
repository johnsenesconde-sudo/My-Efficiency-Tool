import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { controlClass } from "@/lib/control"

export type ThemeChoice = "light" | "dark" | "system"

const THEME_KEY = "efficiency-theme"

const ThemeContext = createContext<{
  theme: ThemeChoice
  setTheme: (theme: ThemeChoice) => void
} | null>(null)

function readTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY)
    if (value === "light") return "light"
  } catch {
    /* storage unavailable */
  }
  return "dark"
}

function applyTheme(theme: ThemeChoice) {
  const dark = theme !== "light"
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
  }, [theme])

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error("ThemeProvider is missing")
  return value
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
