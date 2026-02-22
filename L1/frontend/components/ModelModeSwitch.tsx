"use client"

import { MessageSquare, Brain } from "lucide-react"
import { useChatContext, type ConversationMode } from "@/context/ChatContext"
import { cn } from "@/lib/utils"

export function ModelModeSwitch() {
  const { currentMode, setCurrentMode } = useChatContext()

  return (
    <div className="flex items-center rounded-lg border border-border bg-muted/60 p-0.5 gap-0.5">
      <ModeBtn
        mode="chat"
        active={currentMode === "chat"}
        label="对话"
        icon={<MessageSquare className="w-3 h-3" />}
        onClick={() => setCurrentMode("chat")}
      />
      <ModeBtn
        mode="reasoner"
        active={currentMode === "reasoner"}
        label="推理"
        icon={<Brain className="w-3 h-3" />}
        onClick={() => setCurrentMode("reasoner")}
      />
    </div>
  )
}

function ModeBtn({
  mode,
  active,
  label,
  icon,
  onClick,
}: {
  mode: ConversationMode
  active: boolean
  label: string
  icon: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-all",
        active
          ? mode === "reasoner"
            ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 shadow-sm"
            : "bg-background text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  )
}
