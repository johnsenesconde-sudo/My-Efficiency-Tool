import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { accountPlugin } from "./server/account-plugin.ts"
import { acquisitionsPlugin } from "./server/acquisitions-plugin.ts"
import { deadLeadPlugin } from "./server/dead-lead-plugin.ts"
import { leadEnrichmentPlugin } from "./server/lead-enrichment-plugin.ts"
import { leadGenerationPlugin } from "./server/lead-generation-plugin.ts"
import { revaOsPlugin } from "./server/reva-os-plugin.ts"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "")
  return {
    plugins: [react(), tailwindcss(), deadLeadPlugin(env), acquisitionsPlugin(env), leadEnrichmentPlugin(env), leadGenerationPlugin(env), revaOsPlugin(env), accountPlugin(env)],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      port: 1234,
      strictPort: true,
      host: "127.0.0.1",
    },
  }
})
