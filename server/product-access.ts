import { resolveAccess } from "../src/accounts/authorize.ts"
import { loadAccountDirectory } from "./account-store.ts"

export function requireProduct(userId: string, product: "command_center" | "email_assistant" | "real_estate_os" | "account_admin" | "integrations", recoverySession = false) {
  if (recoverySession) return { ok: false as const, status: 403, error: "Finish password recovery before opening private Efficiency data." }
  const access = resolveAccess(userId, loadAccountDirectory())
  if (access.mode === "denied") return { ok: false as const, status: 403, error: access.reason || "Access denied." }
  if (access.passwordChangeRequired) return { ok: false as const, status: 403, error: "Change the temporary password before continuing." }
  if (!access.products[product]) return { ok: false as const, status: 403, error: "This account cannot use that Efficiency module." }
  return { ok: true as const, access }
}
