import { Dialog, type DialogProps } from '@common/ds/Dialog/Dialog'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { visuallyHidden } from '@common/utils/visuallyHidden'
import { MailComposerSkeleton } from '@linagora/twake-app-skeleton/mail'
import type { Sdk } from '@linagora/twake-sdk'
import { Box, DialogTitle, Typography } from '@linagora/twake-mui'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import type {
  MailComposeOutcome,
  MailComposeRequest
} from './mailComposeIntent'
import { MailComposerUnavailable } from './MailComposerUnavailable'
import {
  useMailComposeIntent,
  type ComposerStatus
} from './useMailComposeIntent'

interface MailComposerDialogProps {
  sdk: Sdk
  request: MailComposeRequest
  /** Twake Mail in a new tab, offered when it cannot show here */
  mailSpaUrl: string | null
  onClose: (outcome: MailComposeOutcome) => void
}

type DialogLayout = Pick<DialogProps, 'maxWidth' | 'fullScreen'> & {
  paperClassName: string
}

// Bottom right, out of the way of the calendar
const bottomRight = { justifyContent: 'flex-end', alignItems: 'flex-end' }

/**
 * On desktop the composer is wider (900px) than tall (32rem), the height
 * capped to the window by MUI, at the bottom right; on a phone it fills the
 * screen. The message that it failed takes a small dialog.
 */
function computeDialogLayout(
  status: ComposerStatus,
  isMobile: boolean
): DialogLayout {
  if (status === 'failed') {
    return { maxWidth: 'sm', fullScreen: false, paperClassName: '' }
  }
  if (isMobile) return { maxWidth: 'md', fullScreen: true, paperClassName: '' }
  return { maxWidth: 'md', fullScreen: false, paperClassName: 'u-h-6' }
}

export const MailComposerDialog: React.FC<MailComposerDialogProps> = ({
  sdk,
  request,
  mailSpaUrl,
  onClose
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  // The dialog mounts its content after its first render: wait for the node
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const status = useMailComposeIntent({ sdk, container, request, onClose })
  const { paperClassName, ...layout } = computeDialogLayout(status, isMobile)
  const isLoading = status === 'loading'

  const handleCancel = (): void => onClose('cancelled')

  return (
    <Dialog
      open
      onClose={handleCancel}
      fullWidth
      {...layout}
      slotProps={{
        paper: { className: paperClassName },
        container: { sx: isMobile ? undefined : bottomRight }
      }}
    >
      <DialogTitle sx={status === 'failed' ? undefined : visuallyHidden}>
        {t('mailComposer.title')}
      </DialogTitle>
      {isLoading && (
        <Box className="u-flex-auto u-ov-hidden">
          {/* The skeleton is hidden from assistive technologies: say it here */}
          <Typography role="status" sx={visuallyHidden}>
            {t('mailComposer.loading')}
          </Typography>
          <MailComposerSkeleton
            data-testid="mail-composer-skeleton"
            to={request.to}
            subject={request.subject}
            isMobile={isMobile}
            // Closes as the close button of Mail, before Mail is there
            onClose={handleCancel}
            labels={{
              title: t('mailComposer.newMessage'),
              subject: t('mailComposer.subject'),
              send: t('mailComposer.send'),
              loading: t('mailComposer.loading'),
              close: t('actions.close')
            }}
          />
        </Box>
      )}
      {status === 'failed' && (
        <MailComposerUnavailable
          request={request}
          mailSpaUrl={mailSpaUrl}
          onCancel={handleCancel}
        />
      )}
      <Box
        ref={setContainer}
        data-testid="mail-composer-frame"
        aria-busy={isLoading}
        // `hidden` loses to the display of u-flex: u-hide wins
        className={`u-flex u-flex-auto u-ov-hidden${status === 'ready' ? '' : ' u-hide'}`}
      />
    </Dialog>
  )
}
