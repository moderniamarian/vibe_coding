"use client"

import { useEffect, useRef } from "react"
import { MessageSquare, Brain } from "lucide-react"
import { useChatContext } from "@/context/ChatContext"
import { MessageBubble } from "./MessageBubble"
import { InputBox } from "./InputBox"

export function ChatWindow({ conversationId }: { conversationId: string }) {
  const { getConversation } = useChatContext()
  const conversation = getConversation(conversationId)
  const containerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const messages = conversation?.messages ?? []
  const lastMsg = messages[messages.length - 1]

  // Smooth scroll when new message added
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages.length])

  // Instant scroll while streaming (follows output like a terminal)
  useEffect(() => {
    const container = containerRef.current
    if (!container || !lastMsg?.isStreaming) return
    const threshold = 200
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < threshold
    if (isNearBottom) {
      container.scrollTop = container.scrollHeight
    }
  }, [lastMsg?.content, lastMsg?.reasoning_content, lastMsg?.isStreaming])

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <p className="text-sm">会话不存在</p>
      </div>
    )
  }

  const isEmpty = messages.length === 0 && conversation.messagesLoaded

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center gap-3 px-6 py-3.5 border-b border-border bg-background/80 backdrop-blur">
        <div
          className={`w-7 h-7 rounded-lg flex items-center justify-center ${
            conversation.mode === "reasoner"
              ? "bg-purple-100 dark:bg-purple-950"
              : "bg-blue-100 dark:bg-blue-950"
          }`}
        >
          {conversation.mode === "reasoner" ? (
            <Brain className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          ) : (
            <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          )}
        </div>
        <div>
          <h2 className="text-sm font-medium text-foreground line-clamp-1">{conversation.title}</h2>
          <p className="text-xs text-muted-foreground">
            {conversation.mode === "reasoner"
              ? "推理模式 · deepseek-chat (thinking enabled)"
              : "对话模式 · deepseek-chat"}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div ref={containerRef} className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">
          {!conversation.messagesLoaded ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-5 h-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
          ) : isEmpty ? (
            <EmptyState mode={conversation.mode} />
          ) : (
            messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <InputBox conversationId={conversationId} />
    </div>
  )
}

function EmptyState({ mode }: { mode: "chat" | "reasoner" }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div
        className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 shadow-md ${
          mode === "reasoner"
            ? "bg-gradient-to-br from-purple-500 to-purple-700"
            : "bg-gradient-to-br from-blue-500 to-blue-700"
        }`}
      >
        {mode === "reasoner" ? (
          <Brain className="w-8 h-8 text-white" />
        ) : (
          <MessageSquare className="w-8 h-8 text-white" />
        )}
      </div>
      <h3 className="text-xl font-semibold text-foreground mb-2">
        {mode === "reasoner" ? "推理模式" : "开始对话"}
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
        {mode === "reasoner"
          ? "deepseek-reasoner 将在回答前展示完整的推理思考过程，适合复杂问题分析"
          : "向 deepseek-chat 发送任何问题，获取流式 AI 回复"}
      </p>
    </div>
  )
}
