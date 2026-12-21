/** Email bodies are untrusted. Callers must render the result as text, never as HTML. */
export function emailTextToSafeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

const THREAD_ID = /^[A-Za-z0-9_-]{1,128}$/

export function gmailThreadUrl(threadId: string): string | null {
  if (!THREAD_ID.test(threadId)) return null
  return `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(threadId)}`
}
