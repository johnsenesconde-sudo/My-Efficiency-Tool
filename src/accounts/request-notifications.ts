import type { AccessContext, AccountDirectory } from "./types.ts"
import type { Notification } from "../reva-os/types.ts"

export function teamRequestNotifications(directory: AccountDirectory, access: AccessContext): Notification[] {
  const requests = directory.teamRequests ?? []
  const perspective = access.osPerspective ?? "csm"
  return requests.flatMap((request) => {
    const notices: Notification[] = []
    if (request.status === "csm_review" && (access.platformRole === "csm" || access.demonstration)) {
      notices.push(notice(request.id, request.workspaceId, perspective, "Team request waiting for CSM review", `${request.fullName} requested ${request.requestedRole} access. Review does not grant access.`))
    }
    if (request.status === "super_admin_review" && (access.platformRole === "super_admin" || access.demonstration)) {
      notices.push(notice(request.id, request.workspaceId, "csm", "Team request waiting for Super Admin review", `${request.fullName} is waiting for security approval. Access is not granted yet.`))
    }
    if ((request.status === "approved" || request.status === "rejected" || request.status === "provisioned") && request.requesterAccountId === access.account?.id) {
      notices.push(notice(request.id, request.workspaceId, perspective, `Team request ${request.status}`, request.rejectionReason || `Request for ${request.fullName} is ${request.status}.`))
    }
    return notices
  })
}

function notice(requestId: string, clientId: string, role: Notification["role"], title: string, body: string): Notification {
  return {
    id: `N-${requestId}`,
    clientId,
    userId: "account-request",
    role,
    title,
    body,
    priority: "High",
    actionRequired: true,
    read: false,
    resolved: false,
    href: "workspaces",
    dedupeKey: `team-request:${requestId}:${title}`,
    createdAt: new Date().toISOString(),
    kind: "notice",
    deliveryStatus: "delivered",
    relatedType: "workspace",
    relatedId: requestId,
    nextAction: "Open Team and Permissions to review the request.",
  }
}
