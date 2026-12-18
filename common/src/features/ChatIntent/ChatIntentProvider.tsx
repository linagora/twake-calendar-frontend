import {
  createContext,
  useCallback,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { ChatDock } from './ChatDock'
import { expandChat, minimizeChat, openChat } from './chatDockState'
import type { DockedChat } from './types'
import { useChatIntentAvailability } from './useChatIntentAvailability'

function scrollToChat(container: HTMLDivElement | null, email: string): void {
  if (!container) return
  const panel = Array.from(container.children).find(
    child => child.getAttribute('data-chat-attendee') === email
  )
  panel?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

export const ChatIntentContext = createContext<
  | ((
      email: string,
      fallbackUrl: string | null,
      conversationName?: string
    ) => void)
  | null
>(null)

export const ChatDockOpen = createContext(false)

/** Owns the dialog when the attendee popover closes. */
export function ChatIntentProvider({
  children
}: {
  children: ReactNode
}): ReactElement {
  const isAvailable = useChatIntentAvailability()
  const [chats, setChats] = useState<DockedChat[]>([])
  const dockRef = useRef<HTMLDivElement>(null)
  const close = useCallback((email: string) => {
    setChats(current => current.filter(chat => chat.request.email !== email))
  }, [])
  const setMinimized = useCallback((email: string, isMinimized: boolean) => {
    setChats(current =>
      isMinimized ? minimizeChat(current, email) : expandChat(current, email)
    )
  }, [])
  const open = useCallback(
    (email: string, fallbackUrl: string | null, conversationName?: string) => {
      const address = email.trim().toLowerCase()
      scrollToChat(dockRef.current, address)
      setChats(current =>
        openChat(current, { email: address, fallbackUrl, conversationName })
      )
    },
    []
  )

  return (
    <ChatIntentContext.Provider value={isAvailable ? open : null}>
      <ChatDockOpen.Provider value={chats.length > 0}>
        {children}
      </ChatDockOpen.Provider>
      <ChatDock
        chats={chats}
        dockRef={dockRef}
        setMinimized={setMinimized}
        close={close}
      />
    </ChatIntentContext.Provider>
  )
}
