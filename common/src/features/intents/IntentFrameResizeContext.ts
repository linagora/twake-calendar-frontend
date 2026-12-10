import { createContext } from 'react'

export type IntentFrameSize = { width: number; height: number }

export const IntentFrameResizeContext = createContext<
  ((size: IntentFrameSize | null) => void) | null
>(null)
