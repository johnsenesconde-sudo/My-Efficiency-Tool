export const APP_MODULES = [
  { id: "command", label: "Command Center", short: "Command" },
  { id: "reva", label: "Real Estate OS", short: "REVA OS" },
  { id: "email", label: "Email Assistant", short: "Email" },
  { id: "settings", label: "Settings", short: "Settings" },
] as const

export type AppModuleId = (typeof APP_MODULES)[number]["id"]

export const COMMAND_PAGES = [
  { id: "overview", label: "Overview" },
  { id: "projects", label: "Automation Projects" },
  { id: "testing", label: "Testing Lab" },
  { id: "history", label: "Execution History" },
  { id: "integrations", label: "Integrations" },
  { id: "docs", label: "Documentation" },
] as const

export type CommandPageId = (typeof COMMAND_PAGES)[number]["id"]

export const EMAIL_PAGES = [
  { id: "overview", label: "Mail overview" },
  { id: "actions", label: "Action Items" },
  { id: "drafts", label: "Drafts" },
  { id: "review", label: "Needs Review" },
  { id: "mail", label: "All Emails" },
] as const

export type EmailPageId = (typeof EMAIL_PAGES)[number]["id"]

export const REVA_PAGES = [
  { id: "overview", label: "Overview" },
  { id: "workspaces", label: "Client Workspaces" },
  { id: "leads", label: "Lead Management" },
  { id: "generation", label: "Lead Generation Center" },
  { id: "acquisitions", label: "Acquisitions" },
  { id: "pipeline", label: "Deal Pipeline" },
  { id: "underwriting", label: "Underwriting" },
  { id: "transactions", label: "Transaction Coordination" },
  { id: "tasks", label: "Tasks and Collaboration" },
  { id: "submissions", label: "My Submissions" },
  { id: "approvals", label: "Approval Center" },
  { id: "documents", label: "Document Center" },
  { id: "notifications", label: "Notifications" },
  { id: "automations", label: "AI Automation Center" },
  { id: "reports", label: "Reports and Analytics" },
  { id: "performance", label: "My Performance" },
  { id: "configuration", label: "Client Configuration" },
  { id: "sandbox", label: "Sandbox and Testing" },
  { id: "profile", label: "My Profile" },
  { id: "preferences", label: "Personal Settings" },
] as const

export type RevaPageId = (typeof REVA_PAGES)[number]["id"]

export function moduleLabel(id: AppModuleId) {
  return APP_MODULES.find((item) => item.id === id)?.label ?? "Workspace"
}
