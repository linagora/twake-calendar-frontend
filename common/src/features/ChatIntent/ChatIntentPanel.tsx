import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { makeIntents } from '@common/features/MailComposer/mailComposeIntent'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import {
  Box,
  Paper,
  Portal,
  overlayClipPath,
  parseOverlayRegionMessage,
  type OverlayRegion
} from '@linagora/twake-mui'
import type { StartedIntent } from 'cozy-interapp'
import { useEffect, useId, useRef, useState, type ReactElement } from 'react'
import { useI18n } from 'twake-i18n'
import { ChatPanelPlaceholder, chatPanelStyle } from './ChatPanelPlaceholder'
import type { ChatRequest, ChatStatus } from './types'
import { CHAT_ACTION, CHAT_TYPE } from './useChatIntentAvailability'

const CHAT_READY_TIMEOUT_MS = 30_000

function chatDockMinimized(result: unknown): boolean | undefined {
  if (typeof result !== 'object' || result === null) return
  if (!('chatDockAction' in result)) return
  const actions: Record<string, boolean> = { minimize: true, restore: false }
  if (typeof result.chatDockAction !== 'string') return
  return Object.prototype.hasOwnProperty.call(actions, result.chatDockAction)
    ? actions[result.chatDockAction]
    : undefined
}

export function ChatIntentPanel({
  request,
  isMinimized,
  avatarIndex,
  onMinimizedChange,
  onClose
}: {
  request: ChatRequest
  isMinimized: boolean
  avatarIndex: number
  onMinimizedChange: (email: string, minimized: boolean) => void
  onClose: (email: string) => void
}): ReactElement {
  const { t } = useI18n()
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const frameName = `twake-calendar-chat-${useId()}`
  const title = t('chatIntent.title')
  const runningIntent = useRef<StartedIntent | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<ChatStatus>('loading')

  const [overlayUrl, setOverlayUrl] = useState<URL | null>(null)
  const [region, setRegion] = useState<OverlayRegion | null>(null)

  useEffect(() => {
    if (!container) return
    let active = true
    let started: StartedIntent | null = null
    // cozy-interapp has no option for media permissions. Set them before it
    // inserts the iframe, when the browser starts the initial navigation.
    const originalAppendChild = Object.getOwnPropertyDescriptor(
      container,
      'appendChild'
    )
    const appendToContainer = container.appendChild.bind(container)
    let intentFrame: HTMLIFrameElement | null = null
    let serviceOrigin: string | null = null
    const restoreAppendChild = (): void => {
      if (originalAppendChild) {
        Object.defineProperty(container, 'appendChild', originalAppendChild)
      } else {
        Reflect.deleteProperty(container, 'appendChild')
      }
    }
    container.appendChild = <T extends Node>(child: T): T => {
      if (child instanceof HTMLIFrameElement) {
        child.allow = 'clipboard-write; camera; microphone'
        child.name = frameName
        intentFrame = child
        const url = new URL('/intents/overlay.html', child.src)
        serviceOrigin = url.origin
        setOverlayUrl(url)
        restoreAppendChild()
      }
      return appendToContainer(child)
    }
    const onOverlayRegion = (event: MessageEvent): void => {
      if (
        event.source !== intentFrame?.contentWindow ||
        event.origin !== serviceOrigin
      ) {
        return
      }
      const next = parseOverlayRegionMessage(event.data)
      if (next !== null) setRegion(next)
    }
    window.addEventListener('message', onOverlayRegion)
    const fail = (): void => {
      window.clearTimeout(timer)
      if (!active) return
      active = false
      started?.stop()
      setStatus('failed')
    }
    const timer = window.setTimeout(fail, CHAT_READY_TIMEOUT_MS)
    const onResult = (result: unknown): void => {
      if (!active) return
      const minimized = chatDockMinimized(result)
      if (minimized !== undefined) onMinimizedChange(request.email, minimized)
    }
    const onReadyToUse = (): void => {
      window.clearTimeout(timer)
      if (active) setStatus('ready')
    }
    const open = async (): Promise<void> => {
      if (!platformURL || !idToken) {
        fail()
        return
      }
      try {
        const sdk = await ensureSdkSignedIn(platformURL, idToken)
        if (!active) return
        started = makeIntents(sdk)
          .create(CHAT_ACTION, CHAT_TYPE, {
            email: request.email,
            chatDock: true
          })
          .start(container, {
            title,
            className: 'u-flex-auto u-w-100 u-h-100 u-bdw-0',
            onResize: () => undefined,
            onResult,
            onReadyToUse
          })
        runningIntent.current = started
        const result = await started
        window.clearTimeout(timer)
        if (!active) return
        if (result === null) fail()
        else onClose(request.email)
      } catch {
        fail()
      }
    }
    void open()

    return (): void => {
      active = false
      runningIntent.current = null
      window.clearTimeout(timer)
      window.removeEventListener('message', onOverlayRegion)
      restoreAppendChild()
      started?.stop()
      // The replacement starts from the skeleton, without the call overlay
      // of the intent it replaces
      setStatus('loading')
      setOverlayUrl(null)
      setRegion(null)
    }
  }, [
    container,
    frameName,
    idToken,
    onClose,
    onMinimizedChange,
    platformURL,
    request,
    title
  ])

  useEffect(() => {
    if (status === 'ready') {
      runningIntent.current?.sendData({ chatDockMinimized: isMinimized })
    }
  }, [isMinimized, status])

  useEffect(() => {
    if (!isMinimized) {
      panelRef.current?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest'
      })
    }
  }, [isMinimized])

  const clipPath = overlayClipPath(region)
  const overlayHidden = isMinimized || clipPath.startsWith('inset(')

  return (
    <>
      <Paper
        ref={panelRef}
        component="section"
        data-chat-attendee={request.email}
        role="region"
        aria-label={t('tooltip.openChat', { attendee: request.email })}
        elevation={isMinimized ? 0 : 8}
        sx={chatPanelStyle(isMinimized, avatarIndex, status)}
      >
        <ChatPanelPlaceholder
          request={request}
          isMinimized={isMinimized}
          status={status}
          onClose={() => onClose(request.email)}
          onRestore={() => onMinimizedChange(request.email, false)}
        />
        <Box
          ref={setContainer}
          aria-busy={status === 'loading'}
          sx={isMinimized ? { borderRadius: '50%' } : undefined}
          className={
            status === 'ready' ? 'u-flex u-flex-auto u-ov-hidden' : 'u-hide'
          }
        />
      </Paper>
      {overlayUrl && status !== 'failed' && (
        <Portal>
          <Box
            component="iframe"
            name={`${frameName}:overlay`}
            src={overlayUrl.href}
            title={t('chatIntent.callSetup')}
            aria-hidden={overlayHidden || undefined}
            tabIndex={overlayHidden ? -1 : undefined}
            style={{ clipPath: isMinimized ? overlayClipPath(null) : clipPath }}
            sx={theme => ({
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              border: 0,
              background: 'transparent',
              colorScheme: 'normal',
              zIndex: theme.zIndex.modal + 2
            })}
          />
        </Portal>
      )}
    </>
  )
}
