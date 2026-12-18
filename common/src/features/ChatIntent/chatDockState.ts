import type { ChatRequest, DockedChat } from './types'

const MAX_EXPANDED = 2

/** Keep DOM order stable so moving a chat in the dock never reloads its iframe. */
export function expandChat(chats: DockedChat[], email: string): DockedChat[] {
  const otherExpanded = chats
    .filter(chat => chat.request.email !== email && !chat.isMinimized)
    .sort((left, right) => right.lastOpened - left.lastOpened)
    .slice(MAX_EXPANDED - 1)
  const lastOpened = Math.max(0, ...chats.map(chat => chat.lastOpened)) + 1
  return chats.map(chat => {
    if (chat.request.email === email)
      return { ...chat, isMinimized: false, lastOpened }
    if (otherExpanded.includes(chat)) return { ...chat, isMinimized: true }
    return chat
  })
}

export function minimizeChat(chats: DockedChat[], email: string): DockedChat[] {
  return chats.map(chat =>
    chat.request.email === email ? { ...chat, isMinimized: true } : chat
  )
}

export function openChat(
  chats: DockedChat[],
  request: ChatRequest
): DockedChat[] {
  const existing = chats.some(chat => chat.request.email === request.email)
  const next = existing
    ? chats
    : [...chats, { request, isMinimized: true, lastOpened: 0 }]
  return expandChat(next, request.email)
}
