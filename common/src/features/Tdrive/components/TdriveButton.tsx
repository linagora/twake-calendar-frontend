import React, { useEffect, useMemo } from 'react'
import { SectionPreviewRow } from '@common/components/Event/components/SectionPreviewRow'
import { FieldWithLabel } from '@common/components/Event/components/FieldWithLabel'
import { AttachmentField } from '@common/components/Event/fields/AttachmentField'
import { Box, Button, Snackbar, Alert } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import { useDialogFileDrop } from '@common/components/Dialog/DialogFileDrop'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import type { AttachmentUploadFailure } from '../AttachmentDao'
import { drivePickLimits } from '../helpers/drivePickLimits'
import { useAttachmentUpload } from '../hooks/useAttachmentUpload'
import { useTdrivePicker } from '../hooks/useTdrivePicker'
import { TdriveFile } from '../types'
import { TdrivePickerDialog } from './TdrivePickerDialog'
import { Icon, Drive } from '@linagora/twake-icons'
import { Attachment } from '@common/types/Attachment'

const UPLOAD_FAILURE_MESSAGES: Record<AttachmentUploadFailure, string> = {
  unavailable: 'event.form.attachmentUploadUnavailable',
  rejected: 'event.form.attachmentRejected',
  tooLarge: 'event.form.attachmentTooLarge',
  timeout: 'event.form.attachmentUploadTimeout',
  failed: 'event.form.attachmentUploadError'
}

interface TdriveButtonProps {
  onFilesSelected: (file: TdriveFile[]) => void
  showMore: boolean
  attachments: Attachment[]
  setAttachments: (attachments: Attachment[]) => void
  addAttachments: (added: Attachment[]) => void
  onUploadingChange?: (isUploading: boolean) => void
}

const TdriveIcon: React.FC = () => (
  <Box
    sx={{
      width: '18px',
      height: '18px'
    }}
  >
    <Icon icon={<Drive />} size={18} />
  </Box>
)

const TdriveButtonInShortMode: React.FC<{
  onClick: () => void
}> = ({ onClick }) => {
  const { t } = useI18n()
  return (
    <SectionPreviewRow icon={<TdriveIcon />} onClick={onClick}>
      {t('event.form.addTdriveFile')}
    </SectionPreviewRow>
  )
}

const TdriveButtonInExpandedMode: React.FC<{
  onClick: () => void
}> = ({ onClick }) => {
  const { t } = useI18n()
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      <Button
        startIcon={<TdriveIcon />}
        onClick={onClick}
        size="medium"
        variant="contained"
        color="inherit"
        sx={{ borderRadius: '4px' }}
      >
        {t('event.form.addTdriveFile')}
      </Button>
    </Box>
  )
}

export const TdriveButton: React.FC<TdriveButtonProps> = ({
  onFilesSelected,
  showMore,
  attachments,
  setAttachments,
  addAttachments,
  onUploadingChange
}) => {
  const { t } = useI18n()
  const { isTooSmall: isMobile } = useScreenSizeDetection()
  const limits = useMemo(() => drivePickLimits(attachments), [attachments])
  const {
    isOpen,
    attachContainer,
    openPickerError,
    openPicker,
    closePicker,
    dismissOpenPickerError,
    onReadyToUse
  } = useTdrivePicker({ onFilesSelected, limits })
  const { pendingUploads, uploadFailure, uploadFiles, dismissUploadFailure } =
    useAttachmentUpload({ addAttachments })
  useDialogFileDrop(
    window.ENABLE_ATTACHMENT_UPLOAD ? uploadFiles : undefined,
    t('event.form.dropAttachments')
  )

  // Over once the files are in, or once the field is gone: its uploads are
  // dropped then
  const isUploading = pendingUploads.length > 0
  useEffect(() => {
    if (!isUploading) return
    onUploadingChange?.(true)
    return (): void => onUploadingChange?.(false)
  }, [isUploading, onUploadingChange])

  // A click away from the alert may be the click that reopens the picker:
  // only the timeout and the alert's close button dismiss it.
  const handleErrorClose = (
    _event?: React.SyntheticEvent | Event,
    reason?: string
  ): void => {
    if (reason === 'clickaway') return
    dismissOpenPickerError()
  }

  const handleUploadFailureClose = (
    _event?: React.SyntheticEvent | Event,
    reason?: string
  ): void => {
    if (reason === 'clickaway') return
    dismissUploadFailure()
  }

  const isExpanded = showMore && !isMobile

  return (
    <>
      <FieldWithLabel
        label={showMore ? t('event.form.tdriveFiles') : ''}
        isExpanded={isExpanded}
      >
        {!showMore ? (
          <TdriveButtonInShortMode onClick={() => void openPicker()} />
        ) : (
          <TdriveButtonInExpandedMode onClick={() => void openPicker()} />
        )}
        <Box sx={{ pt: 1 }}>
          <AttachmentField
            attachments={attachments}
            setAttachments={setAttachments}
            pendingUploads={pendingUploads}
          />
        </Box>
      </FieldWithLabel>

      <TdrivePickerDialog
        open={isOpen}
        onClose={closePicker}
        containerRef={attachContainer}
        onReadyToUse={onReadyToUse}
        keepMounted
      />

      <Snackbar
        open={openPickerError !== null}
        autoHideDuration={4000}
        onClose={handleErrorClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert variant="filled" severity="error" onClose={handleErrorClose}>
          {t('event.form.tdrivePickerError')}
        </Alert>
      </Snackbar>

      <Snackbar
        open={uploadFailure !== null}
        autoHideDuration={3000}
        onClose={handleUploadFailureClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          variant="filled"
          severity="error"
          onClose={handleUploadFailureClose}
        >
          {uploadFailure && t(UPLOAD_FAILURE_MESSAGES[uploadFailure])}
        </Alert>
      </Snackbar>
    </>
  )
}
