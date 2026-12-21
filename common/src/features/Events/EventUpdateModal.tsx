import { useAppSelector } from '@common/app/hooks'
import { ConfirmDiscardChangesDialog } from '@common/components/Dialog/ConfirmDiscardChangesDialog'
import { ResponsiveDialog } from '@common/components/Dialog'
import { Alert, Box, CircularProgress } from '@linagora/twake-mui'
import EventFormFields from '@common/components/Event/EventFormFields'
import { CalendarEvent } from '@common/types/EventsTypes'
import React, { useCallback, useEffect, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { FinderActionsHost } from '@common/components/Event/meetingSlots/FindMeetingSlot'
import { EventActions } from './EventActions'
import { useEventUpdateModal } from './useEventUpdateModal'
import { useEditableInitialValues } from './hooks/useEditableInitialValues'
import { useUnsavedChangesGuard } from './hooks/useUnsavedChangesGuard'
import { isListView } from '@common/components/Calendar/utils/constants'

export interface EventUpdateModalProps {
  eventId: string
  calId: string
  open: boolean
  onClose: (event: unknown, reason: 'backdropClick' | 'escapeKeyDown') => void
  onCloseAll?: () => void
  eventData?: CalendarEvent | null
  typeOfAction?: 'solo' | 'all'
  anchorEl?: HTMLElement | null
  currentView?: string
}

const EventUpdateModalInternal: React.FC<
  EventUpdateModalProps & { event: CalendarEvent }
> = props => {
  const { open, event, typeOfAction, currentView } = props
  const { t } = useI18n()

  const {
    userPersonalCalendars,
    showMore,
    setShowMore,
    formRef,
    effectiveEvent,
    hasOverrides,
    isMasterPending,
    initialValues,
    handleClose: performClose,
    handleSubmit,
    handleExpandToggle,
    handleSave,
    tempContext
  } = useEventUpdateModal(props)

  const editableInitialValues = useEditableInitialValues(initialValues)

  const [isFormDirty, setIsFormDirty] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isFinding, setIsFinding] = useState(false)
  const [actionsHost, setActionsHost] = useState<HTMLElement | null>(null)
  const guard = useUnsavedChangesGuard(open && isFormDirty)
  const handleClose = useCallback(() => {
    guard.requestClose(() => {
      setIsFormDirty(false)
      performClose()
    })
  }, [guard, performClose])

  // The search of a slot goes with the dialog it was opened in
  useEffect(() => {
    if (!open) setIsFinding(false)
  }, [open])

  const actions = (
    <EventActions
      showExpandedBtn={!showMore}
      isEdit
      onClose={handleClose}
      onSave={handleSave}
      isSaveDisabled={isUploading}
      onExpanded={() => setShowMore(s => !s)}
    />
  )
  return (
    <>
      <ResponsiveDialog
        open={open}
        onClose={handleClose}
        title={isFinding ? t('findSlot.title') : t('event.updateEvent')}
        isExpanded={showMore}
        onExpandToggle={handleExpandToggle}
        onBack={isFinding ? (): void => setIsFinding(false) : undefined}
        backLabel={t('findSlot.back')}
        draggable={!showMore}
        anchorEl={props.anchorEl}
        dynamicPositioning={!isListView(currentView) && Boolean(props.anchorEl)}
        actions={
          isFinding ? <FinderActionsHost hostRef={setActionsHost} /> : actions
        }
        expandText={t('tooltip.moreEventOptions')}
      >
        {typeOfAction === 'all' && hasOverrides && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            data-testid="series-overrides-warning"
          >
            {t('event.form.seriesOverridesWarning')}
          </Alert>
        )}
        {isMasterPending ? (
          <Box
            className="u-flex u-flex-justify-center u-pv-2"
            data-testid="series-loading"
          >
            <CircularProgress />
          </Box>
        ) : (
          <EventFormFields
            key={effectiveEvent?.uid || 'no-event'}
            ref={formRef}
            initialValues={editableInitialValues}
            showMore={showMore}
            isOpen={open}
            isSpecific={false}
            typeOfAction={typeOfAction}
            eventId={event.uid}
            event={event}
            userPersonalCalendars={userPersonalCalendars}
            onSubmit={handleSubmit}
            onCancel={handleClose}
            tempStorageKey="update"
            tempStorageContext={tempContext}
            onDirtyChange={setIsFormDirty}
            onUploadingChange={setIsUploading}
            finderOpen={isFinding}
            onFinderOpenChange={setIsFinding}
            finderActionsHost={actionsHost}
            finderEventUid={typeOfAction === 'solo' ? null : event.uid}
          />
        )}
      </ResponsiveDialog>
      <ConfirmDiscardChangesDialog
        open={guard.showConfirm}
        onCancel={guard.cancelClose}
        onConfirm={() => {
          setIsFormDirty(false)
          performClose()
          guard.confirmClose()
        }}
      />
    </>
  )
}

const EventUpdateModal: React.FC<EventUpdateModalProps> = props => {
  const { eventId, calId, eventData } = props
  const cachedEvent = useAppSelector(
    state => state.calendars.list[calId]?.events[eventId]
  )
  const event = eventData || cachedEvent

  if (!event) return null

  return <EventUpdateModalInternal {...props} event={event} />
}

export default EventUpdateModal
