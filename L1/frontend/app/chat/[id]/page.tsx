"use client"

import { useEffect } from "react"
import { useParams } from "next/navigation"
import { ChatWindow } from "@/components/ChatWindow"
import { useChatContext } from "@/context/ChatContext"

export default function ConversationPage() {
  const params = useParams()
  const id = Array.isArray(params.id) ? params.id[0] : (params.id as string)
  const { loadConversationMessages, syncCurrentMode, conversations } = useChatContext()

  useEffect(() => {
    void loadConversationMessages(id)
  }, [id, loadConversationMessages])

  // Sync mode toggle to this conversation's mode (handles page refresh)
  useEffect(() => {
    const conv = conversations.find((c) => c.id === id)
    if (conv) syncCurrentMode(conv.mode)
  }, [id, conversations, syncCurrentMode])

  return <ChatWindow conversationId={id} />
}
