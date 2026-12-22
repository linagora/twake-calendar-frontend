import { useMemo } from 'react'
import { MailComposerContext, useMailComposer } from './useMailComposer'
import type { MailComposer } from './useMailComposer'

interface CloseOnComposeMailProps {
  /** Closes what holds the children before the email opens */
  onClose: () => void
  children: React.ReactNode
}

/**
 * The composer opens under the modals of the calendar: an email written from
 * one of its children closes it first, so the composer shows.
 */
export const CloseOnComposeMail: React.FC<CloseOnComposeMailProps> = ({
  onClose,
  children
}) => {
  const { canComposeMail, composeMail } = useMailComposer()
  const value = useMemo<MailComposer>(
    () => ({
      canComposeMail,
      composeMail: (request): void => {
        onClose()
        composeMail(request)
      }
    }),
    [canComposeMail, composeMail, onClose]
  )
  return (
    <MailComposerContext.Provider value={value}>
      {children}
    </MailComposerContext.Provider>
  )
}
