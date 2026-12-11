import type { Sdk } from '@linagora/twake-sdk'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import {
  computeMailComposeOutcome,
  MAIL_COMPOSE_READY_TIMEOUT_MS,
  startMailCompose,
  type MailComposeOutcome,
  type MailComposeRequest
} from './mailComposeIntent'

/**
 * loading: Twake Mail loads in the container, hidden; ready: its composer
 * shows; failed: it did not show within the timeout, or the intent failed
 */
export type ComposerStatus = 'loading' | 'ready' | 'failed'

interface UseMailComposeIntentOptions {
  sdk: Sdk
  /** Null until the dialog has mounted it */
  container: HTMLElement | null
  request: MailComposeRequest
  onClose: (outcome: MailComposeOutcome) => void
}

/**
 * Shows the composer of Twake Mail in `container` while it is mounted, and
 * tells how it closed: sent, kept as a draft, or left.
 */
export function useMailComposeIntent({
  sdk,
  container,
  request,
  onClose
}: UseMailComposeIntentOptions): ComposerStatus {
  const { t } = useI18n()
  const [status, setStatus] = useState<ComposerStatus>('loading')
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!container) return
    let isActive = true
    const started = startMailCompose(sdk, container, {
      request,
      frameTitle: t('mailComposer.frameTitle'),
      events: {
        onReadyToUse: () => {
          clearTimeout(timer)
          if (isActive) setStatus('ready')
        },
        // Twake Mail draws its own close button, which saves the draft
        onHideCross: () => undefined,
        onShowCross: () => undefined
      }
    })
    const fail = (): void => {
      clearTimeout(timer)
      if (!isActive) return
      isActive = false
      started.stop()
      setStatus('failed')
    }
    const timer = setTimeout(fail, MAIL_COMPOSE_READY_TIMEOUT_MS)
    const wait = async (): Promise<void> => {
      try {
        const result = await started
        clearTimeout(timer)
        if (isActive) onCloseRef.current(computeMailComposeOutcome(result))
      } catch (error) {
        console.error('The composer of Twake Mail failed:', error)
        fail()
      }
    }
    void wait()
    return (): void => {
      isActive = false
      clearTimeout(timer)
      started.stop()
    }
    // The title of the frame is read once, when it is made
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, sdk, request])

  return status
}
