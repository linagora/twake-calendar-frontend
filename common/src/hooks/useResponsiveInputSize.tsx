import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { createContext, useContext } from 'react'

type InputSize = 'small' | 'medium'

export const ResponsiveInputSizeContext = createContext<InputSize | null>(null)

export const useResponsiveInputSize = (stackFields?: boolean): InputSize => {
  const size = useContext(ResponsiveInputSizeContext)
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  if (stackFields !== undefined) return stackFields ? 'medium' : 'small'
  return size ?? (isMobile ? 'medium' : 'small')
}
