import { ChatDockInset } from '@common/features/ChatIntent/ChatIntentProvider'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { visuallyHidden } from '@common/utils/visuallyHidden'
import { MailComposerSkeleton } from '@linagora/twake-app-skeleton/mail'
import type { Sdk } from '@linagora/twake-sdk'
import {
  Box,
  DialogDragHandle,
  DialogTitle,
  DockedDialog,
  Typography
} from '@linagora/twake-mui'
import { useContext, useId, useState } from 'react'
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

/**
 * loading: the frame lies under the skeleton at the size of the dialog: Mail
 * lays itself out for the width of its frame when it starts, and hidden with
 * display none it would draw its phone layout, without its header
 */
const frameClassNames: Record<ComposerStatus, string> = {
  loading: 'u-pos-absolute u-top-0 u-left-0 u-w-100 u-h-100',
  ready: 'u-flex-auto',
  failed: 'u-hide'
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
  const titleId = useId()
  const isLoading = status === 'loading'
  const isFailed = status === 'failed'
  const isFullScreen = isMobile && !isFailed
  // Beside the open chats, at their left
  const chatDockInset = useContext(ChatDockInset)

  const handleCancel = (): void => onClose('cancelled')

  // Beside the calendar, which stays usable: only its own close buttons close
  // it, Mail's saving the draft
  return (
    <DockedDialog
      open
      draggable
      aria-labelledby={titleId}
      size={isFailed ? 'medium' : 'large'}
      fullScreen={isFullScreen}
      sx={
        chatDockInset > 0 && !isFullScreen
          ? { marginRight: `${chatDockInset}px` }
          : undefined
      }
      // On desktop the composer is wider (800px) than tall (32rem)
      className={isFailed || isMobile ? undefined : 'u-h-6'}
    >
      <DialogTitle id={titleId} sx={isFailed ? undefined : visuallyHidden}>
        {t('mailComposer.title')}
      </DialogTitle>
      <Box
        ref={setContainer}
        data-testid="mail-composer-frame"
        aria-busy={isLoading}
        // Out of reach of the keyboard under the skeleton
        inert={isLoading}
        className={`u-flex u-ov-hidden ${frameClassNames[status]}`}
      />
      {isLoading && (
        <Box className="u-pos-relative u-flex-auto u-ov-hidden">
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
      {isFailed && (
        <MailComposerUnavailable
          request={request}
          mailSpaUrl={mailSpaUrl}
          onCancel={handleCancel}
        />
      )}
      {/* The page gets no pointer events from the frame: an invisible handle
          over the title of Mail's header moves the dialog, leaving Mail's
          close button (the last 48px) free */}
      {!isMobile && !isFailed && (
        <DialogDragHandle
          data-testid="mail-composer-drag-handle"
          className="u-pos-absolute u-top-0 u-left-0 u-right-xxl u-pt-3"
        />
      )}
    </DockedDialog>
  )
}
