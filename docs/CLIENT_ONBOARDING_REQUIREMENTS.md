# Client onboarding requirements

The Real Estate OS must support more than one real estate client without rewriting the application.

## Required configuration

- Company name, markets, timezone, and working hours
- Roles for client, VA, and CSM
- Lead sources and qualification criteria
- Deal stages
- Document folders and required documents
- Approval checkpoints
- Escalation rules
- SOP and template uploads

## Current sandbox state

PurchRock Demo and Northline Demo are fictional seed workspaces. Their stages, folders, and escalation hours are demonstration defaults, not confirmed client policies.

On 22 December 2026 the later re-audit read the live sandbox store at hash `7EAF12B9C6503B9A4007ED719C11D68B461632004DBF316AB65A96DFE0EF51AF`: PurchRock Draft with `publishedVersion` 1, Northline Under Review and never published, Cedar Demo Published version 1. Those records were preserved.

AI-generated configuration must remain a proposal for human review. It must not be published automatically.

A local mock SOP configuration assistant exists in Client Workspaces. It writes draft proposals from untrusted SOP text. It is not a production AI service and it does not publish rules.

SOP file upload accepts a local `.txt` or `.md` file. The engine stores a sanitized filename and untrusted text. Binary files are rejected and never executed.

Workspace notification timing now executes published `businessHoursOnly`, reminder interval, and supported escalation text in the sandbox engine. Legacy approval escalations still use the earlier `configs.escalationHours` values. There is no production scheduler.

A newly created workspace starts with profile defaults from the create form, default permissions, default hours, one New Lead stage, and empty approval, notification, template, SOP, and business-rule records. Submit for review requires company name, workspace code, time zone, at least one operating market, business hours, at least one operating day, at least one active workflow stage, at least one valid approval rule, at least one valid notification rule, and at least one named master document template. Business model, primary contact, business rules, and SOPs are optional for submit.

Workspace Readiness is calculated from those persisted records and lists every missing or invalid required item. Submit and publish still enforce the same checks on the server. An optional starter kit can fill empty required records with existing sandbox defaults. It does not publish configuration.

Client Workspaces UAT classification: FAIL. Details are in `docs/CLIENT_WORKSPACES_UAT.md`.
