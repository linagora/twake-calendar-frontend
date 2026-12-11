import { createContext, useCallback, useContext, useMemo } from 'react'
import type { MailComposeRequest } from './mailComposeIntent'
import { openMailComposerInNewTab, useMailSpaUrl } from './mailComposerTab'

export interface MailComposer {
  /** An email can be written: in Twake Mail's composer, or in a new tab. */
  canComposeMail: boolean
  /** Opens the new email: in Twake Mail's composer, or in a new tab. */
  composeMail: (request: MailComposeRequest) => void
}

export const MailComposerContext = createContext<MailComposer | null>(null)

/** Outside a MailComposerProvider, the email opens in a new tab. */
export function useMailComposer(): MailComposer {
  const composer = useContext(MailComposerContext)
  const mailSpaUrl = useMailSpaUrl()
  const composeMail = useCallback(
    (request: MailComposeRequest): void => {
      if (mailSpaUrl) openMailComposerInNewTab(mailSpaUrl, request)
    },
    [mailSpaUrl]
  )
  const inNewTab = useMemo<MailComposer>(
    () => ({ canComposeMail: mailSpaUrl !== null, composeMail }),
    [mailSpaUrl, composeMail]
  )
  return composer ?? inNewTab
}
