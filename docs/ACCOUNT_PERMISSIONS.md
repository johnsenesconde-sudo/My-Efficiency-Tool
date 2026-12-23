# Role and permission matrix

Platform authority is separate from workspace membership. A user can belong to more than one workspace with one login.

| Role | Platform scope | Default products | Real Estate OS perspective | Workspace scope |
| --- | --- | --- | --- | --- |
| Super Admin | Account administration, bootstrap, all workspaces | Command Center, Email Assistant, Real Estate OS, Account Administration, Integrations | CSM for sandbox operations | All sandbox workspaces |
| Client Services Manager | No account administration | Real Estate OS | CSM | Assigned workspaces only |
| Client Administrator | No account administration | Real Estate OS | Client | Own authorized workspaces |
| Client Team Member | No account administration | Real Estate OS | Client | Own authorized workspaces |
| Virtual Assistant | No account administration | Real Estate OS | VA | Assigned workspaces only |

## Product permissions

- `command_center`
- `email_assistant`
- `real_estate_os`
- `account_admin`
- `integrations`

Overrides may remove a default grant. Overrides cannot grant a product above the role ceiling.

Client, VA, and CSM accounts do not receive Command Center, Email Assistant, mailbox records, automation credentials, or personal Efficiency data.

## Navigation registry

`src/accounts/navigation.ts` is the canonical deny-by-default registry for module visibility, page access, menu grouping, role-specific labels, and notification links. Unknown modules and pages are denied. Account mode uses the authenticated platform role. Demonstration mode still uses the sandbox perspective.

| Role | App modules | Real Estate OS menu |
| --- | --- | --- |
| Super Admin | Command Center, Real Estate OS, Email Assistant, Settings | Overview, Client Workspaces, Lead Management, Acquisitions, Deal Pipeline, Underwriting, Transaction Coordination, Tasks and Collaboration, Approval Center, Document Center, Notifications, AI Automation Center, Reports and Analytics, Client Configuration, My Profile, Personal Settings |
| CSM | Real Estate OS | Overview, Assigned Client Workspaces, Lead Management, Acquisitions, Deal Pipeline, Underwriting, Transaction Coordination, Tasks and Collaboration, Approval Center, Document Center, Notifications, AI Automation Center, Reports and Analytics, Authorized Client Configuration, My Profile, Personal Settings |
| Client Administrator | Real Estate OS | Overview, Company Profile, Lead Management, Acquisitions, Deal Pipeline, Underwriting, Transaction Coordination, Tasks and Collaboration, Approval Center, Document Center, Notifications, Reports and Analytics, My Profile, Personal Settings |
| Client Team Member | Real Estate OS | Overview, Lead Management, Acquisitions, Deal Pipeline, Underwriting, Transaction Coordination, Tasks and Collaboration, Approval Center, Document Center, Notifications, My Profile, Personal Settings. Company Profile and Reports appear only if the narrower `client_user` workspace grants allow them. |
| VA | Real Estate OS | Overview, My Tasks, My Submissions, Notifications, Document Center, My Performance, My Profile, Personal Settings. Operational modules and AI Tools appear only for the acting VA responsibility. The PurchRock acquisitions VA currently maps to Lead Management, Acquisitions, Deal Pipeline, Underwriting, and AI Tools. |

Hiding a menu item is not authorization. Account-mode Real Estate OS projection removes unauthorized automation cards, integration records, internal notes, and notification links. Command Center Dead Lead and Acquisitions APIs still require `command_center`.

## Workspace permissions

Existing Real Estate OS permission areas remain in force inside a workspace: records, tasks, documents, configuration, reporting, approvals, and sensitive. Account mode maps the platform role onto the existing Client / VA / CSM demonstration perspective so those workspace checks still run. The browser cannot choose a different perspective in account mode.

Approval decisions still require the designated reviewer. Task assignment, VA submission, feedback, published workflow versions, and notification rules remain in the existing sandbox engine.

## Security authority

Only a Super Admin can create, provision, or link accounts; assign platform roles; grant or revoke workspace memberships; modify permission overrides; suspend or reactivate accounts; approve security-sensitive access; assign temporary passwords to designated test accounts; and view global account security logs.

Clients, CSMs, and VAs cannot change those security settings, including their own role. Client Administrators can still assign tasks, review documents, and edit business configuration.

Client Administrators and assigned CSMs can request a new team member. CSM review does not grant access. Only a Super Admin can approve the requested security permissions and separately provision the account.

Workspace permission-matrix edits are Super Admin security actions in account mode. A workspace configuration cannot raise an account above its platform role ceiling.

Password recovery changes authentication credentials only. It cannot change account id, Auth user id, role, workspace memberships, security permissions, or account status. It cannot reactivate a suspended account, grant access to an unmapped user, or bypass role restrictions. A recovery session cannot open private operational data. Unauthenticated local recovery cannot change a password. Designated test-account password resets remain Super Admin Test Account actions. Global account security logs remain Super Admin only. Recovery audit details do not include passwords, recovery tokens, or email addresses.

