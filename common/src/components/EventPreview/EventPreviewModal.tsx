import ResponsiveDialog from '@common/components/Dialog/ResponsiveDialog'
import { formatEventChipTitle } from '@common/components/Calendar/utils/calendarUtils'
import { EditModeDialog } from '@common/components/Event/EditModeDialog'
import { CalendarSelectField } from '@common/components/Event/fields/CalendarSelectField'
import { EventPreviewActionMenu } from '@common/components/EventPreview/EventPreviewActionMenu'
import { EventPreviewDetails } from '@common/components/EventPreview/EventPreviewDetails'
import { EventPreviewHeader } from '@common/components/EventPreview/EventPreviewHeader'
import { useEventPreviewState } from '@common/components/EventPreview/useEventPreviewState'
import { CloseOnComposeMail } from '@common/features/MailComposer/CloseOnComposeMail'
import { AttendanceValidation } from '@common/features/Events/AttendanceValidation/AttendanceValidation'
import EventPopover from '@common/features/Events/EventModal'
import EventSettingsUpdateModal from '@common/features/Events/EventSettingsUpdateModal'
import EventUpdateModal from '@common/features/Events/EventUpdateModal'
import { makeDisplayName } from '@common/utils/makeDisplayName'
import { renameDefault } from '@common/utils/renameDefault'
import { DateSelectInfo } from '@fullcalendar/react'
import { useEffect } from 'react'
import { useI18n } from 'twake-i18n'
import { EventPreviewTitleRow } from './EventPreviewTitleRow'
import { getOrganizingTeamName } from './teamOrganizer'
import { isListView } from '../Calendar/utils/constants'
import { useEventRegistrationLink } from './useEventRegistrationLink'
import { SnackbarAlert } from '@common/components/Loading/SnackBarAlert'

type EventPreviewState = ReturnType<typeof useEventPreviewState>
type PreviewEvent = NonNullable<EventPreviewState['event']>
type PreviewCalendar = NonNullable<EventPreviewState['calendar']>
type PreviewUser = NonNullable<EventPreviewState['user']>
type PreviewCloseHandler = (
  event: unknown,
  reason: 'backdropClick' | 'escapeKeyDown'
) => void

function getHasActionsBorderTop(
  user: PreviewUser,
  event: PreviewEvent,
  calendar: PreviewCalendar,
  isOwn: boolean
): boolean {
  const isResourceAdmin = Boolean(
    user.openpaasId &&
    calendar.owner?.administrators?.some(admin => admin.id === user.openpaasId)
  )
  const isAdminOfResource = Boolean(calendar.owner?.resource && isResourceAdmin)
  const isAttendee = Boolean(
    event.attendee?.find(p => p.cal_address === user.email)
  )
  return (isAttendee && isOwn) || isAdminOfResource
}

function getOrganizerCalendarTooltip(
  organizerWritableCalendar: EventPreviewState['organizerWritableCalendar'],
  t: ReturnType<typeof useI18n>['t']
): string | undefined {
  if (!organizerWritableCalendar) return undefined
  return t('eventPreview.editInOrganizerCalendar', {
    // Show the name used by the sidebar rather than the raw '#default' DAV name.
    calendarName: renameDefault(
      organizerWritableCalendar.name,
      makeDisplayName(organizerWritableCalendar) ?? '',
      t
    )
  })
}

function getDuplicateSelectedRange(event: PreviewEvent): DateSelectInfo {
  const end = event.end ?? event.start
  return {
    start: new Date(event.start),
    startStr: event.start,
    end: new Date(end),
    endStr: end,
    allDay: event.allday ?? false
  } as DateSelectInfo
}

interface EventPreviewSecondaryModalsProps {
  eventId: string
  event: PreviewEvent
  userEmail: string | undefined
  state: EventPreviewState
  anchorEl: HTMLElement | null | undefined
  currentView: string | undefined
  onClose: PreviewCloseHandler
  copyToastOpen: boolean
  setCopyToastOpen: (open: boolean) => void
  copyError: string | null
  setCopyError: (error: string | null) => void
  t: ReturnType<typeof useI18n>['t']
}

