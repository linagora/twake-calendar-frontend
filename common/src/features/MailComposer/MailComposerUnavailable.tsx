import {
  Button,
  DialogActions,
  DialogContent,
  DialogContentText
} from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import type { MailComposeRequest } from './mailComposeIntent'
import { openMailComposerInNewTab } from './mailComposerTab'

interface MailComposerUnavailableProps {
  request: MailComposeRequest
  /** Twake Mail in a new tab, offered when set */
  mailSpaUrl: string | null
  onCancel: () => void
}

/** Twake Mail could not show here: the user closes, or opens a new tab. */
export const MailComposerUnavailable: React.FC<
  MailComposerUnavailableProps
> = ({ request, mailSpaUrl, onCancel }) => {
  const { t } = useI18n()

  const handleOpenInNewTab = (url: string): void => {
    openMailComposerInNewTab(url, request)
    onCancel()
  }

  return (
    <>
      <DialogContent>
        <DialogContentText>{t('mailComposer.unavailable')}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel}>
          {t('actions.close')}
        </Button>
        {mailSpaUrl && (
          <Button
            variant="contained"
            onClick={() => handleOpenInNewTab(mailSpaUrl)}
          >
            {t('mailComposer.openInNewTab')}
          </Button>
        )}
      </DialogActions>
    </>
  )
}
