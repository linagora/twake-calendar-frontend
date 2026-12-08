import {
  Box,
  Button,
  Fade,
  Paper,
  Stack,
  Typography
} from '@linagora/twake-mui'
import { useEffect, useState } from 'react'
import { useAppSelector } from '@common/app/hooks'
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined'
import ReplayIcon from '@mui/icons-material/Replay'
import { translateErrorMessage } from '@common/utils/translateErrorMessage'
import { useI18n } from 'twake-i18n'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'

interface ErrorProps {
  isCrashFallback?: boolean
  errorBoundaryMessage?: Error
}

export const Error: React.FC<ErrorProps> = ({
  isCrashFallback,
  errorBoundaryMessage
}) => {
  const { t } = useI18n()
  useDocumentTitle(t('error.title'))
  const userError = useAppSelector(state => state.user.error)
  const calendarError = useAppSelector(state => state.calendars.error)
  const [initialError] = useState(userError || calendarError)

  useEffect(() => {
    if (!initialError && !isCrashFallback) {
      window.location.replace('/')
    }
  }, [initialError, isCrashFallback])

  // closing the snackbar clears the store error: keep showing the one that led here
  const storeError = userError || calendarError || initialError
  const errorMessage = storeError
    ? translateErrorMessage(storeError, t)
    : isCrashFallback
      ? errorBoundaryMessage?.message
      : t('error.unknown')

  return (
    <Fade in timeout={500}>
      <Box
        className="u-flex u-flex-items-center u-flex-justify-center u-p-1-half"
        sx={{
          minHeight: 'calc(100vh - var(--twake-bar-height, 0px))',
          bgcolor: 'background.default'
        }}
      >
        <Paper
          elevation={3}
          sx={{
            borderRadius: 4,
            p: 6,
            textAlign: 'center',
            maxWidth: 420,
            width: '100%'
          }}
        >
          <Stack spacing={2} sx={{ alignItems: 'center' }}>
            <Box
              className="u-flex u-flex-items-center u-flex-justify-center"
              sx={{
                color: 'error.main',
                borderRadius: '50%',
                width: 72,
                height: 72
              }}
            >
              <ErrorOutlinedIcon sx={{ fontSize: 40 }} />
            </Box>

            <Typography variant="h5" component="h1">
              {t('error.title')}
            </Typography>

            <Typography
              variant="body1"
              className="u-w-100"
              sx={{
                color: 'text.secondary',
                mb: 2,
                wordBreak: 'break-all'
              }}
            >
              {errorMessage}
            </Typography>

            <Button
              variant="contained"
              color="error"
              startIcon={<ReplayIcon />}
              onClick={() => (window.location.href = '/')}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: 2,
                px: 3,
                py: 1,
                boxShadow: 'none'
              }}
            >
              {t('error.retry')}
            </Button>
          </Stack>
        </Paper>
      </Box>
    </Fade>
  )
}
