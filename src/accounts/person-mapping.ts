import type { AccessContext, AccountDirectory, AccountProfile, PersonMapping, PersonMappingReport } from "./types.ts"
import type { Client, Person } from "../reva-os/types.ts"

const DESIGNATED_TEST_MAPPINGS: PersonMapping[] = [
  { accountId: "sim-client-pr", workspaceId: "purchrock", personId: "pr-client", source: "designated_test" },
  { accountId: "sim-va-pr", workspaceId: "purchrock", personId: "pr-va-acq", source: "designated_test" },
]

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function osRoleFor(account: AccountProfile): Person["role"] {
  if (account.platformRole === "va") return "va"
  if (account.platformRole === "csm" || account.platformRole === "super_admin") return "csm"
  return "client"
}

function roleCompatible(account: AccountProfile, person: Person) {
  if (account.platformRole === "client_team_member") return person.teamRole === "client_user"
  if (account.platformRole === "client_admin") return person.role === "client" && person.teamRole !== "client_user"
  return person.role === osRoleFor(account)
}

function workspaceIdsFor(account: AccountProfile, clients: Client[]) {
  if (account.platformRole === "super_admin") return clients.map((row) => row.id)
  return account.workspaceIds
}

function candidatesFor(account: AccountProfile, workspaceId: string, people: Person[]) {
  return people.filter((person) => person.clientId === workspaceId && roleCompatible(account, person))
}

function storedMapping(directory: AccountDirectory, accountId: string, workspaceId: string) {
  return (directory.personMappings ?? []).find((row) => row.accountId === accountId && row.workspaceId === workspaceId) ?? null
}

function mappingTaken(directory: AccountDirectory, workspaceId: string, personId: string, accountId: string) {
  return (directory.personMappings ?? []).some((row) => row.workspaceId === workspaceId && row.personId === personId && row.accountId !== accountId)
}

export function resolvePersonMapping(
  directory: AccountDirectory,
  account: AccountProfile,
  workspaceId: string,
  people: Person[],
  clients: Client[],
): PersonMappingReport {
  const client = clients.find((row) => row.id === workspaceId) ?? null
  const candidates = candidatesFor(account, workspaceId, people)
  const candidateIds = candidates.map((row) => row.id)
  if (!client || client.archived) {
    return {
      accountId: account.id,
      workspaceId,
      status: "unmapped",
      personId: null,
      source: null,
      candidatePersonIds: candidateIds,
      reason: "This workspace is missing or archived, so the account cannot be mapped.",
    }
  }
  if (!workspaceIdsFor(account, clients).includes(workspaceId) && account.platformRole !== "super_admin") {
    return {
      accountId: account.id,
      workspaceId,
      status: "unmapped",
      personId: null,
      source: null,
      candidatePersonIds: candidateIds,
      reason: "This account is not assigned to the selected workspace.",
    }
  }

  const stored = storedMapping(directory, account.id, workspaceId)
  if (stored) {
    const person = people.find((row) => row.id === stored.personId && row.clientId === workspaceId) ?? null
    if (person && roleCompatible(account, person)) {
      return {
        accountId: account.id,
        workspaceId,
        status: "mapped",
        personId: person.id,
        source: stored.source,
        candidatePersonIds: candidateIds,
        reason: null,
      }
    }
    return {
      accountId: account.id,
      workspaceId,
      status: "unmapped",
      personId: null,
      source: stored.source,
      candidatePersonIds: candidateIds,
      reason: `Stored mapping ${stored.personId} is missing or incompatible with this account role.`,
    }
  }

  if (candidates.length === 1 && !mappingTaken(directory, workspaceId, candidates[0].id, account.id)) {
    return {
      accountId: account.id,
      workspaceId,
      status: "mapped",
      personId: candidates[0].id,
      source: "unique_legacy",
      candidatePersonIds: candidateIds,
      reason: null,
    }
  }

  const designated = DESIGNATED_TEST_MAPPINGS.find((row) => row.accountId === account.id && row.workspaceId === workspaceId)
  if (designated) {
    const person = candidates.find((row) => row.id === designated.personId) ?? null
    if (person && !mappingTaken(directory, workspaceId, person.id, account.id)) {
      return {
        accountId: account.id,
        workspaceId,
        status: "mapped",
        personId: person.id,
        source: "designated_test",
        candidatePersonIds: candidateIds,
        reason: null,
      }
    }
  }

  if ((account.platformRole === "csm" || account.platformRole === "super_admin") && client.assignedCsmId) {
    const person = candidates.find((row) => row.id === client.assignedCsmId) ?? null
    if (person) {
      return {
        accountId: account.id,
        workspaceId,
        status: "mapped",
        personId: person.id,
        source: "unique_legacy",
        candidatePersonIds: candidateIds,
        reason: null,
      }
    }
  }

  if (account.platformRole === "va" && account.designatedTestAccount && client.assignedVaId) {
    const person = candidates.find((row) => row.id === client.assignedVaId) ?? null
    if (person && !mappingTaken(directory, workspaceId, person.id, account.id)) {
      return {
        accountId: account.id,
        workspaceId,
        status: "mapped",
        personId: person.id,
        source: "designated_test",
        candidatePersonIds: candidateIds,
        reason: null,
      }
    }
  }

  if (candidates.length === 0) {
    return {
      accountId: account.id,
      workspaceId,
      status: "unmapped",
      personId: null,
      source: null,
      candidatePersonIds: [],
      reason: "No compatible workspace person exists for this account.",
    }
  }

  return {
    accountId: account.id,
    workspaceId,
    status: "ambiguous",
    personId: null,
    source: null,
    candidatePersonIds: candidateIds,
    reason: `Account ${account.id} matches more than one workspace person (${candidateIds.join(", ")}). The mapping was not guessed.`,
  }
}

