import React, {
  useCallback,
  useContext,
  useLayoutEffect,
  useState
} from 'react'
import { Box, IconButton } from '@linagora/twake-mui'
import { Dialog } from '@common/ds/Dialog/Dialog'
import { Close as CloseIcon } from '@mui/icons-material'
import { DrivePickerSkeleton } from '@linagora/twake-app-skeleton/drive'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { useI18n } from 'twake-i18n'
import { IntentFrameResizeContext } from '@common/features/intents/IntentFrameResizeContext'

const PICKER_SIZE = { width: 900, height: 800 }

interface TdrivePickerDialogProps {
  open: boolean
  onClose: () => void
  containerRef: React.RefObject<HTMLDivElement | null>
  onReadyToUse: (callback: () => void) => void
  // Whether Escape and the backdrop still close the dialog once the intent is
  // ready: a service that owns its cancellation, like MOVE, must not be
  // closed under it while it is busy
  dismissibleWhenReady?: boolean
}

interface PickerContentProps {
  isReady: boolean
  containerRef: React.RefObject<HTMLDivElement | null>
}

const PickerContent: React.FC<PickerContentProps> = ({
  isReady,
  containerRef
}) => {
  return (
    <>
      <Box className="u-pos-relative u-ov-hidden" sx={{ flex: 1 }}>
        {!isReady && (
          <Box
            className="u-pos-absolute u-flex u-flex-items-center u-flex-justify-center u-w-100"
            sx={{
              inset: 0,
              zIndex: 1
            }}
          >
            <DrivePickerSkeleton data-testid="drive-picker-skeleton" />
          </Box>
        )}
        <Box
          ref={containerRef}
          className="u-pos-absolute"
          sx={{
            inset: 0,
            '& > iframe': {
              width: '100%',
              height: '100%',
              border: 'none',
              background: '#fff'
            }
          }}
        />
      </Box>
    </>
  )
}

export const TdrivePickerDialog: React.FC<TdrivePickerDialogProps> = ({
  open,
  onClose,
  containerRef,
  onReadyToUse,
  dismissibleWhenReady = true
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const resizeIntentFrame = useContext(IntentFrameResizeContext)
  const isFullScreen = isMobile || resizeIntentFrame !== null

  const [isReady, setIsReady] = useState(false)

  useLayoutEffect(() => {
    if (!open || !resizeIntentFrame) return
    resizeIntentFrame(PICKER_SIZE)
    return (): void => resizeIntentFrame(null)
  }, [open, resizeIntentFrame])

  // Reset loader each time the dialog opens
  const handleTransitionEnter = useCallback(() => {
    setIsReady(false)
    onReadyToUse(() => setIsReady(true))
  }, [onReadyToUse])

  return (
    <Dialog
      open={open}
      onClose={isReady && !dismissibleWhenReady ? undefined : onClose}
      fullWidth
      fullScreen={isFullScreen}
      onTransitionEnter={handleTransitionEnter}
      sx={{
        '& .MuiDialog-paper': {
          maxWidth: PICKER_SIZE.width,
          width: '100%',
          height: isFullScreen ? '100vh' : '80vh',
          maxHeight: isFullScreen ? undefined : PICKER_SIZE.height,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }
      }}
    >
      <PickerContent containerRef={containerRef} isReady={isReady} />
      {!isReady && (
        <IconButton
          aria-label={t('actions.close')}
          onClick={onClose}
          sx={{
            position: 'absolute',
            right: 12,
            top: 12,
            zIndex: 1
          }}
        >
          <CloseIcon />
        </IconButton>
      )}
    </Dialog>
  )
}
