"use client"

import { useState, useEffect, useRef } from "react"
import { ChevronDown, ChevronRight, Brain, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

type ThinkingPanelProps = {
  reasoning_content: string
  isThinking: boolean   // true = 思考阶段正在进行
  isStreaming: boolean  // true = 整条消息还在流式输出（含正文阶段）
}

export function ThinkingPanel({ reasoning_content, isThinking, isStreaming }: ThinkingPanelProps) {
  /**
   * 折叠逻辑：
   *   - 历史消息（!isThinking && !isStreaming）→ 初始折叠
   *   - 思考中（isThinking = true）→ 展开
   *   - 正文流式阶段（isThinking = false, isStreaming = true）→ 自动折叠
   *   - 完成后可手动点击展开/折叠
   */
  const [collapsed, setCollapsed] = useState(!isThinking && !isStreaming)
  const prevThinkingRef = useRef(isThinking)

  useEffect(() => {
    const wasThinking = prevThinkingRef.current
    prevThinkingRef.current = isThinking

    if (isThinking) {
      // 思考开始 → 展开面板
      setCollapsed(false)
    } else if (wasThinking && !isThinking) {
      // 思考刚结束（正文开始）→ 自动折叠
      setCollapsed(true)
    }
  }, [isThinking])

  const isDone = !isThinking && !isStreaming
  const hasContent = reasoning_content.length > 0
  const charCount = reasoning_content.length

  return (
    <div
      className={cn(
        "mb-3 rounded-xl border overflow-hidden transition-colors",
        isThinking
          ? "border-purple-200/80 bg-purple-50/40 dark:border-purple-800/50 dark:bg-purple-950/20"
          : "border-border/50 bg-muted/20",
      )}
    >
      {/* Header */}
      <button
        onClick={() => isDone && setCollapsed((v) => !v)}
        className={cn(
          "w-full flex items-center gap-2 px-4 py-2.5 text-left transition-colors",
          isDone ? "hover:bg-muted/40 cursor-pointer" : "cursor-default",
        )}
      >
        {/* Icon */}
        {isThinking ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-500 flex-shrink-0" />
        ) : (
          <Brain className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
        )}

        {/* Label */}
        <span className="flex-1 text-xs font-medium text-muted-foreground">
          {isThinking
            ? "思考中..."
            : collapsed
            ? "查看思考过程"
            : "思考过程"}
        </span>

        {/* Right side info */}
        {isThinking && hasContent && (
          <span className="text-xs text-muted-foreground/50 tabular-nums">
            {charCount} 字
          </span>
        )}
        {isDone && hasContent && (
          <span className="text-xs text-muted-foreground/40 tabular-nums mr-1">
            {charCount} 字
          </span>
        )}
        {isDone && (
          collapsed
            ? <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
        )}
      </button>

      {/* Content — only when not collapsed */}
      {!collapsed && (
        <div className="border-t border-border/30 px-4 pb-3 pt-2.5 max-h-72 overflow-y-auto">
          <pre className="text-xs text-muted-foreground font-mono whitespace-pre-wrap leading-relaxed">
            {hasContent
              ? reasoning_content
              : isThinking
              ? "..."
              : "（无思考过程）"}
          </pre>
          {/* Blinking cursor while thinking */}
          {isThinking && hasContent && (
            <span className="inline-block w-0.5 h-3 bg-purple-400/70 ml-0.5 animate-pulse" />
          )}
        </div>
      )}
    </div>
  )
}
