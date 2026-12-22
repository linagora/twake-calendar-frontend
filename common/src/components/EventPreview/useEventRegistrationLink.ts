import {
  buildSharedEventUrl,
  getOrCreateEventAddAttendeeToken,
  parseEventResourcePath
} from '@common/features/Events/eventTokenApi'
import { CalendarEvent } from '@common/types/EventsTypes'
import { writeAsyncTextToClipboard } from '@common/utils/handleCopyLink'
import { useCallback, useMemo, useRef, useState } from 'react'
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

interface RegistrationLinkTarget {
  eventUrl: string
  publicPageBase: string
}

interface CachedToken {
  url: string
  token: string
}

function getRegistrationLinkTarget({
  event,
  canShare,
  publicPageBase
}: UseEventRegistrationLinkParams): RegistrationLinkTarget | null {
  if (!canShare) {
    return null
  }
  if (!publicPageBase) {
    return null
  }
  if (!event?.organizer) {
    return null
  }
  if (!parseEventResourcePath(event.URL)) {
    return null
  }
  return { eventUrl: event.URL, publicPageBase }
}

async function resolveRegistrationLinkUrl(
  target: RegistrationLinkTarget,
  cached: CachedToken | null
): Promise<{ token: string; href: string }> {
  const token =
    cached?.url === target.eventUrl
      ? cached.token
      : await getOrCreateEventAddAttendeeToken(target.eventUrl)
  return {
    token,
    href: buildSharedEventUrl(target.publicPageBase, token).href
  }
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
  const cachedTokenRef = useRef<CachedToken | null>(null)

  const registrationTarget = useMemo(
    () => getRegistrationLinkTarget({ event, canShare, publicPageBase }),
    [event, canShare, publicPageBase]
  )
  const canCopyRegistrationLink = registrationTarget !== null

  const handleCopyRegistrationLink = useCallback(
    (clicked: Element) => {
      if (!registrationTarget || copyingRegistrationLink) {
        return
      }

      setCopyingRegistrationLink(true)
      setCopyError(null)

      const copyLink = async (): Promise<void> => {
        try {
          await writeAsyncTextToClipboard(clicked, async () => {
            const { token, href } = await resolveRegistrationLinkUrl(
              registrationTarget,
              cachedTokenRef.current
            )
            cachedTokenRef.current = { url: registrationTarget.eventUrl, token }
            return href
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
    [copyingRegistrationLink, registrationTarget, t]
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
