import { seedPersonMappings } from "./person-mapping.ts"
import type { AccountDirectory, AccountProfile } from "./types.ts"

const NOW = "2026-12-23T12:00:00.000Z"

function account(partial: Omit<AccountProfile, "createdAt" | "updatedAt" | "preferences" | "permissionOverrides" | "authUserId"> & { authUserId?: string | null }): AccountProfile {
  return {
    authUserId: partial.authUserId ?? null,
    permissionOverrides: {},
    preferences: { timezone: "America/New_York", selectedClientId: partial.workspaceIds[0] },
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  }
}

export function seedAccountDirectory(): AccountDirectory {
  return {
    version: 1,
    environment: "sandbox",
    bootstrapComplete: false,
    accounts: [
      account({
        id: "sim-super-admin",
        email: "super.admin@example.test",
        displayName: "Synthetic Super Admin",
        platformRole: "super_admin",
        status: "active",
        workspaceIds: ["purchrock", "northline", "cd"],
      }),
      account({
        id: "sim-csm",
        email: "csm@example.test",
        displayName: "CSM Test Account",
        platformRole: "csm",
        status: "active",
        workspaceIds: ["purchrock", "northline"],
        kind: "test",
        designatedTestAccount: true,
      }),
      account({
        id: "sim-client-pr",
        email: "purchrock.admin@example.test",
        displayName: "Client Test Account",
        platformRole: "client_admin",
        status: "active",
        workspaceIds: ["purchrock"],
        kind: "test",
        designatedTestAccount: true,
      }),
      account({
        id: "sim-client-nl",
        email: "northline.admin@example.test",
        displayName: "Synthetic Northline Admin",
        platformRole: "client_admin",
        status: "active",
        workspaceIds: ["northline"],
      }),
      account({
        id: "sim-team-pr",
        email: "purchrock.team@example.test",
        displayName: "Synthetic PurchRock Team Member",
        platformRole: "client_team_member",
        status: "active",
        workspaceIds: ["purchrock"],
      }),
      account({
        id: "sim-va-pr",
        email: "purchrock.va@example.test",
        displayName: "VA Test Account",
        platformRole: "va",
        status: "active",
        workspaceIds: ["purchrock"],
        kind: "test",
        designatedTestAccount: true,
      }),
      account({
        id: "sim-multi",
        email: "multi.workspace@example.test",
        displayName: "Synthetic Multi-workspace VA",
        platformRole: "va",
        status: "active",
        workspaceIds: ["purchrock", "northline"],
      }),
      account({
        id: "sim-pending",
        email: "pending.invite@example.test",
        displayName: "Synthetic Pending Invite",
        platformRole: "client_team_member",
        status: "invitation_pending",
        workspaceIds: ["purchrock"],
      }),
      account({
        id: "sim-suspended",
        email: "suspended.user@example.test",
        displayName: "Synthetic Suspended User",
        platformRole: "csm",
        status: "suspended",
        workspaceIds: ["purchrock"],
      }),
    ],
    assignments: [
      { workspaceId: "purchrock", csmAccountIds: ["sim-csm"], vaAccountIds: ["sim-va-pr", "sim-multi"] },
      { workspaceId: "northline", csmAccountIds: ["sim-csm"], vaAccountIds: ["sim-multi"] },
      { workspaceId: "cd", csmAccountIds: [], vaAccountIds: [] },
    ],
    teamRequests: [],
    personMappings: seedPersonMappings(),
    invitations: [
      {
        id: "inv-pending",
        accountId: "sim-pending",
        email: "pending.invite@example.test",
        status: "pending",
        createdAt: NOW,
        expiresAt: "2026-12-30T12:00:00.000Z",
        simulated: true,
      },
    ],
    audit: [
      {
        id: "aud-seed",
        at: NOW,
        actorAccountId: "sim-super-admin",
        actorAuthUserId: null,
        targetAccountId: "sim-pending",
        workspaceId: "purchrock",
        action: "invitation.created",
        outcome: "allowed",
        detail: "Synthetic invitation recorded. No email was sent.",
      },
    ],
  }
}
