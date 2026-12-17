import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import { useBeforeUnloadWarning } from '@common/features/Events/hooks/useUnsavedChangesGuard'
import { useCallback, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { MailComposerDialog } from './MailComposerDialog'
import type {
  MailComposeOutcome,
  MailComposeRequest
} from './mailComposeIntent'
import { openMailComposerInNewTab, useMailSpaUrl } from './mailComposerTab'
import { ReplaceMailDialog } from './ReplaceMailDialog'
import { useMailComposeAvailability } from './useMailComposeAvailability'
import { MailComposerContext, type MailComposer } from './useMailComposer'

type ClosedOutcome = Exclude<MailComposeOutcome, 'cancelled'>

// Long enough to read it once the dialog is gone
const OUTCOME_DURATION = 6000

/**
 * Opens a new email in the composer of Twake Mail, a cozy-stack intent
 * (CREATE io.cozy.mails) shown in a dialog, when an installed app serves it;
 * in a new tab (MAIL_SPA_URL) otherwise.
 */
export const MailComposerProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const { t } = useI18n()
  const sdk = useMailComposeAvailability()
  const mailSpaUrl = useMailSpaUrl()
  const [request, setRequest] = useState<MailComposeRequest | null>(null)
  // A new email asked for while another is being written
  const [pending, setPending] = useState<MailComposeRequest | null>(null)
  // Changed to start another composer in place of the one open
  const [composerKey, setComposerKey] = useState(0)
  const [outcome, setOutcome] = useState<ClosedOutcome>('sent')
  const [isOutcomeShown, setOutcomeShown] = useState(false)

  // A reload or a closed tab drops the composer: Calendar cannot tell what
  // is typed in Mail's frame, so the browser asks while one is open
  useBeforeUnloadWarning(sdk !== null && request !== null)

  const composeMail = useCallback(
    (asked: MailComposeRequest): void => {
      if (sdk) {
        // The composer stays open beside the calendar: ask before replacing it
        if (request) setPending(asked)
        else setRequest(asked)
        return
      }
      if (mailSpaUrl) openMailComposerInNewTab(mailSpaUrl, asked)
    },
    [sdk, mailSpaUrl, request]
  )

  const handleReplace = (): void => {
    setRequest(pending)
    setComposerKey(key => key + 1)
    setPending(null)
  }

  const handleClose = useCallback(
    (closed: MailComposeOutcome): void => {
      // The email asked for while this one was being written opens now
      setRequest(pending)
      if (pending) setComposerKey(key => key + 1)
      setPending(null)
      if (closed === 'cancelled') return
      setOutcome(closed)
      setOutcomeShown(true)
    },
    [pending]
  )

  const value = useMemo<MailComposer>(
    () => ({
      canComposeMail: sdk !== null || mailSpaUrl !== null,
      composeMail
    }),
    [sdk, mailSpaUrl, composeMail]
  )

  return (
    <MailComposerContext.Provider value={value}>
      {children}
      {sdk && request && (
        <MailComposerDialog
          key={composerKey}
          sdk={sdk}
          request={request}
          mailSpaUrl={mailSpaUrl}
          onClose={handleClose}
        />
      )}
      <ReplaceMailDialog
        open={pending !== null}
        onCancel={() => setPending(null)}
        onConfirm={handleReplace}
      />
      <SnackbarAlert
        open={isOutcomeShown}
        setOpen={setOutcomeShown}
        autoHideDuration={OUTCOME_DURATION}
        message={
          outcome === 'draft' ? t('mailComposer.draft') : t('mailComposer.sent')
        }
      />
    </MailComposerContext.Provider>
  )
}
