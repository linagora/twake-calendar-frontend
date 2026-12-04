import {
  fetchCalendarExport,
  fetchSecretLink
} from '@common/features/Calendars/CalendarDAO'
import { Calendar } from '@common/types/CalendarTypes'
import { handleCopyLink } from '@common/utils/handleCopyLink'
import {
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  TextField,
  Typography
} from '@linagora/twake-mui'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import { useEffect, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { ErrorSnackbar } from '@common/components/Error/ErrorSnackbar'
import { FieldWithLabel } from '@common/components/Event/components/FieldWithLabel'
import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'
import Tooltip from '@common/components/Tooltip'
import { CalendarAccessRights, UserWithAccess } from './CalendarAccessRights'
import { ResetSecretUrlDialog } from './ResetSecretUrlDialog'

interface AccessTabProps {
  calendar: Calendar
  usersWithAccess: UserWithAccess[]
  onUsersWithAccessChange: (users: UserWithAccess[]) => void
  onInvitesLoaded: (users: UserWithAccess[]) => void
}

export function AccessTab({
  calendar,
  usersWithAccess,
  onUsersWithAccessChange,
  onInvitesLoaded
}: AccessTabProps) {
  const { t } = useI18n()

  const calDAVLink = `${window.DAV_BASE_URL}${calendar.link.replace('.json', '')}`

  const isResource = useMemo(
    () => calendar?.owner?.resource,
    [calendar?.owner?.resource]
  )

  const [secretLink, setSecretLink] = useState('')
  const [open, setOpen] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [resetDoneOpen, setResetDoneOpen] = useState(false)

  const [exportLoading, setExportLoading] = useState(false)
  const [exportError, setExportError] = useState('')

  useEffect(() => {
    async function fetchSecret() {
      try {
        const existing = await fetchSecretLink(
          calendar.link.replace('.json', ''),
          false
        )
        setSecretLink(existing.secretLink)
      } catch (e) {
        console.error(e)
        setExportError((e as Error).message)
      }
    }
    fetchSecret()
  }, [calendar.link])

  const handleResetSecretLink = async () => {
    setResetConfirmOpen(false)
    try {
      const newSecret = await fetchSecretLink(
        calendar.link.replace('.json', ''),
        true
      )
      setSecretLink(newSecret.secretLink)
      setResetDoneOpen(true)
    } catch (e) {
      console.error(e)
      setExportError((e as Error).message)
    }
  }

  const handleExport = async () => {
    try {
      setExportLoading(true)
      const exportedData = await fetchCalendarExport(
        calendar.link.replace('.json', '')
      )
      const blob = new Blob([exportedData], { type: 'text/calendar' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${calendar.id.split('/')[1]}.ics`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (e) {
      setExportError((e as Error).message)
    } finally {
      setExportLoading(false)
    }
  }

  return (
    <>
      <CalendarAccessRights
        calendar={calendar}
        value={usersWithAccess}
        onChange={onUsersWithAccessChange}
        onInvitesLoaded={onInvitesLoaded}
      />
      <Typography
        variant="body2"
        className="u-mt-half"
        sx={{ color: 'text.secondary', lineHeight: 1.5 }}
      >
        {t('calendarPopover.access.privateEventsNotice')}
      </Typography>

      {!!window.DAV_BASE_URL && !isResource && (
        <FieldWithLabel label={t('calendar.caldav_access')} isExpanded={false}>
          <Box className="u-mt-1">
            <TextField
              disabled
              fullWidth
              label=""
              value={calDAVLink}
              size="small"
              slotProps={{
                input: {
                  'aria-label': t('calendar.caldav_access'),
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title={t('calendar.copyCaldavAccess')}>
                        <IconButton
                          onClick={event =>
                            handleCopyLink(
                              new URL(calDAVLink, window.location.origin),
                              setOpen,
                              event.currentTarget
                            )
                          }
                          edge="end"
                          aria-label={t('calendar.copyCaldavAccess')}
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  )
                }
              }}
            />
          </Box>
        </FieldWithLabel>
      )}

      <FieldWithLabel label={t('calendar.secretUrl')} isExpanded={false}>
        <Box className="u-mt-1-half u-flex u-flex-items-center" sx={{ gap: 1 }}>
          <TextField
            disabled
            fullWidth
            label=""
            value={secretLink}
            size="small"
            slotProps={{
              input: {
                'aria-label': t('calendar.secretUrl'),
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title={t('calendar.copySecretUrl')}>
                      <IconButton
                        onClick={event =>
                          handleCopyLink(
                            new URL(secretLink, window.location.origin),
                            setOpen,
                            event.currentTarget
                          )
                        }
                        edge="end"
                        aria-label={t('calendar.copySecretUrl')}
                      >
                        <ContentCopyIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                )
              }
            }}
          />
          <Button
            variant="contained"
            color="inherit"
            onClick={() => setResetConfirmOpen(true)}
            sx={{ borderRadius: '4px' }}
          >
            {t('actions.reset')}
          </Button>
        </Box>
        <Typography
          variant="body2"
          className="u-mt-half"
          sx={{ color: 'text.secondary', lineHeight: 1.5 }}
        >
          {t('calendar.secretUrlDesc')}
        </Typography>
      </FieldWithLabel>

      <FieldWithLabel label={t('calendar.exportCalendar')} isExpanded={false}>
        <Typography
          variant="body2"
          className="u-mv-half"
          sx={{ color: 'text.secondary', lineHeight: 1.5 }}
        >
          {t('calendar.exportDesc')}
        </Typography>
        <Button
          variant="contained"
          color="inherit"
          onClick={handleExport}
          startIcon={!exportLoading && <FileDownloadOutlinedIcon />}
          disabled={exportLoading}
          sx={{ borderRadius: '4px' }}
        >
          {exportLoading ? (
            <Box className="u-flex u-flex-items-center" sx={{ gap: 1 }}>
              <CircularProgress size={18} />
              {t('actions.exporting')}
            </Box>
          ) : (
            t('actions.export')
          )}
        </Button>
      </FieldWithLabel>

      <SnackbarAlert
        setOpen={setOpen}
        open={open}
        message={t('common.link_copied')}
      />
      <SnackbarAlert
        setOpen={setResetDoneOpen}
        open={resetDoneOpen}
        message={t('calendar.resetSecretUrl.done')}
        autoHideDuration={4000}
      />
      <ResetSecretUrlDialog
        open={resetConfirmOpen}
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => void handleResetSecretLink()}
      />
      <ErrorSnackbar error={exportError} type="calendar" />
    </>
  )
}
