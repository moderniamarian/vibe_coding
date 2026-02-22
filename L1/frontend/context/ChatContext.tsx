"use client"

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  apiGetConversations,
  apiCreateConversation,
  apiRenameConversation,
  apiUpdateConversation,
  apiDeleteConversation,
  apiGetMessages,
  streamMessage,
  type ConversationMeta,
  type MessageData,
} from "@/lib/api"

// ─── Types ────────────────────────────────────────────────────────────────────

export type ConversationMode = "chat" | "reasoner"

export type Message = {
  id: string
  role: "user" | "assistant"
  content: string
  reasoning_content?: string
  isStreaming?: boolean
  isThinking?: boolean
  created_at: string
}

export type Conversation = {
  id: string
  title: string
  mode: ConversationMode
  messages: Message[]
  messagesLoaded: boolean
  created_at: string
}

type ChatContextValue = {
  conversations: Conversation[]
  selectedId: string | null
  isGenerating: boolean
  isLoadingConversations: boolean
  currentMode: ConversationMode
  /** 切换当前会话模式，同步到后端 */
  setCurrentMode: (m: ConversationMode) => void
  /** 仅同步 UI，不写后端（用于导航/刷新时对齐 toggle 状态） */
  syncCurrentMode: (m: ConversationMode) => void
  selectConversation: (id: string) => void
  loadConversationMessages: (id: string) => Promise<void>
  newConversation: () => void
  renameConversation: (id: string, title: string) => void
  deleteConversation: (id: string) => void
  sendMessage: (content: string) => void
  stopGeneration: () => void
  getConversation: (id: string) => Conversation | undefined
}

const ChatContext = createContext<ChatContextValue | null>(null)

export function useChatContext() {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error("useChatContext must be inside <ChatProvider>")
  return ctx
}

// ─── Converters ───────────────────────────────────────────────────────────────

function toMessage(m: MessageData): Message {
  return {
    id: String(m.id),
    role: m.role,
    content: m.content,
    reasoning_content: m.reasoning_content ?? undefined,
    created_at: m.created_at,
  }
}

function toConversation(c: ConversationMeta): Conversation {
  return {
    id: String(c.id),
    title: c.title,
    mode: c.mode as ConversationMode,
    messages: [],
    messagesLoaded: false,
    created_at: c.created_at,
  }
}

