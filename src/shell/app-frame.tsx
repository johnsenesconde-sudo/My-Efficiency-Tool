import { useEffect, useState, type ReactNode } from "react"
import {
  Bell,
  Briefcase,
  Building2,
  ClipboardList,
  FileText,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  Mail,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Sun,
  UserRound,
  Search,
  Users,
  Workflow,
  Wrench,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { APP_MODULES, type AppModuleId } from "@/shell/navigation"
import { useTheme, type ThemeChoice } from "@/theme"

const SIDEBAR_KEY = "reva-sidebar-collapsed"

const MODULE_ICONS = {
  command: LayoutDashboard,
  reva: Building2,
  email: Mail,
  settings: Settings,
} as const

const PAGE_ICONS: Record<string, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  workspaces: Building2,
  leads: Users,
  generation: Search,
  acquisitions: Handshake,
  pipeline: FolderKanban,
  underwriting: ClipboardList,
  transactions: Workflow,
  tasks: Briefcase,
  submissions: ClipboardList,
  approvals: Shield,
  documents: FileText,
  notifications: Bell,
  automations: Wrench,
  reports: FolderKanban,
  performance: ClipboardList,
  configuration: Settings,
  sandbox: Wrench,
  profile: UserRound,
  preferences: Settings,
}

export type FramePage = { id: string; label: string; group?: string }
export type FrameWorkspace = { id: string; name: string }

