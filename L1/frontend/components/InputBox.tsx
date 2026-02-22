"use client"

import { useState, useRef, useCallback } from "react"
import { Send, Square } from "lucide-react"
import { useChatContext } from "@/context/ChatContext"
import { ModelModeSwitch } from "./ModelModeSwitch"
import { cn } from "@/lib/utils"

export function InputBox({ conversationId }: { conversationId: string }) {
  const { sendMessage, stopGeneration, isGenerating, currentMode } = useChatContext()
  const [value, setValue] = useState("")
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const submit = useCallback(() => {
    const trimmed = value.trim()
    if (!trimmed || isGenerating) return
    sendMessage(trimmed)
    setValue("")
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto"
    }
  }, [value, isGenerating, sendMessage])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value)
    const el = e.target
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }

  return (
    <div className="flex-shrink-0 border-t border-border bg-background/95 backdrop-blur p-4">
      <div className="max-w-3xl mx-auto">
        <div className={cn(
          "flex items-end gap-3 rounded-2xl border bg-background px-3 py-2.5 shadow-sm transition-shadow",
          currentMode === "reasoner"
            ? "border-purple-200 dark:border-purple-800 focus-within:ring-2 focus-within:ring-purple-400/40"
            : "border-border focus-within:ring-2 focus-within:ring-ring/50",
        )}>
          {/* Mode switch */}
          <div className="flex-shrink-0 pb-0.5">
            <ModelModeSwitch />
          </div>

          {/* Textarea */}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder="输入消息... (Enter 发送，Shift+Enter 换行)"
            rows={1}
            disabled={false}
            className="flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground min-h-[24px] max-h-[200px] leading-6 py-0.5"
          />

          {/* Send / Stop */}
          <button
            onClick={isGenerating ? stopGeneration : submit}
            disabled={!isGenerating && !value.trim()}
            className={cn(
              "flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-xl transition-all pb-0.5",
              isGenerating
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/85 shadow-sm"
                : value.trim()
                  ? "bg-primary text-primary-foreground hover:bg-primary/85 shadow-sm"
                  : "bg-muted text-muted-foreground cursor-not-allowed opacity-50",
            )}
            title={isGenerating ? "停止生成" : "发送"}
          >
            {isGenerating ? (
              <Square className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <p className="text-center text-xs text-muted-foreground/50 mt-2">
          {currentMode === "reasoner"
            ? "推理模式 · 思考过程将实时显示"
            : "对话模式 · 直接流式回复"}
        </p>
      </div>
    </div>
  )
}