let _tempIdCounter = -1
function tempId() {
  return `temp-${_tempIdCounter--}`
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [currentMode, _setCurrentMode] = useState<ConversationMode>("chat")

  // Stable refs to avoid stale closures
  const convRef = useRef(conversations)
  convRef.current = conversations
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const isGeneratingRef = useRef(isGenerating)
  isGeneratingRef.current = isGenerating
  const abortRef = useRef<AbortController | null>(null)

  // ── Load conversations on mount ──────────────────────────────────────────────

  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null
    if (!token) {
      setIsLoadingConversations(false)
      return
    }
    apiGetConversations()
      .then((list) => setConversations(list.map(toConversation)))
      .catch(console.error)
      .finally(() => setIsLoadingConversations(false))
  }, [])

  // ── Switch mode ──────────────────────────────────────────────────────────────

  /** 仅同步 UI，不写后端（导航/刷新时使用） */
  const syncCurrentMode = useCallback((mode: ConversationMode) => {
    _setCurrentMode(mode)
  }, [])

  /** 用户主动切换：更新当前会话 mode + 写后端 */
  const setCurrentMode = useCallback((mode: ConversationMode) => {
    _setCurrentMode(mode)
    const curId = selectedIdRef.current
    if (!curId) return
    setConversations((prev) =>
      prev.map((c) => (c.id === curId ? { ...c, mode } : c)),
    )
    void apiUpdateConversation(Number(curId), { mode }).catch(console.error)
  }, [])

  // ── Navigation ──────────────────────────────────────────────────────────────

  const selectConversation = useCallback(
    (id: string) => {
      setSelectedId(id)
      const conv = convRef.current.find((c) => c.id === id)
      if (conv) _setCurrentMode(conv.mode)
      router.push(`/chat/${id}`)
    },
    [router],
  )

  // ── Load messages (lazy per conversation) ───────────────────────────────────

  const loadConversationMessages = useCallback(async (id: string) => {
    const conv = convRef.current.find((c) => c.id === id)
    if (!conv || conv.messagesLoaded) return
    try {
      const msgs = await apiGetMessages(Number(id))
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, messages: msgs.map(toMessage), messagesLoaded: true } : c)),
      )
    } catch (err) {
      console.error("Failed to load messages:", err)
      // Mark as loaded even on error to avoid infinite retry loops
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, messagesLoaded: true } : c)),
      )
    }
  }, [])

  // ── New conversation ─────────────────────────────────────────────────────────

  const newConversation = useCallback(() => {
    void (async () => {
      try {
        const data = await apiCreateConversation("新对话", currentMode)
        const conv = { ...toConversation(data), messagesLoaded: true }
        setConversations((prev) => [conv, ...prev])
        setSelectedId(conv.id)
        router.push(`/chat/${conv.id}`)
      } catch (err) {
        console.error("Failed to create conversation:", err)
      }
    })()
  }, [currentMode, router])

  // ── Rename ───────────────────────────────────────────────────────────────────

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)))
    void apiRenameConversation(Number(id), title).catch(console.error)
  }, [])

  // ── Delete ───────────────────────────────────────────────────────────────────

  const deleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id)
        if (selectedIdRef.current === id) {
          if (next.length > 0) {
            setSelectedId(next[0].id)
            router.push(`/chat/${next[0].id}`)
          } else {
            setSelectedId(null)
            router.push("/chat")
          }
        }
        return next
      })
      void apiDeleteConversation(Number(id)).catch(console.error)
    },
    [router],
  )

  // ── Get conversation ─────────────────────────────────────────────────────────

  const getConversation = useCallback((id: string) => convRef.current.find((c) => c.id === id), [])

  // ── Stop generation ──────────────────────────────────────────────────────────

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsGenerating(false)
    const curId = selectedIdRef.current
    if (!curId) return
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== curId
          ? c
          : {
              ...c,
              messages: c.messages.map((m) =>
                m.isStreaming ? { ...m, isStreaming: false, isThinking: false } : m,
              ),
            },
      ),
    )
  }, [])

  // ── Send message ─────────────────────────────────────────────────────────────

  const sendMessage = useCallback((content: string) => {
    const curId = selectedIdRef.current
    if (!curId || isGeneratingRef.current) return

    const conv = convRef.current.find((c) => c.id === curId)
    if (!conv) return

    const isReasoner = conv.mode === "reasoner"
    const userTempId = tempId()
    const aiTempId = tempId()

    const userMsg: Message = {
      id: userTempId,
      role: "user",
      content,
      created_at: new Date().toISOString(),
    }
    const aiMsg: Message = {
      id: aiTempId,
      role: "assistant",
      content: "",
      reasoning_content: isReasoner ? "" : undefined,
      isStreaming: true,
      isThinking: isReasoner,
      created_at: new Date().toISOString(),
    }

    setConversations((prev) =>
      prev.map((c) =>
        c.id !== curId
          ? c
          : { ...c, messages: [...c.messages, userMsg, aiMsg] },
      ),
    )

    setIsGenerating(true)
    abortRef.current = new AbortController()

    void streamMessage(
      Number(curId),
      content,
      // onThinking
      (delta) => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id !== curId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id !== aiTempId
                      ? m
                      : { ...m, reasoning_content: (m.reasoning_content ?? "") + delta },
                  ),
                },
          ),
        )
      },
      // onMessage
      (delta) => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id !== curId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id !== aiTempId
                      ? m
                      : { ...m, content: m.content + delta, isThinking: false },
                  ),
                },
          ),
        )
      },
      // onDone — update with final persisted content
      (result) => {
        setConversations((prev) =>
          prev.map((c) =>
            c.id !== curId
              ? c
              : {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id !== aiTempId
                      ? m
                      : {
                          ...m,
                          content: result.content,
                          reasoning_content: result.reasoning_content || undefined,
                          isStreaming: false,
                          isThinking: false,
                        },
                  ),
                },
          ),
        )
        // Update conversation title if auto-named
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== curId) return c
            const updated = { ...c }
            // The backend auto-titles on first message; re-fetch from state is enough
            // since we passed the title update already via the messages route
            return updated
          }),
        )
        setIsGenerating(false)
        abortRef.current = null
        // Refresh conversation title from the server (backend auto-renamed it)
        void apiGetConversations().then((list) => {
          setConversations((prev) =>
            prev.map((c) => {
              const serverConv = list.find((s) => String(s.id) === c.id)
              return serverConv ? { ...c, title: serverConv.title } : c
            }),
          )
        })
      },
      abortRef.current.signal,
    ).catch((err) => {
      if ((err as Error).name === "AbortError") return
      console.error("Stream error:", err)
      setConversations((prev) =>
        prev.map((c) =>
          c.id !== curId
            ? c
            : {
                ...c,
                messages: c.messages.map((m) =>
                  m.id !== aiTempId
                    ? m
                    : {
                        ...m,
                        content: m.content || "（请求失败，请重试）",
                        isStreaming: false,
                        isThinking: false,
                      },
                ),
              },
        ),
      )
      setIsGenerating(false)
      abortRef.current = null
    })
  }, [])

  return (
    <ChatContext.Provider
      value={{
        conversations,
        selectedId,
        isGenerating,
        isLoadingConversations,
        currentMode,
        setCurrentMode,
        syncCurrentMode,
        selectConversation,
        loadConversationMessages,
        newConversation,
        renameConversation,
        deleteConversation,
        sendMessage,
        stopGeneration,
        getConversation,
      }}
    >
      {children}
    </ChatContext.Provider>
  )
}
