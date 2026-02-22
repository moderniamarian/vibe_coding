"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChatProvider } from "@/context/ChatContext"
import { Sidebar } from "@/components/Sidebar"

export function ChatShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const user = localStorage.getItem("auth_token")
    if (!user) {
      router.replace("/login")
    } else {
      setChecked(true)
    }
  }, [router])

  if (!checked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      </div>
    )
  }

  return (
    <ChatProvider>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar />
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden">{children}</main>
      </div>
    </ChatProvider>
  )
}
