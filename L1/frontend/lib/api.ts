const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

// ─── Token helpers ────────────────────────────────────────────────────────────

function getToken(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem("auth_token")
}

function buildHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getToken()
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

async function apiFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { ...buildHeaders(), ...((init.headers as Record<string, string>) ?? {}) },
  })

  if (res.status === 401) {
    localStorage.removeItem("auth_token")
    localStorage.removeItem("auth_user")
    if (typeof window !== "undefined") window.location.href = "/login"
    throw new Error("Unauthorized")
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { detail?: string }).detail ?? `HTTP ${res.status}`)
  }

  return res
}

// ─── Health ───────────────────────────────────────────────────────────────────

export async function fetchHealth() {
  const res = await fetch(`${BASE_URL}/api/health`, { cache: "no-store" })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<{ status: string; timestamp: string; version: string }>
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export type AuthResponse = { access_token: string; token_type: string; username: string }

export async function apiRegister(username: string, password: string): Promise<AuthResponse> {
  const res = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  })
  return res.json()
}

export async function apiLogin(username: string, password: string): Promise<AuthResponse> {
  const res = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  })
  return res.json()
}

// ─── Conversations ────────────────────────────────────────────────────────────

export type ConversationMeta = {
  id: number
  title: string
  mode: string
  created_at: string
  updated_at: string
}

export async function apiGetConversations(): Promise<ConversationMeta[]> {
  const res = await apiFetch("/api/conversations")
  return res.json()
}

export async function apiCreateConversation(title: string, mode: string): Promise<ConversationMeta> {
  const res = await apiFetch("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ title, mode }),
  })
  return res.json()
}

export async function apiRenameConversation(id: number, title: string): Promise<ConversationMeta> {
  const res = await apiFetch(`/api/conversations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  })
  return res.json()
}

export async function apiUpdateConversation(
  id: number,
  patch: { title?: string; mode?: string },
): Promise<ConversationMeta> {
  const res = await apiFetch(`/api/conversations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  })
  return res.json()
}

export async function apiDeleteConversation(id: number): Promise<void> {
  await apiFetch(`/api/conversations/${id}`, { method: "DELETE" })
}

// ─── Messages ─────────────────────────────────────────────────────────────────

export type MessageData = {
  id: number
  conversation_id: number
  role: "user" | "assistant"
  content: string
  reasoning_content: string | null
  created_at: string
}

export async function apiGetMessages(convId: number): Promise<MessageData[]> {
  const res = await apiFetch(`/api/conversations/${convId}/messages`)
  return res.json()
}

// ─── Streaming message ────────────────────────────────────────────────────────

export async function streamMessage(
  convId: number,
  content: string,
  onThinking: (delta: string) => void,
  onMessage: (delta: string) => void,
  onDone: (result: { reasoning_content: string; content: string }) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(`${BASE_URL}/api/conversations/${convId}/messages`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({ content }),
    signal,
  })

  if (res.status === 401) {
    localStorage.removeItem("auth_token")
    if (typeof window !== "undefined") window.location.href = "/login"
    throw new Error("Unauthorized")
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let currentEvent = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      let idx: number
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).trim()
        buffer = buffer.slice(idx + 1)

        if (!line) {
          currentEvent = ""
          continue
        }

        if (line.startsWith("event: ")) {
          currentEvent = line.slice(7).trim()
        } else if (line.startsWith("data: ")) {
          const data = JSON.parse(line.slice(6))
          if (currentEvent === "thinking") onThinking(data.delta)
          else if (currentEvent === "message") onMessage(data.delta)
          else if (currentEvent === "done") onDone(data)
          else if (currentEvent === "error") throw new Error(data.detail)
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}
