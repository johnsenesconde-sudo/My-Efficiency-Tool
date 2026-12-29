import { migrateDocuments } from "./document-center.ts"
import { migrateLeadFoundation } from "./lead-model.ts"
import { seedOsState } from "./seed.ts"
import type { Client, Deal, OsState, Person, TeamRole } from "./types.ts"
import { workspaceConfigFor } from "./workspace-defaults.ts"

function teamRoleFor(person: Person): TeamRole {
  if (person.teamRole) return person.teamRole
  if (person.role === "csm") return "csm"
  if (person.role === "va") return person.title.toLowerCase().includes("transaction") ? "transaction_coordinator" : "va"
  return "client_admin"
}

function migrateClient(client: Client, people: Person[], seeded: Client[]): Client {
  const va = people.find((row) => row.clientId === client.id && row.role === "va")
  const csm = people.find((row) => row.clientId === client.id && row.role === "csm")
  const seed = seeded.find((row) => row.id === client.id)
  const fallbackCode = seed?.code || client.id.slice(0, 2).toUpperCase()
  const code = !client.code || client.code === client.id.slice(0, 2).toUpperCase() ? fallbackCode : client.code
  return {
    ...client,
    code,
    archived: Boolean(client.archived),
    onboardingStatus: client.onboardingStatus ?? seed?.onboardingStatus ?? "In progress",
    assignedVaId: client.assignedVaId ?? va?.id ?? null,
    assignedCsmId: client.assignedCsmId ?? csm?.id ?? null,
  }
}

export function migrateOsState(input: OsState): OsState {
  const seeded = seedOsState()
  const people = (input.people ?? seeded.people).map((person) => ({ ...person, teamRole: teamRoleFor(person) }))
  const clients = (input.clients ?? seeded.clients).map((client) => migrateClient(client, people, seeded.clients))
  const deals = (input.deals ?? []).map((deal: Deal) => ({ ...deal, workflowVersion: deal.workflowVersion ?? 1 }))
  const workspaceConfigs = (Array.isArray(input.workspaceConfigs) && input.workspaceConfigs.length > 0
    ? input.workspaceConfigs
    : clients.map((client) => workspaceConfigFor(client, client.id === "purchrock" ? "purchrock" : client.id === "northline" ? "northline" : "new"))
  ).map((config) => {
    const client = clients.find((row) => row.id === config.clientId)
    if (!client) return config
    return { ...config, profile: { ...config.profile, workspaceCode: client.code, companyName: config.profile.companyName || client.name } }
  })
  return migrateLeadFoundation({
    ...seeded,
    ...input,
    version: 2,
    environment: "sandbox",
    clients,
    people,
    deals,
    documents: migrateDocuments(input.documents ?? seeded.documents),
    workspaceConfigs,
    configVersions: Array.isArray(input.configVersions) ? input.configVersions : [],
    configs: input.configs ?? seeded.configs,
    automations: mergeAutomations(input.automations, seeded.automations),
  })
}

function mergeAutomations(current: OsState["automations"] | undefined, seeded: OsState["automations"]) {
  const rows = Array.isArray(current) ? [...current] : [...seeded]
  for (const card of seeded) {
    const index = rows.findIndex((row) => row.id === card.id)
    if (index < 0) rows.push(card)
    else if (card.id === "lead-list-enrichment") {
      rows[index] = { ...rows[index], ...card, lastExecution: rows[index]?.lastExecution ?? null, lastSuccess: rows[index]?.lastSuccess ?? null, durationMs: rows[index]?.durationMs ?? null }
    }
  }
  return rows
}
