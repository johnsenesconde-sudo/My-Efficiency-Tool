# Property data provider comparison

Last updated: 29 December 2026  
Scope: research for Lead Generation V2. No live provider is enabled. No credentials are stored here.

Official pages fetched on 29 December 2026 are marked verified. Anything not confirmed from those pages or existing project files is marked unverified.

## Candidate providers

| Provider | API availability | Required access | Field coverage from fetched docs | Usage restrictions | Endpoint status |
| --- | --- | --- | --- | --- | --- |
| ATTOM Property API | Official developer docs exist | ATTOM developer account and API key in the `apikey` header | Address, property snapshot, identifier, lot, and related property packages are documented | Paid or trial access. Successful 200 responses count toward allowances. Key must stay private | Verified docs: `https://api.developer.attomdata.com/docs` and guides. Example base `https://api.gateway.attomdata.com/propertyapi/v1.0.0/`. Live use is not approved |
| Regrid Parcel API | Official support docs exist | Regrid account token | Parcel GeoJSON, address, APN, owner, point, and area lookup are documented | Billed per returned parcel record. Rate limits documented. Caching rules documented | Verified docs: `https://support.regrid.com/docs/getting-started-api`. Requests go to `https://app.regrid.com/`. Live use is not approved |
| Estated Property API v4 | Official docs exist; Estated is now part of ATTOM | API token | Address, parcel, structure, taxes, assessments, valuation, owner, deeds | Billable when a property object is returned. Docs say the portal is being replaced by ATTOM in Q1 2027 | Verified docs: `https://estated.com/developers/docs/v4/property/overview`. Example `https://apis.estated.com/v4/property`. Live use is not approved |
| Philadelphia DOR parcels | Public dataset with CSV, SHP, GeoJSON, and API download links | Public use under the City of Philadelphia license | Parcel identifiers and standardized address fields | Public use. Confirm current license before production use | Verified catalog: `https://opendataphilly.org/datasets/department-of-records-property-parcels/`. Exact production query parameters beyond the published catalog links remain unverified in this app |
| Philadelphia OPA properties | Public assessment download page | Public download | Ownership, characteristics, and assessment fields are listed on the city portal | Public download. Confirm current license before production use | Verified page: `https://www.phila.gov/property/data/`. A stable machine API contract for this app is unverified |
| Other county assessor or GIS sources | Varies by county | Varies; some require a records request or paid extract | Unverified until a named county source is approved | Do not scrape private contact information | Unverified. No county adapter is live |

## Local V2 behavior

- Mock adapters exist for ATTOM-shaped, Regrid-shaped, Estated-shaped, and county-shaped responses.
- Mock execution performs zero external API calls.
- Live provider sources remain Not Configured or Unavailable.
- The app does not simulate a successful live connection.

## Access still required before any live provider

See the Lead Generation V2 handoff section in `docs/CHATGPT_HANDOFF.md`. Owner approval is required before credentials, paid plans, or public-dataset ingestion are enabled.
