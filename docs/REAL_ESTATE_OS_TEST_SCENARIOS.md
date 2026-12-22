# Real Estate OS test scenarios

Status as of 22 December 2026. Engine tests are not the same as a signed-in browser demonstration.

| Scenario | What it checks | Current result |
| --- | --- | --- |
| A | Client assigns a task, VA submits, client approves, task completes | Engine passed |
| B | Revision request, resubmission, approval | Engine passed |
| C | Simulated time creates reminders and CSM escalation, then resolution stops action | Engine passed for legacy approval escalations and for published workspace reminder and escalation rules. Signed-in UI unverified. There is no production scheduler |
| D | Blocked deal cannot advance until the missing inspection document is uploaded | Engine passed for the hardcoded blocked-deal rule and for published workspace stage requirements. Signed-in UI unverified |
| E | Acquisitions Call Analyst | Existing console reused. Live pass not verified |
| F | Dead Lead Reactivation | Existing console reused. Live pass not verified |
| G | Automation failure handling | Not implemented as a dedicated Real Estate OS runner |
| H | Client isolation | Engine listing checks passed. Later the same day, crafted `action.clientId` writes are rejected by the sandbox engine. Signed-in UI unverified. This is not production authorization |
| Workspace configuration | Create, persist, publish, and isolate PurchRock from Northline | Engine loop partly passed on 22 December 2026. CW-UAT-06 and CW-UAT-15 later repaired in the sandbox engine. UAT classification remains FAIL. Signed-in browser walkthrough not verified |
| Task assignment | Client and CSM assign PurchRock tasks to workspace VAs; VA sees the tasks and notifications | Engine tests passed on 22 December 2026. Signed-in browser walkthrough not verified |

Reset requires confirmation and reloads only `.data/reva-os.json`. Do not reset during UAT unless the user asks.

Full Client Workspaces UAT: `docs/CLIENT_WORKSPACES_UAT.md`.