export function reportPersonMappings(directory: AccountDirectory, people: Person[], clients: Client[]): PersonMappingReport[] {
  const reports: PersonMappingReport[] = []
  for (const account of directory.accounts) {
    if (account.status !== "active") continue
    for (const workspaceId of workspaceIdsFor(account, clients)) {
      reports.push(resolvePersonMapping(directory, account, workspaceId, people, clients))
    }
  }
  return reports
}

export function migratePersonMappings(directory: AccountDirectory, people: Person[], clients: Client[]): { directory: AccountDirectory; changed: boolean } {
  const next = clone(directory)
  next.personMappings ??= []
  let changed = directory.personMappings == null
  for (const account of next.accounts) {
    if (account.status !== "active") continue
    for (const workspaceId of workspaceIdsFor(account, clients)) {
      if (storedMapping(next, account.id, workspaceId)) continue
      const resolved = resolvePersonMapping(next, account, workspaceId, people, clients)
      if (resolved.status !== "mapped" || !resolved.personId || !resolved.source) continue
      next.personMappings.push({
        accountId: account.id,
        workspaceId,
        personId: resolved.personId,
        source: resolved.source,
      })
      changed = true
    }
  }
  return { directory: next, changed }
}

export function applyPersonMapping(
  current: AccountDirectory,
  action: { accountId: string; workspaceId: string; personId: string },
  access: AccessContext,
  people: Person[],
  clients: Client[],
): { directory: AccountDirectory; error?: string } {
  const directory = clone(current)
  directory.personMappings ??= []
  if (!access.demonstration && access.platformRole !== "super_admin") {
    return { directory: current, error: "Only a Super Admin can map an account to a workspace person." }
  }
  const account = directory.accounts.find((row) => row.id === action.accountId) ?? null
  if (!account) return { directory: current, error: "Unknown account." }
  if (account.platformRole !== "super_admin" && !account.workspaceIds.includes(action.workspaceId)) {
    return { directory: current, error: "That account is not assigned to the selected workspace." }
  }
  const person = people.find((row) => row.id === action.personId && row.clientId === action.workspaceId) ?? null
  if (!person) return { directory: current, error: "That workspace person does not exist in the selected workspace." }
  if (!roleCompatible(account, person)) return { directory: current, error: "That workspace person is not compatible with the account role." }
  if (!clients.some((row) => row.id === action.workspaceId)) return { directory: current, error: "Unknown client workspace." }
  if (mappingTaken(directory, action.workspaceId, action.personId, account.id)) {
    return { directory: current, error: "That workspace person is already mapped to another account." }
  }
  directory.personMappings = directory.personMappings.filter((row) => !(row.accountId === account.id && row.workspaceId === action.workspaceId))
  directory.personMappings.push({
    accountId: account.id,
    workspaceId: action.workspaceId,
    personId: person.id,
    source: "explicit",
  })
  directory.audit.unshift({
    id: `aud-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    actorAccountId: access.account?.id ?? null,
    actorAuthUserId: access.userId,
    targetAccountId: account.id,
    workspaceId: action.workspaceId,
    action: "person.mapped",
    outcome: "allowed",
    detail: `Mapped ${account.id} to ${person.id} in ${action.workspaceId}.`,
  })
  return { directory }
}

export function seedPersonMappings(): PersonMapping[] {
  return [
    { accountId: "sim-super-admin", workspaceId: "purchrock", personId: "pr-csm", source: "unique_legacy" },
    { accountId: "sim-super-admin", workspaceId: "northline", personId: "nl-csm", source: "unique_legacy" },
    { accountId: "sim-csm", workspaceId: "purchrock", personId: "pr-csm", source: "unique_legacy" },
    { accountId: "sim-csm", workspaceId: "northline", personId: "nl-csm", source: "unique_legacy" },
    { accountId: "sim-client-pr", workspaceId: "purchrock", personId: "pr-client", source: "designated_test" },
    { accountId: "sim-client-nl", workspaceId: "northline", personId: "nl-client", source: "unique_legacy" },
    { accountId: "sim-va-pr", workspaceId: "purchrock", personId: "pr-va-acq", source: "designated_test" },
    { accountId: "sim-multi", workspaceId: "northline", personId: "nl-va", source: "unique_legacy" },
  ]
}
