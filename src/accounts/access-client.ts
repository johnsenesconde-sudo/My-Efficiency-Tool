import type { AccessContext, ProductPermission } from "@/accounts/types"

export type PublicAccess = {
  mode: AccessContext["mode"]
  demonstration: boolean
  platformRole: AccessContext["platformRole"]
  allowedClientIds: AccessContext["allowedClientIds"]
  osPerspective: AccessContext["osPerspective"]
  products: Record<ProductPermission, boolean>
  reason: string | null
  recentAuth?: boolean
  passwordChangeRequired?: boolean
  account: {
    id: string
    email: string
    displayName: string
    status: string
    platformRole: string
    workspaceIds: string[]
    timezone?: string
    workingHours?: string
    notificationPreferences?: string
  } | null
}

export async function loadAccess(accessToken: string): Promise<{ ok: boolean; status: number; access: PublicAccess | null; error: string | null }> {
  const response = await fetch("/api/accounts/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const body = await response.json() as { ok?: boolean; error?: string; access?: PublicAccess }
  return {
    ok: Boolean(body.ok && body.access),
    status: response.status,
    access: body.access ?? null,
    error: body.error ?? null,
  }
}
