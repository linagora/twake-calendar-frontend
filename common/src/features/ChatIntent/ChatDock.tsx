import { Box, Portal } from '@linagora/twake-mui'
import {
  useCallback,
  useLayoutEffect,
  useState,
  type ReactElement,
  type RefObject
} from 'react'
import { ChatIntentPanel } from './ChatIntentPanel'
import { MinimizedChatsMenu } from './MinimizedChatsMenu'
import {
  AVATAR_STEP,
  DOCK_EDGE,
  VISIBLE_AVATARS,
  type DockedChat
} from './types'

export function ChatDock({
  chats,
  dockRef,
  onInsetChange,
  setMinimized,
  close
}: {
  chats: DockedChat[]
  dockRef: RefObject<HTMLDivElement | null>
  onInsetChange: (inset: number) => void
  setMinimized: (email: string, minimized: boolean) => void
  close: (email: string) => void
}): ReactElement {
  const minimized = chats
    .filter(chat => chat.isMinimized)
    .sort((left, right) => right.lastOpened - left.lastOpened)
  const visibleAvatars = minimized.slice(0, VISIBLE_AVATARS)
  const overflow = minimized.slice(VISIBLE_AVATARS)
  const dockRight = minimized.length > 0 ? DOCK_EDGE + AVATAR_STEP : 8
  // The portal mounts the dock after this component's own effects
  const [dock, setDock] = useState<HTMLDivElement | null>(null)
  const attachDock = useCallback(
    (node: HTMLDivElement | null) => {
      dockRef.current = node
      setDock(node)
    },
    [dockRef]
  )

  // The Mail composer docks at the left of the chats, not over them
  useLayoutEffect(() => {
    if (!dock) {
      onInsetChange(0)
      return
    }
    const measure = (): void => onInsetChange(dockRight + dock.offsetWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(dock)
    return (): void => observer.disconnect()
  }, [dock, dockRight, onInsetChange])

  return (
    <>
      {chats.length > 0 && (
        <Portal>
          <Box
            ref={attachDock}
            sx={theme => ({
              position: 'fixed',
              right: dockRight,
              bottom: 8,
              maxWidth: `calc(100% - ${dockRight + 8}px)`,
              maxHeight: '100dvh',
              display: 'flex',
              flexDirection: 'row-reverse',
              alignItems: 'flex-end',
              gap: 1.5,
              p: '8px',
              overflowX: 'auto',
              zIndex: theme.zIndex.modal + 1
            })}
          >
            {chats.map(({ request, isMinimized }) => (
              <ChatIntentPanel
                key={request.email}
                request={request}
                isMinimized={isMinimized}
                avatarIndex={visibleAvatars.findIndex(
                  chat => chat.request === request
                )}
                onMinimizedChange={setMinimized}
                onClose={close}
              />
            ))}
            {overflow.length > 0 && (
              <MinimizedChatsMenu
                chats={overflow}
                onRestore={email => setMinimized(email, false)}
              />
            )}
          </Box>
        </Portal>
      )}
    </>
  )
}
