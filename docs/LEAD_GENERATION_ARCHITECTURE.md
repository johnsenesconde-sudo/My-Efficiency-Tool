# Lead Generation Center architecture

Last updated: 29 December 2026  
Scope: local sandbox only. This is not production multi-tenant storage.

## Purpose

Lead Generation Center discovers candidate opportunities from authorized local sources, scores them against published campaign criteria and applicable workspace business rules, and transfers approved records into the canonical Lead Management store.

It does not replace Lead Management, Lead List Enrichment, or Dead Lead Reactivation. Those modules share `.data/reva-os.json` lead records.

V1 synthetic discovery remains available. V2 adds published-rule qualification, dataset import, source metadata, mocked provider adapters, and local schedule configuration.

## Canonical records

| Record | Identity | Store |
| --- | --- | --- |
| Lead | `L-PR-001` and later workspace lead IDs | `leads` |
| Contact | `C-{leadId}` for migrated leads | `contacts` |
| Property | `P-{leadId}` for migrated leads | `properties` |
| Campaign | `CMP-PR-DEMO` and generated `CMP-*` | `campaigns` |
| Opportunity | `OPP-*` | `opportunities` |
| Discovery run | `DR-*` | `discoveryRuns` |
| Source | `{clientId}-src-*` | `leadSources` |
| Dataset import | `IMP-*` | `datasetImports` |
| Discovery schedule | `SCH-*` | `discoverySchedules` |
| Adapter usage | `ADP-*` | `adapterUsage` |

Existing lead IDs are preserved. Migration is additive. A shared name, phone, or address creates a duplicate-candidate flag. It does not merge records.

## Flow

Opportunity Discovery → optional Lead Enrichment → Human Review → Approved Lead Management Handoff → VA Assignment.

Dead Lead Reactivation can surface existing leads as reactivation opportunities. Transfer of those opportunities reuses the existing lead ID.

## Business-rule qualification

`src/reva-os/lead-generation-v2.ts` evaluates the applicable workspace configuration:

- Current business rules when the workspace is Published or has never been published
- Otherwise the latest Published snapshot
- Draft rules after a publish do not override that snapshot

Each opportunity records `businessRuleVersion`, `businessRuleOrigin`, and `qualificationExplanation`. Invalid published ranges or scoring weights are rejected before qualification. Missing required information produces `review`, not a confirmed match.

Campaign criteria from V1 still score the opportunity. Workspace markets, property types, value ranges, equity, ownership duration, exclusions, required fields, and scoring weights are then applied.

## Scoring

Score version `lg-score-v1` is deterministic and ranges from 0 to 100. Default weights:

- Geographic 25
- Property type 20
- Estimated value 20
- Estimated equity 20
- Ownership duration 15

The score is a criteria match. It is not seller motivation, conversion probability, or outreach permission.

## Source manager

Each source stores provider name, authorization status, connection status, last successful import, field mapping, provenance, usage restrictions, duplicate policy, and error history.

Local Mock sources include CSV, XLSX, CRM exports, referral intake, inbound seller intake, existing leads, and the synthetic fixture. Property providers, county records, GHL, and Podio stay Not Configured or Unavailable. No source is displayed as Connected.

## Dataset import

Authorized users can preview and import CSV or parsed XLSX rows through `POST /api/reva-os/dataset-preview` and `importPropertyDataset`. Column mapping uses suggested aliases and can accept an explicit `fieldMapping`. Filenames are sanitized. Uploaded contents are untrusted and never executed. Original source values stay on the opportunity. Missing information requires review. Duplicate candidates remain independent. The current Lead Generation UI uses the suggested mapping and does not yet expose a full column-mapping editor.

## Adapters and scheduling

`src/reva-os/property-data-adapter.ts` defines a mock adapter contract with geographic filters, pagination, result limits, validation, errors, and usage tracking. Mock execution performs zero external API calls.

Local daily or weekly schedules can be saved and evaluated from the simulated clock. Automatic external execution stays disabled. This is not a production scheduler.

Provider comparison: `docs/PROPERTY_DATA_PROVIDERS.md`.

## Authorization

Engine actions check workspace membership, records permission, and role:

- VA cannot create campaigns, run discovery, import datasets, approve, or transfer
- CSM can configure, review, approve, transfer, and assign
- Client can configure criteria and review authorized opportunities
- Restricted and unknown-permission records cannot enter an actionable transfer queue
- Writes bind to the selected workspace. A crafted `clientId` is rejected
- Account projection removes other-workspace records

These are local sandbox controls, not production RLS.

## Out of scope

Live property providers, paid APIs, scraping private contact information, Firecrawl, paid AI, Five9 expansion, outreach, CRM writes, and remote n8n changes.
