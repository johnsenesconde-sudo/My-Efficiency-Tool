# Real Estate OS test scenarios

Status as of 21 December 2026. Engine tests are not the same as a signed-in browser demonstration.

| Scenario | What it checks | Current result |
| --- | --- | --- |
| A | Client assigns a task, VA submits, client approves, task completes | Engine passed |
| B | Revision request, resubmission, approval | Engine passed |
| C | Simulated time creates reminders and CSM escalation, then resolution stops action | Engine passed |
| D | Blocked deal cannot advance until the missing inspection document is uploaded | Engine passed |
| E | Acquisitions Call Analyst | Existing console reused. Live pass not verified |
| F | Dead Lead Reactivation | Existing console reused. Live pass not verified |
| G | Automation failure handling | Not implemented as a dedicated Real Estate OS runner |
| H | Client isolation | Engine passed. Backend isolate route exists and requires sign-in |

Reset requires confirmation and reloads only `.data/reva-os.json`.