const EventPreviewSecondaryModals: React.FC<
  EventPreviewSecondaryModalsProps
> = ({
  eventId,
  event,
  userEmail,
  state,
  anchorEl,
  currentView,
  onClose,
  copyToastOpen,
  setCopyToastOpen,
  copyError,
  setCopyError,
  t
}) => {
  const hasMultipleAttendees = (event.attendee?.length ?? 0) > 1
  const closeBackdrop = (): void => onClose({}, 'backdropClick')

  return (
    <>
      {/* Action menu (more vert): "Email attendees" closes the preview */}
      <CloseOnComposeMail onClose={closeBackdrop}>
        <EventPreviewActionMenu
          anchorEl={state.toggleActionMenu}
          isEditable={state.canModify && hasMultipleAttendees}
          event={event}
          userEmail={userEmail}
          onClose={() => state.setToggleActionMenu(null)}
          onDuplicate={state.handleDuplicateClick}
          onEdit={state.handleSettingsEditClick}
        />
      </CloseOnComposeMail>

      {/* Recurring edit/delete mode picker */}
      <EditModeDialog
        type={state.openEditModePopup}
        setOpen={state.setOpenEditModePopup}
        eventAction={(type: 'solo' | 'all' | undefined) => {
          state.setTypeOfAction(type)
          state.afterChoiceFunc?.(type)
        }}
      />

      {/* personal settings modal */}
      <EventSettingsUpdateModal
        open={state.openSettingsUpdateModal}
        onClose={() => {
          state.setOpenSettingsUpdateModal(false)
          state.setHidePreview(false)
        }}
        onCloseAll={() => {
          state.setOpenSettingsUpdateModal(false)
          closeBackdrop()
        }}
        eventId={eventId}
        calId={state.updateModalCalId}
        typeOfAction={state.resolvedTypeOfAction}
        anchorEl={anchorEl}
      />

      {/* Edit modal */}
      <EventUpdateModal
        open={state.openUpdateModal}
        onClose={() => {
          state.setOpenUpdateModal(false)
          state.setHidePreview(false)
        }}
        onCloseAll={() => {
          state.setOpenUpdateModal(false)
          closeBackdrop()
        }}
        eventId={eventId}
        calId={state.updateModalCalId}
        typeOfAction={state.resolvedTypeOfAction}
        anchorEl={anchorEl}
        currentView={currentView}
      />

      {/* Duplicate modal */}
      <EventPopover
        open={state.openDuplicateModal}
        selectedRange={getDuplicateSelectedRange(event)}
        setSelectedRange={() => {}}
        calendarRef={{ current: null }}
        onClose={() => {
          state.setOpenDuplicateModal(false)
          closeBackdrop()
        }}
        event={event}
        anchorEl={anchorEl}
        currentView={currentView}
      />

      <SnackbarAlert
        open={copyToastOpen}
        setOpen={setCopyToastOpen}
        message={t('common.link_copied')}
      />
      <SnackbarAlert
        open={Boolean(copyError)}
        setOpen={isOpen => {
          if (!isOpen) setCopyError(null)
        }}
        message={copyError ?? ''}
        severity="error"
      />
    </>
  )
}

