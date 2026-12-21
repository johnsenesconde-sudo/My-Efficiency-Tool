# REVA Real Estate OS architecture

Status: Phase 1 and the Phase 2 collaboration engine are implemented locally. Signed-in browser verification is still outstanding. Production Supabase tables are not used.

## Placement

Real Estate OS is a signed-in section inside the existing Efficiency Tool. It does not replace Command Center or Email Assistant.

## Trust boundary

1. The browser must present the existing Supabase access token.
2. The local Vite backend verifies that token before any sandbox read or write.
3. The Client / VA / CSM switcher is a sandbox perspective. It cannot bypass sign-in.
4. Records are filtered by `clientId` and `environment: sandbox`.
5. Cross-client access is rejected by the backend.

## Data

Local file: `.data/reva-os.json`

Entities: clients, users, memberships, leads, deals, tasks, conversations, messages, documents, approvals, notifications, activities, automations, executions, configurations, test runs, simulated clock.

Universal Deal IDs use the pattern `PR-2026-001` for PurchRock demo records.

## Safety

- Synthetic records only
- No email, SMS, calls, contract execution, or CRM writes
- Mock automation does not call n8n
- Connected tests reuse existing authenticated backend routes
- Five9 remains not connected unless a live authorized event is verified
