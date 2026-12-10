import { ActionsMenu, ActionsMenuItem, ListItemText } from '@linagora/twake-mui'
import { useMemo } from 'react'
import { useI18n } from 'twake-i18n'
import { CalendarEvent } from '@common/types/EventsTypes'
import { useMailComposer } from '@common/features/MailComposer/useMailComposer'
import { computeEventRecipients } from '@common/features/MailComposer/eventRecipients'

interface EventPreviewActionMenuProps {
  anchorEl: HTMLElement | null
  isEditable: boolean
  event: CalendarEvent
  userEmail: string
  onClose: () => void
  onDuplicate: () => void
  onEdit: () => void
}

export const EventPreviewActionMenu: React.FC<EventPreviewActionMenuProps> = ({
  anchorEl,
  isEditable,
  event,
  userEmail,
  onClose,
  onDuplicate,
  onEdit
}) => {
  const { t } = useI18n()
  // ActionsMenu anchors on its ref, not on an anchorEl prop
  const anchorRef = useMemo(() => ({ current: anchorEl }), [anchorEl])
  const { canComposeMail, composeMail } = useMailComposer()
  // Reply all: every participant, the event title as subject
  const recipients = computeEventRecipients(event, userEmail)

  return (
    <ActionsMenu
      ref={anchorRef}
      open={Boolean(anchorEl)}
      onClose={onClose}
      aria-label={
        event.title
          ? t('common.optionsFor', { name: event.title })
          : t('common.moreOptions')
      }
    >
      {isEditable && (
        <ActionsMenuItem
          onClick={() => {
            onClose()
            onEdit()
          }}
        >
          <ListItemText primary={t('eventPreview.editEventSpecificSettings')} />
        </ActionsMenuItem>
      )}
      {canComposeMail && recipients.length > 0 && (
        <ActionsMenuItem
          onClick={() => {
            onClose()
            composeMail({ to: recipients, subject: event.title ?? '' })
          }}
        >
          <ListItemText primary={t('eventPreview.emailAttendees')} />
        </ActionsMenuItem>
      )}
      <ActionsMenuItem
        onClick={() => {
          onClose()
          onDuplicate()
        }}
      >
        <ListItemText primary={t('eventDuplication.duplicateEvent')} />
      </ActionsMenuItem>
    </ActionsMenu>
  )
}
