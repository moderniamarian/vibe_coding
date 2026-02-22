"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useChatContext } from "@/context/ChatContext"
import { Brain } from "lucide-react"

export default function ChatIndexPage() {
  const router = useRouter()
  const { conversations, isLoadingConversations } = useChatContext()

  useEffect(() => {
    if (!isLoadingConversations && conversations.length > 0) {
      router.replace(`/chat/${conversations[0].id}`)
    }
  }, [conversations, isLoadingConversations, router])

  if (isLoadingConversations) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span className="text-sm">正在加载...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-2">
      <p className="text-sm">还没有对话记录</p>
      <p className="text-xs">点击左侧「新建对话」开始</p>
    </div>
  )
}
