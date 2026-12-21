const SENTENCE = "That email link is invalid or has expired."

let cachedSentence: string | null = null

/** Remove a Supabase error hash and keep one plain sentence for the login screen. */
export function consumeAuthHashError(): string | null {
  if (typeof window === "undefined") return cachedSentence
  const raw = window.location.hash.replace(/^#/, "")
  if (raw) {
    const params = new URLSearchParams(raw)
    const hasError =
      params.has("error") || params.has("error_code") || params.has("error_description")
    if (hasError) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`)
      cachedSentence = SENTENCE
    }
  }
  return cachedSentence
}
