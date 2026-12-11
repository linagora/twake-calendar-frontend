import {
  buildSharedEventUrl,
  getOrCreateEventAddAttendeeToken,
  parseEventResourcePath
} from '@common/features/Events/eventTokenApi'
import { CalendarEvent } from '@common/types/EventsTypes'
import { writeAsyncTextToClipboard } from '@common/utils/handleCopyLink'
import { useCallback, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'

interface UseEventRegistrationLinkParams {
  event: CalendarEvent | undefined
  canShare: boolean
  publicPageBase: string | undefined
}

interface UseEventRegistrationLinkReturn {
  canCopyRegistrationLink: boolean
  copyingRegistrationLink: boolean
  copyToastOpen: boolean
  setCopyToastOpen: (open: boolean) => void
  copyError: string | null
  setCopyError: (error: string | null) => void
  handleCopyRegistrationLink: (clicked: Element) => void
}

export function useEventRegistrationLink({
  event,
  canShare,
  publicPageBase
}: UseEventRegistrationLinkParams): UseEventRegistrationLinkReturn {
  const { t } = useI18n()
  const [copyingRegistrationLink, setCopyingRegistrationLink] = useState(false)
  const [copyToastOpen, setCopyToastOpen] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const cachedTokenRef = useRef<{ url: string; token: string } | null>(null)

  const canCopyRegistrationLink = Boolean(
    canShare &&
    publicPageBase &&
    event?.organizer &&
    parseEventResourcePath(event.URL)
  )

  const handleCopyRegistrationLink = useCallback(
    (clicked: Element) => {
      if (
        !canCopyRegistrationLink ||
        !event ||
        !publicPageBase ||
        copyingRegistrationLink
      ) {
        return
      }

      const eventUrl = event.URL
      setCopyingRegistrationLink(true)
      setCopyError(null)

      const copyLink = async (): Promise<void> => {
        try {
          await writeAsyncTextToClipboard(clicked, async () => {
            const cached = cachedTokenRef.current
            const token =
              cached && cached.url === eventUrl
                ? cached.token
                : await getOrCreateEventAddAttendeeToken(eventUrl)
            cachedTokenRef.current = { url: eventUrl, token }
            return buildSharedEventUrl(publicPageBase, token).href
          })
          setCopyToastOpen(true)
        } catch (err) {
          console.error('Failed to copy event registration link:', err)
          setCopyError(t('eventPreview.copyLinkFailed'))
        } finally {
          setCopyingRegistrationLink(false)
        }
      }

      void copyLink()
    },
    [canCopyRegistrationLink, copyingRegistrationLink, event, publicPageBase, t]
  )

  return {
    canCopyRegistrationLink,
    copyingRegistrationLink,
    copyToastOpen,
    setCopyToastOpen,
    copyError,
    setCopyError,
    handleCopyRegistrationLink
  }
}