const EventPreviewModal: React.FC<{
  eventId: string
  calId: string
  tempEvent?: boolean
  open: boolean
  onClose: PreviewCloseHandler
  anchorEl?: HTMLElement | null
  currentView?: string
}> = ({ eventId, calId, tempEvent, open, onClose, anchorEl, currentView }) => {
  const { t } = useI18n()
  const state = useEventPreviewState(eventId, calId, tempEvent, open, onClose)
  const { event, calendar, user } = state

  const canShareEventLink = Boolean(
    !tempEvent && state.canEdit && !calendar?.owner?.resource
  )
  const registrationLink = useEventRegistrationLink({
    event,
    canShare: canShareEventLink,
    publicPageBase: window.PUBLIC_PAGE_BASE
  })

  useEffect(
    () => {
      if (open && (!event || !calendar)) {
        onClose({}, 'backdropClick')
      }
    }, // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, event, calendar]
  )

  if (!user || !event || !calendar) return null

  const closeBackdrop = (): void => onClose({}, 'backdropClick')
  const hasActionsBorderTop = getHasActionsBorderTop(
    user,
    event,
    calendar,
    state.isOwn
  )
  const editInOrganizerCalendarTooltip = getOrganizerCalendarTooltip(
    state.organizerWritableCalendar,
    t
  )
  const organizingTeamName = getOrganizingTeamName(calendar, event.organizer)

  const header = (
    <EventPreviewHeader
      event={event}
      eventId={eventId}
      isOrganizer={state.isOrganizer}
      isOwn={state.isOwn}
      isNotPrivate={state.isNotPrivate}
      canEdit={state.canEdit}
      canDelete={state.canModify}
      onDelete={state.handleDeleteClick}
      onClose={closeBackdrop}
      onEdit={state.handleEditClick}
      onMoreClick={e => state.setToggleActionMenu(e.currentTarget)}
      onEditInOrganizerCalendar={
        state.organizerWritableCalendar
          ? state.handleEditInOrganizerCalendar
          : undefined
      }
      editInOrganizerCalendarTooltip={editInOrganizerCalendarTooltip}
      onCopyRegistrationLink={
        registrationLink.canCopyRegistrationLink
          ? registrationLink.handleCopyRegistrationLink
          : undefined
      }
      copyingRegistrationLink={registrationLink.copyingRegistrationLink}
    />
  )

  const actions = state.contextualizedEvent && (
    <AttendanceValidation
      contextualizedEvent={state.contextualizedEvent}
      user={state.attendanceUser}
      setAfterChoiceFunc={state.setAfterChoiceFunc}
      setOpenEditModePopup={state.setOpenEditModePopup}
    />
  )

  return (
    <>
      {/* The email action of an attendee card closes the preview */}
      <CloseOnComposeMail onClose={closeBackdrop}>
        <ResponsiveDialog
          open={open && !state.hidePreview}
          onClose={closeBackdrop}
          showHeaderActions={false}
          draggable
          dynamicPositioning={!isListView(currentView) && Boolean(anchorEl)}
          anchorEl={anchorEl}
          actionsBorderTop={hasActionsBorderTop}
          actionsJustifyContent="center"
          style={{ overflow: 'auto' }}
          contentSx={{
            overflowX: 'hidden',
            overflowY: 'auto',
            pb: '20px',
            '.MuiDialogTitle-root + &': { pt: '30px' }
          }}
          titleSx={{ backgroundColor: 'background.contrast', py: 1.25, pr: 2 }}
          title=""
          ariaLabel={formatEventChipTitle(event, t)}
          headerRightAction={header}
          actions={actions}
        >
          {/* Title & date row */}
          <EventPreviewTitleRow
            event={event}
            isOwn={state.isOwn}
            timezone={state.timezone}
            t={t}
          />

          {/* Event details (attendees, location, description, etc.) */}
          <EventPreviewDetails
            event={event}
            isOwn={state.isOwn}
            isOrganizer={state.isOrganizer}
            isNotPrivate={state.isNotPrivate}
            isResourceEventPreview={calendar.owner?.resource}
            isTeamCalendar={Boolean(organizingTeamName)}
            teamName={organizingTeamName}
            calendarName={calendar.name}
            ownerEmail={calendar.owner.emails?.[0]}
          />

          {/* Calendar label */}
          <CalendarSelectField
            calendarid={state.calendarid}
            setCalendarid={state.handleCalendarMove}
            userPersonalCalendars={
              state.canMove ? state.userPersonalCalendars : [calendar]
            }
            showMore={false}
            disabled={!state.canMove}
          />
        </ResponsiveDialog>
      </CloseOnComposeMail>

      <EventPreviewSecondaryModals
        eventId={eventId}
        event={event}
        userEmail={user.email}
        state={state}
        anchorEl={anchorEl}
        currentView={currentView}
        onClose={onClose}
        copyToastOpen={registrationLink.copyToastOpen}
        setCopyToastOpen={registrationLink.setCopyToastOpen}
        copyError={registrationLink.copyError}
        setCopyError={registrationLink.setCopyError}
        t={t}
      />
    </>
  )
}

export default EventPreviewModal
