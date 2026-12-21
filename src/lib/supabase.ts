import { createBrowserClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"

const CONFIG_ERROR =
  "Sign-in is not configured. The Supabase URL or publishable key is missing from the local environment."

function readConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ""
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ""
  if (!url || !key) return null
  return { url, key }
}

export function supabaseConfigError(): string | null {
  return readConfig() ? null : CONFIG_ERROR
}

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient | null {
  const config = readConfig()
  if (!config) return null
  if (!client) {
    client = createBrowserClient(config.url, config.key)
  }
  return client
}
