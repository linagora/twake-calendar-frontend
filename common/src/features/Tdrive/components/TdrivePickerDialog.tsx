import React, { useState, useCallback, useRef } from 'react'
import { Box, IconButton } from '@linagora/twake-mui'
import { Dialog } from '@common/ds/Dialog/Dialog'
import { Close as CloseIcon } from '@mui/icons-material'
import { useForkRef } from '@mui/material/utils'
import { DrivePickerSkeleton } from '@linagora/twake-app-skeleton/drive'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import { useI18n } from 'twake-i18n'

interface TdrivePickerDialogProps {
  open: boolean
  onClose: () => void
  containerRef: React.Ref<HTMLDivElement | null>
  onReadyToUse: (callback: () => void) => void
  // Keeps the dialog, and the picker loading in it, in the page while closed:
  // hidden, it shows the picker at once when it opens
  keepMounted?: boolean
  // Whether Escape and the backdrop still close the dialog once the intent is
  // ready: a service that owns its cancellation, like MOVE, must not be
  // closed under it while it is busy
  dismissibleWhenReady?: boolean
}

interface PickerContentProps {
  isReady: boolean
  containerRef: React.Ref<HTMLDivElement | null>
}

const PickerContent: React.FC<PickerContentProps> = ({
  isReady,
  containerRef
}) => {
  return (
    <>
      <Box sx={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {!isReady && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1,
              width: '100%'
            }}
          >
            <DrivePickerSkeleton data-testid="drive-picker-skeleton" />
          </Box>
        )}
        <Box
          ref={containerRef}
          sx={{
            position: 'absolute',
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
  dismissibleWhenReady = true,
  keepMounted = false
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()

  const [isReady, setIsReady] = useState(false)
  const pickerRef = useRef<HTMLDivElement | null>(null)
  const containerForkRef = useForkRef(pickerRef, containerRef)

  // A picker loaded while the dialog was hidden did not take the focus
  const focusPicker = useCallback(() => {
    pickerRef.current?.querySelector('iframe')?.focus()
  }, [])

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
      fullScreen={isMobile}
      onTransitionEnter={handleTransitionEnter}
      keepMounted={keepMounted}
      slotProps={{ transition: { onEntered: focusPicker } }}
      sx={{
        '& .MuiDialog-paper': {
          maxWidth: '900px',
          width: '100%',
          height: isMobile ? '100vh' : '80vh',
          maxHeight: isMobile ? undefined : '800px',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }
      }}
    >
      <PickerContent containerRef={containerForkRef} isReady={isReady} />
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
