import { Box, Button, IconButton, Link, useTheme } from '@linagora/twake-mui'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import { ContentCopy as CopyIcon } from '@mui/icons-material'
import Tooltip from '@common/components/Tooltip'
import { handleCopyLink } from '@common/utils/handleCopyLink'
import { openMeetingInTwakeSpace } from '@common/features/Embed/twakeSpace'
import { useAppSelector } from '@common/app/hooks'
import { selectMeetUrl } from '@common/app/selectors/selectMeetUrl'

const sanitizeMeetingLink = (raw: string | null): string | null => {
  if (!raw) return null
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null
  } catch {
    return null
  }
}

export const VideoLink: React.FC<{
  meetingLink: string | null
  icon?: React.ReactNode
  label?: string
}> = ({ meetingLink, icon, label }) => {
  const { t } = useI18n()
  const theme = useTheme()
  const meetUrl = useAppSelector(selectMeetUrl)

  const [openToast, setOpenToast] = useState(false)

  const safeMeetingLink = sanitizeMeetingLink(meetingLink)

  if (!safeMeetingLink) {
    return null
  }

  return (
    <>
      <Box className="u-flex u-flex-items-center" sx={{ gap: 1 }}>
        <Link
          href={safeMeetingLink}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ textDecoration: 'none' }}
          onClick={event => {
            if (openMeetingInTwakeSpace(safeMeetingLink, meetUrl))
              event.preventDefault()
          }}
        >
          <Button
            startIcon={icon}
            variant="contained"
            size="medium"
            sx={{ borderRadius: '4px' }}
          >
            {label || t('eventPreview.joinVideo')}
          </Button>
        </Link>
        <Tooltip title={t('event.form.copyMeetingLink')}>
          <IconButton
            onClick={event =>
              handleCopyLink(
                new URL(safeMeetingLink),
                setOpenToast,
                event.currentTarget
              )
            }
            size="small"
            sx={{ color: theme.vars.palette.text.primary }}
            aria-label={t('event.form.copyMeetingLink')}
          >
            <CopyIcon />
          </IconButton>
        </Tooltip>
      </Box>

      <SnackbarAlert
        setOpen={setOpenToast}
        open={openToast}
        message={t('event.form.meetCopied')}
      />
    </>
  )
}
