# Lead Generation Center V4

Local Sandbox demonstration. Live provider calls were not made. Proposed SQL was not applied.

## Environment

Server-only, never `VITE_`:

- `N8N_LEAD_GENERATION_URL`
- `N8N_LEAD_GENERATION_KEY`
- `FIRECRAWL_API_KEY`
- `RENTCAST_API_KEY`

Future provider keys stay unset until approved.

## Local behavior

- Search supports the 50 states and a local ZIP index. Unknown ZIPs are not guessed.
- Unsupported filters are listed after a run.
- Demo rows are fictional.
- Staging approval does not insert Lead Management records while contact permission is unknown.
- Super Admin testing is labeled simulation.
- Demo and generate runs accept only the synthetic demonstration source.
- CSV export includes `isDemo`.
- A corrupt existing `.data/lead-generation/index.json` is left unchanged.

## Contracts

Authenticated backend routes live under `/api/lead-generation/`. The browser never receives webhook or provider secrets. The prepared V4 webhook path is `reva-lead-generation/v4`.
