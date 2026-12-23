export const PERMANENT_TEST_ACCOUNTS = [
  {
    id: "sim-csm",
    displayName: "CSM Test Account",
    email: "csm@example.test",
    platformRole: "csm",
    workspaceIds: ["purchrock", "northline"],
  },
  {
    id: "sim-va-pr",
    displayName: "VA Test Account",
    email: "purchrock.va@example.test",
    platformRole: "va",
    workspaceIds: ["purchrock"],
  },
  {
    id: "sim-client-pr",
    displayName: "Client Test Account",
    email: "purchrock.admin@example.test",
    platformRole: "client_admin",
    workspaceIds: ["purchrock"],
  },
] as const

export const PERMANENT_TEST_ACCOUNT_IDS = PERMANENT_TEST_ACCOUNTS.map((row) => row.id)

export function isPermanentTestAccountId(accountId: string | null | undefined) {
  return Boolean(accountId && PERMANENT_TEST_ACCOUNT_IDS.includes(accountId as (typeof PERMANENT_TEST_ACCOUNT_IDS)[number]))
}

export function designatedTestAccountByEmail(email: string) {
  const needle = email.trim().toLowerCase()
  return PERMANENT_TEST_ACCOUNTS.find((row) => row.email === needle) ?? null
}

export function isProtectedSuperAdminAccount(account: { id?: string | null; email?: string | null; platformRole?: string | null }) {
  return account.id === "owner-super-admin"
    || account.email?.trim().toLowerCase() === "johnsen.esconde@revaglobal.com"
    || account.platformRole === "super_admin"
}
