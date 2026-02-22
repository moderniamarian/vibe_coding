"use client"

import { useState, useRef, useEffect } from "react"
import { Plus, MessageSquare, Brain, Pencil, Trash2, Check, X } from "lucide-react"
import { useChatContext, type Conversation } from "@/context/ChatContext"
import { cn } from "@/lib/utils"

export function Sidebar() {
  const { conversations, selectedId, currentMode, newConversation, renameConversation, deleteConversation, selectConversation } =
    useChatContext()
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const renameInputRef = useRef<HTMLInputElement>(null)
  const [username, setUsername] = useState("用户")

  useEffect(() => {
    setUsername(localStorage.getItem("auth_user") ?? "用户")
  }, [])

  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus()
      renameInputRef.current.select()
    }
  }, [renamingId])

  const startRename = (conv: Conversation) => {
    setRenamingId(conv.id)
    setRenameValue(conv.title)
  }

  const commitRename = () => {
    if (renamingId && renameValue.trim()) {
      renameConversation(renamingId, renameValue.trim())
    }
    setRenamingId(null)
  }

  const cancelRename = () => setRenamingId(null)

  const handleLogout = () => {
    localStorage.removeItem("auth_user")
    window.location.href = "/login"
  }

  return (
    <aside className="w-72 flex-shrink-0 flex flex-col h-full bg-sidebar border-r border-sidebar-border">
      {/* Header */}
      <div className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-sm">
            <Brain className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-sidebar-foreground text-sm">DeepSeek Chat</span>
        </div>
        <button
          onClick={newConversation}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-sidebar-foreground bg-sidebar-accent/60 hover:bg-sidebar-accent transition-colors border border-sidebar-border"
        >
          <Plus className="w-4 h-4" />
          新建对话
          <span className="ml-auto text-xs px-1.5 py-0.5 rounded bg-sidebar-border/60 text-sidebar-foreground/60">
            {currentMode === "reasoner" ? "推理" : "对话"}
          </span>
        </button>
      </div>

      {/* Conversation list */}
      <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {conversations.length === 0 && (
          <p className="text-xs text-sidebar-foreground/40 text-center py-10">暂无对话记录</p>
        )}
        {conversations.map((conv) => (
          <ConvItem
            key={conv.id}
            conv={conv}
            isSelected={conv.id === selectedId}
            isRenaming={conv.id === renamingId}
            renameValue={renameValue}
            renameInputRef={renameInputRef}
            onSelect={() => selectConversation(conv.id)}
            onStartRename={() => startRename(conv)}
            onRenameChange={setRenameValue}
            onCommitRename={commitRename}
            onCancelRename={cancelRename}
            onDelete={() => deleteConversation(conv.id)}
          />
        ))}
      </nav>

      {/* User info */}
      <div className="p-3 border-t border-sidebar-border">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center flex-shrink-0">
              <span className="text-xs font-bold text-white">{username.slice(0, 1).toUpperCase()}</span>
            </div>
            <span className="text-sm text-sidebar-foreground truncate">{username}</span>
          </div>
          <button
            onClick={handleLogout}
            className="flex-shrink-0 text-xs text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors px-2 py-1 rounded hover:bg-sidebar-accent"
          >
            退出
          </button>
        </div>
      </div>
    </aside>
  )
}

// ── Conversation item ──────────────────────────────────────────────────────────

type ConvItemProps = {
  conv: Conversation
  isSelected: boolean
  isRenaming: boolean
  renameValue: string
  renameInputRef: React.RefObject<HTMLInputElement>
  onSelect: () => void
  onStartRename: () => void
  onRenameChange: (v: string) => void
  onCommitRename: () => void
  onCancelRename: () => void
  onDelete: () => void
}

function ConvItem({
  conv,
  isSelected,
  isRenaming,
  renameValue,
  renameInputRef,
  onSelect,
  onStartRename,
  onRenameChange,
  onCommitRename,
  onCancelRename,
  onDelete,
}: ConvItemProps) {
  return (
    <div
      className={cn(
        "group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors",
        isSelected
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
      )}
      onClick={isRenaming ? undefined : onSelect}
    >
      {/* Mode icon */}
      {conv.mode === "reasoner" ? (
        <Brain className="w-3.5 h-3.5 flex-shrink-0 text-purple-500" />
      ) : (
        <MessageSquare className="w-3.5 h-3.5 flex-shrink-0 text-blue-500" />
      )}

      {/* Title or rename input */}
      {isRenaming ? (
        <input
          ref={renameInputRef}
          value={renameValue}
          onChange={(e) => onRenameChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onCommitRename()
            if (e.key === "Escape") onCancelRename()
          }}
          onBlur={onCommitRename}
          onClick={(e) => e.stopPropagation()}
          className="flex-1 bg-transparent text-sm outline-none border-b border-sidebar-foreground/40 pb-0.5 min-w-0"
        />
      ) : (
        <span className="flex-1 text-sm truncate">{conv.title}</span>
      )}

      {/* Action buttons (hover) */}
      {!isRenaming && (
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onStartRename()
            }}
            className="p-1 rounded hover:bg-sidebar-border/60"
            title="重命名"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
            className="p-1 rounded hover:bg-destructive/20 hover:text-destructive"
            title="删除"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Rename confirm/cancel */}
      {isRenaming && (
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onCommitRename()
            }}
            className="p-1 rounded hover:bg-sidebar-accent"
          >
            <Check className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation()
              onCancelRename()
            }}
            className="p-1 rounded hover:bg-sidebar-accent"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  )
}
