import { useCallback, useEffect, useState } from "react"
import { emailTextToSafeText } from "@/lib/email-text"
import { getSupabase } from "@/lib/supabase"

export type MailRow = {
  id: string
  mailbox_id: string
  gmail_thread_id: string
  gmail_message_id: string
  subject: string | null
  sender_name: string | null
  sender_email: string | null
  request_quote: string | null
  request_summary: string | null
  deadline_text: string | null
  priority: string | null
  labels: string[] | null
  draft_exists: boolean
  draft_id: string | null
  draft_status: string | null
  review_required: boolean
  body_text: string | null
}

export type ActionRow = {
  id: string
  mailbox_id: string
  gmail_thread_id: string
  sender_name: string | null
  sender_email: string | null
  request_quote: string | null
  request_summary: string | null
  deadline_text: string | null
  priority: string | null
  labels: string[] | null
  draft_exists: boolean
  draft_id: string | null
  draft_status: string | null
  review_required: boolean
  active: boolean
}

function missingTable(message: string) {
  return /relation|schema cache|does not exist|Could not find/i.test(message)
}

export function useDesk(enabled = true) {
  const supabase = getSupabase()
  const [messages, setMessages] = useState<MailRow[]>([])
  const [actions, setActions] = useState<ActionRow[]>([])
  const [statuses, setStatuses] = useState<Record<string, string>>({})
  const [schemaReady, setSchemaReady] = useState<boolean | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!enabled) {
      setMessages([])
      setActions([])
      setStatuses({})
      setSchemaReady(null)
      setLoadError(null)
      return
    }
    if (!supabase) return
    const [mail, queue, tasks] = await Promise.all([
      supabase.from("messages").select("*").order("received_at", { ascending: false }).limit(500),
      supabase.from("action_items").select("*").eq("active", true),
      supabase.from("task_states").select("gmail_thread_id,status,mailbox_id"),
    ])
    const firstError = mail.error || queue.error || tasks.error
    if (firstError && missingTable(firstError.message)) {
      setSchemaReady(false)
      setMessages([])
      setActions([])
      setStatuses({})
      setLoadError(null)
      return
    }
    if (firstError) {
      setLoadError(firstError.message)
      return
    }
    setSchemaReady(true)
    setLoadError(null)
    setMessages((mail.data ?? []) as MailRow[])
    setActions((queue.data ?? []) as ActionRow[])
    const next: Record<string, string> = {}
    for (const row of tasks.data ?? []) {
      next[`${row.mailbox_id}:${row.gmail_thread_id}`] = String(row.status)
    }
    setStatuses(next)
  }, [enabled, supabase])

  useEffect(() => {
    void reload()
  }, [reload])

  async function setStatus(row: ActionRow, status: string) {
    if (!enabled || !supabase) return
    const { error } = await supabase.from("task_states").upsert(
      { mailbox_id: row.mailbox_id, gmail_thread_id: row.gmail_thread_id, status },
      { onConflict: "mailbox_id,gmail_thread_id" },
    )
    if (error) {
      setLoadError(error.message)
      return
    }
    setStatuses((current) => ({ ...current, [`${row.mailbox_id}:${row.gmail_thread_id}`]: status }))
  }

  return {
    messages: messages.map((row) => ({
      ...row,
      body_text: row.body_text ? emailTextToSafeText(row.body_text) : null,
      request_quote: row.request_quote ? emailTextToSafeText(row.request_quote) : null,
    })),
    actions: actions.map((row) => ({
      ...row,
      request_quote: row.request_quote ? emailTextToSafeText(row.request_quote) : null,
    })),
    statuses,
    schemaReady,
    loadError,
    reload,
    setStatus,
  }
}
