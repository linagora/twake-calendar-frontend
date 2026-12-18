import { Dialog } from '@common/ds/Dialog/Dialog'
import {
  Button,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle
} from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'

interface ReplaceMailDialogProps {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** Asks before a new email closes the one being written. */
export const ReplaceMailDialog: React.FC<ReplaceMailDialogProps> = ({
  open,
  onCancel,
  onConfirm
}) => {
  const { t } = useI18n()
  return (
    <Dialog open={open} onClose={onCancel} maxWidth="sm">
      <DialogTitle>{t('mailComposer.replace.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('mailComposer.replace.body')}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} variant="outlined">
          {t('mailComposer.replace.keep')}
        </Button>
        <Button onClick={onConfirm} variant="contained">
          {t('mailComposer.replace.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
