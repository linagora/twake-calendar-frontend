export interface ChatRequest {
  email: string
  fallbackUrl: string | null
  conversationName?: string
}

export interface DockedChat {
  request: ChatRequest
  isMinimized: boolean
  lastOpened: number
}

export type ChatStatus = 'loading' | 'ready' | 'failed'

export const AVATAR_SIZE = 48
export const AVATAR_STEP = 60
export const DOCK_EDGE = 16
export const VISIBLE_AVATARS = 3
