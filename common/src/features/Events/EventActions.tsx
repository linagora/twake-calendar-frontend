import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { Box, Button } from '@linagora/twake-mui'
import AddIcon from '@mui/icons-material/Add'
import { useI18n } from 'twake-i18n'

interface EventActionsProps {
  showExpandedBtn: boolean
  isEdit?: boolean
  onExpanded: () => void
  onClose: () => void
  onSave: () => Promise<void>
  /** Save is disabled : save is in flight or attachments are uploading */
  isSaveDisabled?: boolean
}

export const EventActions: React.FC<EventActionsProps> = ({
  showExpandedBtn,
  isEdit,
  onExpanded,
  onClose,
  onSave,
  isSaveDisabled = false
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()

  return (
    <Box
      className="u-flex u-flex-justify-between u-w-100"
      sx={{
        px: isMobile ? 0 : 2
      }}
    >
      {showExpandedBtn && (
        <Button
          size="medium"
          variant="text"
          startIcon={<AddIcon />}
          onClick={onExpanded}
        >
          {t('common.moreOptions')}
        </Button>
      )}
      <Box
        className="u-flex"
        sx={{ gap: 1, ml: !showExpandedBtn ? 'auto' : 0 }}
      >
        {(!showExpandedBtn || isEdit) && (
          <Button
            size="medium"
            variant="outlined"
            color="secondary"
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
        )}
        <Button
          size="medium"
          variant="contained"
          disabled={isSaveDisabled}
          onClick={() => void onSave()}
        >
          {t('actions.save')}
        </Button>
      </Box>
    </Box>
  )
}
