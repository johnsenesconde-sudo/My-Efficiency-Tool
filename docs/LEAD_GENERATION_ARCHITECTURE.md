# Lead Generation Center V1 architecture

Last updated: 28 December 2026  
Scope: local sandbox only. This is not production multi-tenant storage.

## Purpose

Lead Generation Center discovers candidate opportunities from authorized local sources, scores them against published campaign criteria, and transfers approved records into the canonical Lead Management store.

It does not replace Lead Management, Lead List Enrichment, or Dead Lead Reactivation. Those modules share `.data/reva-os.json` lead records.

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

Existing lead IDs are preserved. Migration is additive. A shared name, phone, or address creates a duplicate-candidate flag. It does not merge records.

## Flow

Opportunity Discovery → optional Lead Enrichment → Human Review → Approved Lead Management Handoff → VA Assignment.

Dead Lead Reactivation can surface existing leads as reactivation opportunities. Transfer of those opportunities reuses the existing lead ID.

## Scoring

Score version `lg-score-v1` is deterministic and ranges from 0 to 100. Default weights:

- Geographic 25
- Property type 20
- Estimated value 20
- Estimated equity 20
- Ownership duration 15

The score is a criteria match. It is not seller motivation, conversion probability, or outreach permission. Missing required fields produce `review`, not a confirmed match.

## Source states

Sources are labeled `Connected`, `Mock`, `Not Configured`, or `Unavailable`. V1 local sources are Mock. GHL, Podio, county records, and property providers stay Not Configured or Unavailable. No source is displayed as Connected.

## Authorization

Engine actions check workspace membership, records permission, and role:

- VA cannot create campaigns, run discovery, approve, or transfer
- CSM can configure, review, approve, transfer, and assign
- Client can configure criteria and review authorized opportunities
- Restricted and unknown-permission records cannot enter an actionable transfer queue
- Account projection removes other-workspace records

These are local sandbox controls, not production RLS.

## Out of scope

Live property providers, Firecrawl, paid AI, Five9 expansion, outreach, CRM writes, and remote n8n changes.
