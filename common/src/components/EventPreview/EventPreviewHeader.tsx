import { Box, IconButton } from '@linagora/twake-mui'
import Tooltip from '@common/components/Tooltip'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import CloseIcon from '@mui/icons-material/Close'
import EditIcon from '@mui/icons-material/Edit'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import LinkIcon from '@mui/icons-material/Link'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { useI18n } from 'twake-i18n'
import { fetchEventIcs } from '@common/features/Events/EventDao'
import { useDebugMode } from '@common/hooks/useDebugMode'
import { CalendarEvent } from '@common/types/EventsTypes'

interface EventPreviewHeaderProps {
  event: CalendarEvent
  eventId: string
  isOrganizer: boolean
  isOwn: boolean
  isNotPrivate: boolean
  canEdit: boolean
  canDelete: boolean
  onClose: () => void
  onEdit: () => void
  onMoreClick: (e: React.MouseEvent<HTMLElement>) => void
  onEditInOrganizerCalendar?: () => void
  editInOrganizerCalendarTooltip?: string
  onDelete: () => void
  onCopyRegistrationLink?: (clicked: Element) => void
  copyingRegistrationLink?: boolean
}

export const EventPreviewHeader: React.FC<EventPreviewHeaderProps> = ({
  event,
  eventId,
  isOwn,
  isNotPrivate,
  canEdit,
  canDelete,
  onClose,
  onEdit,
  onMoreClick,
  onEditInOrganizerCalendar,
  editInOrganizerCalendarTooltip,
  onDelete,
  onCopyRegistrationLink,
  copyingRegistrationLink
}: EventPreviewHeaderProps) => {
  const { t } = useI18n()
  const debugMode = useDebugMode()
  const canSeeMore = isNotPrivate || isOwn

  const handleDownload = async (): Promise<void> => {
    let url: string | null = null
    try {
      const icsContent = await fetchEventIcs(event)
      const blob = new Blob([icsContent], { type: 'text/calendar' })
      url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${eventId}.ics`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (error) {
      console.error('Failed to download ICS file:', error)
    } finally {
      if (url) URL.revokeObjectURL(url)
    }
  }

  return (
    <Box
      className="u-flex u-flex-justify-end u-flex-items-center u-w-100"
      sx={{
        gap: 2
      }}
    >
      {debugMode && (
        <Tooltip title={t('tooltip.download')}>
          <IconButton
            size="small"
            aria-label={t('tooltip.download')}
            onClick={() => {
              void handleDownload()
            }}
          >
            <FileDownloadOutlinedIcon />
          </IconButton>
        </Tooltip>
      )}
      {canEdit && (
        <Tooltip title={t('tooltip.editEvent')}>
          <IconButton
            size="small"
            aria-label={t('tooltip.editEvent')}
            onClick={onEdit}
          >
            <EditIcon />
          </IconButton>
        </Tooltip>
      )}
      {onCopyRegistrationLink && (
        <Tooltip title={t('tooltip.copyRegistrationLink')}>
          <IconButton
            size="small"
            aria-label={t('tooltip.copyRegistrationLink')}
            disabled={copyingRegistrationLink}
            onClick={e => onCopyRegistrationLink(e.currentTarget)}
          >
            <LinkIcon />
          </IconButton>
        </Tooltip>
      )}
      {canDelete && (
        <Tooltip title={t('tooltip.deleteEvent')}>
          <IconButton
            size="small"
            aria-label={t('eventPreview.deleteEvent')}
            onClick={onDelete}
          >
            <DeleteOutlinedIcon />
          </IconButton>
        </Tooltip>
      )}
      {!canEdit && onEditInOrganizerCalendar && (
        <Tooltip title={editInOrganizerCalendarTooltip} placement="top">
          <IconButton size="small" onClick={onEditInOrganizerCalendar}>
            <EditIcon />
          </IconButton>
        </Tooltip>
      )}
      {canSeeMore && (
        <IconButton size="small" onClick={onMoreClick}>
          <MoreVertIcon />
        </IconButton>
      )}
      <IconButton size="small" onClick={onClose}>
        <CloseIcon />
      </IconButton>
    </Box>
  )
}