export function AppFrame({
  email,
  module,
  moduleTitle,
  pageTitle,
  pages,
  pageId,
  contextLabel,
  brandLabel,
  brandSub,
  notificationCount,
  workspaces,
  selectedWorkspaceId,
  onWorkspace,
  onModule,
  onPage,
  onNotifications,
  onSettings,
  onLogout,
  allowedModules,
  children,
}: {
  email: string
  module: AppModuleId
  moduleTitle: string
  pageTitle: string
  pages: FramePage[]
  pageId: string
  contextLabel: string
  brandLabel: string
  brandSub: string
  notificationCount: number | null
  workspaces: FrameWorkspace[]
  selectedWorkspaceId: string | null
  onWorkspace?: (id: string) => void
  onModule: (id: AppModuleId) => void
  onPage: (id: string) => void
  onNotifications: () => void
  onSettings: () => void
  onLogout: () => void
  allowedModules?: AppModuleId[]
  children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const showSidebar = pages.length > 1
  const showWorkspace = module === "reva" && workspaces.length > 0 && Boolean(onWorkspace)

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0")
    } catch {
      /* storage unavailable */
    }
  }, [collapsed])

  return (
    <div className="min-h-svh bg-[var(--desk)] text-[var(--ink)]">
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--surface)] focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="flex min-h-svh md:p-3 md:gap-3">
        <nav
          aria-label="Modules"
          className="reva-nav-surface sticky top-3 hidden h-[calc(100svh-1.5rem)] w-16 shrink-0 flex-col items-center gap-2 rounded-2xl px-2 py-3 md:flex"
        >
          <p className="mb-1 text-[10px] font-semibold tracking-[0.18em] text-[var(--reva-blue)]">{brandLabel}</p>
          {APP_MODULES.filter((item) => !allowedModules || allowedModules.includes(item.id)).map((item) => {
            const Icon = MODULE_ICONS[item.id]
            const active = module === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
                title={item.label}
                className={`reva-focus motion-spring flex size-10 items-center justify-center rounded-xl ${
                  active ? "bg-[var(--primary)] text-[var(--primary-foreground)]" : "text-[var(--ink-soft)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
                }`}
                onClick={() => onModule(item.id)}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            )
          })}
        </nav>

        {showSidebar ? (
          <aside
            className={`sticky top-3 hidden h-[calc(100svh-1.5rem)] shrink-0 flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--sidebar)] md:flex ${
              collapsed ? "w-12" : "w-56"
            }`}
          >
            <div className="flex h-12 items-center justify-between gap-2 px-2">
              {collapsed ? null : <p className="truncate px-2 text-xs font-medium text-[var(--ink-soft)]">{moduleTitle}</p>}
              <button
                type="button"
                className="reva-focus motion-spring ml-auto flex size-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--surface-2)]"
                aria-expanded={!collapsed}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                onClick={() => setCollapsed((value) => !value)}
              >
                {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              </button>
            </div>
            <nav aria-label={`${moduleTitle} pages`} className="grid gap-1 overflow-y-auto overflow-x-hidden px-2 pb-4">
              {groupedPages(pages).map((group) => (
                <div key={group.label || "pages"} className="grid gap-1">
                  {!collapsed && group.label ? <p className="px-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">{group.label}</p> : null}
                  {group.items.map((page) => {
                    const active = page.id === pageId
                    const Icon = PAGE_ICONS[page.id]
                    return (
                      <button
                        key={page.id}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        title={page.label}
                        aria-label={page.label}
                        className={`reva-focus motion-spring flex items-center gap-2 rounded-lg px-2 py-2 text-left text-sm ${
                          collapsed ? "justify-center" : ""
                        } ${active ? "bg-[var(--surface-2)] font-medium text-[var(--reva-blue)]" : "text-[var(--ink-soft)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"}`}
                        onClick={() => onPage(page.id)}
                      >
                        {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
                        {collapsed ? null : page.label}
                      </button>
                    )
                  })}
                </div>
              ))}
            </nav>
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
          <header className="reva-nav-surface sticky top-0 z-20 flex min-h-12 items-center gap-2 border-x-0 border-t-0 px-3 md:top-3 md:rounded-2xl md:border md:px-4">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="md:hidden"
              aria-label="Open pages"
              onClick={() => setSheetOpen(true)}
            >
              <Menu />
            </Button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{pageTitle}</p>
              <p className="truncate text-xs text-[var(--ink-soft)]">{contextLabel}</p>
            </div>
            {showWorkspace ? (
              <label className="hidden min-w-[9rem] items-center gap-2 text-xs text-[var(--ink-soft)] lg:flex">
                <span className="sr-only">Workspace</span>
                <select
                  className="h-8 max-w-[12rem] rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)]"
                  value={selectedWorkspaceId ?? ""}
                  onChange={(event) => onWorkspace?.(event.target.value)}
                  aria-label="Workspace selector"
                >
                  {workspaces.map((row) => (
                    <option key={row.id} value={row.id}>{row.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className="hidden items-center sm:flex">
              <span className="sr-only">Appearance</span>
              <select
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-xs text-[var(--ink)]"
                value={theme}
                onChange={(event) => setTheme(event.target.value as ThemeChoice)}
                aria-label="Theme"
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <button
              type="button"
              className="reva-focus motion-spring flex size-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--surface-2)] sm:hidden"
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <button
              type="button"
              className="reva-focus motion-spring relative flex size-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--surface-2)]"
              aria-label={notificationCount == null ? "Notifications" : `Notifications ${notificationCount}`}
              onClick={onNotifications}
            >
              <Bell className="size-4" />
              {notificationCount ? (
                <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-[var(--primary)] px-1 text-[10px] font-medium text-[var(--primary-foreground)]">
                  {notificationCount}
                </span>
              ) : null}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="reva-focus motion-spring flex size-8 items-center justify-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--surface-2)]"
                  aria-label="User profile"
                >
                  <UserRound className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuLabel className="truncate font-normal">{email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onSettings}>Settings</DropdownMenuItem>
                <DropdownMenuItem onClick={onLogout}>Log out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>
          <main id="workspace-main" className="min-w-0 flex-1 overflow-x-hidden px-4 py-4 md:px-2 md:py-4">
            {children}
          </main>
        </div>
      </div>

      <nav
        aria-label="Modules"
        className="reva-nav-surface fixed inset-x-3 bottom-3 z-20 grid grid-cols-4 gap-1 rounded-2xl px-2 py-2 md:hidden"
      >
        {APP_MODULES.filter((item) => !allowedModules || allowedModules.includes(item.id)).map((item) => {
          const Icon = MODULE_ICONS[item.id]
          const active = module === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              className={`reva-focus motion-spring flex flex-col items-center gap-1 rounded-xl px-1 py-1 text-[10px] ${
                active ? "text-[var(--reva-blue)]" : "text-[var(--ink-soft)]"
              }`}
              onClick={() => onModule(item.id)}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.short}
            </button>
          )
        })}
      </nav>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-72 bg-[var(--surface)] text-[var(--ink)]">
          <SheetHeader>
            <SheetTitle>{moduleTitle}</SheetTitle>
          </SheetHeader>
          {showWorkspace ? (
            <label className="grid gap-1 px-4 pb-3 text-xs text-[var(--ink-soft)]">
              Workspace
              <select
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
                value={selectedWorkspaceId ?? ""}
                onChange={(event) => onWorkspace?.(event.target.value)}
              >
                {workspaces.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="px-4 pb-2 text-xs text-[var(--ink-soft)]">{brandSub}</p>
          <nav aria-label={`${moduleTitle} pages`} className="grid gap-1 overflow-x-hidden px-2">
            {groupedPages(pages.length ? pages : [{ id: module, label: moduleTitle }]).map((group) => (
              <div key={group.label || "pages"} className="grid gap-1">
                {group.label ? <p className="px-3 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">{group.label}</p> : null}
                {group.items.map((page) => {
                  const active = page.id === pageId
                  const Icon = PAGE_ICONS[page.id]
                  return (
                    <button
                      key={page.id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      className={`reva-focus flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${
                        active ? "bg-[var(--surface-2)] font-medium text-[var(--reva-blue)]" : "text-[var(--ink-soft)]"
                      }`}
                      onClick={() => {
                        onPage(page.id)
                        setSheetOpen(false)
                      }}
                    >
                      {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
                      {page.label}
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function groupedPages(pages: FramePage[]) {
  const groups: { label: string; items: FramePage[] }[] = []
  for (const page of pages) {
    const label = page.group ?? ""
    const current = groups[groups.length - 1]
    if (!current || current.label !== label) groups.push({ label, items: [page] })
    else current.items.push(page)
  }
  return groups
}

function readCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "1"
  } catch {
    return false
  }
}
