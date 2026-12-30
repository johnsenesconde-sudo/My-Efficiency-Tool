import { US_STATES, type ResolvedLocation, type SearchConfig } from "./lead-generation-v4-types.ts"

const ZIP_INDEX: Record<string, { state: string; county: string; city: string; market: string }> = {
  "00000": { state: "PA", county: "Philadelphia", city: "Philadelphia", market: "Philadelphia" },
  "19103": { state: "PA", county: "Philadelphia", city: "Philadelphia", market: "Philadelphia" },
  "19104": { state: "PA", county: "Philadelphia", city: "Philadelphia", market: "Philadelphia" },
  "19107": { state: "PA", county: "Philadelphia", city: "Philadelphia", market: "Philadelphia" },
  "10001": { state: "NY", county: "New York", city: "New York", market: "New York" },
  "10002": { state: "NY", county: "New York", city: "New York", market: "New York" },
  "77002": { state: "TX", county: "Harris", city: "Houston", market: "Houston" },
  "77003": { state: "TX", county: "Harris", city: "Houston", market: "Houston" },
  "94102": { state: "CA", county: "San Francisco", city: "San Francisco", market: "San Francisco" },
  "60601": { state: "IL", county: "Cook", city: "Chicago", market: "Chicago" },
}

export function isUsState(value: string) {
  return US_STATES.includes(value.trim().toUpperCase() as (typeof US_STATES)[number])
}

export function resolveZip(zip: string): ResolvedLocation {
  const clean = zip.trim()
  if (!/^\d{5}$/.test(clean)) {
    return { zip: clean, state: null, county: null, city: null, market: null, resolved: false, note: "ZIP codes must be five digits." }
  }
  const hit = ZIP_INDEX[clean]
  if (!hit) {
    return { zip: clean, state: null, county: null, city: null, market: null, resolved: false, note: "This ZIP is not in the local resolver. County was not guessed." }
  }
  return { zip: clean, ...hit, resolved: true, note: "Resolved from the local demonstration ZIP index." }
}

export function resolveSearchLocations(search: SearchConfig) {
  const resolved = search.zips.map(resolveZip)
  const counties = new Set(search.county ? [search.county] : [])
  const states = new Set(search.states.map((row) => row.toUpperCase()))
  for (const row of resolved) {
    if (row.resolved && row.county) counties.add(row.county)
    if (row.resolved && row.state) states.add(row.state)
  }
  return { resolved, counties: [...counties], states: [...states] }
}

export function dependentLocations(state: string) {
  const code = state.trim().toUpperCase()
  const rows = Object.values(ZIP_INDEX).filter((row) => row.state === code)
  return {
    markets: [...new Set(rows.map((row) => row.market))],
    cities: [...new Set(rows.map((row) => row.city))],
    counties: [...new Set(rows.map((row) => row.county))],
    zips: Object.entries(ZIP_INDEX).filter(([, row]) => row.state === code).map(([zip]) => zip),
  }
}
