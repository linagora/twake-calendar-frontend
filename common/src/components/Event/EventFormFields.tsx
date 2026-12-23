import { useAppSelector } from '@common/app/hooks'
import AttendeeSelector from '@common/components/Attendees/AttendeeSearch'
import { useEventOrganizer } from '@common/features/Events/useEventOrganizer'
import {
  ResponsiveInputSizeContext,
  useResponsiveInputSize
} from '@common/hooks/useResponsiveInputSize'
import { useScreenSizeDetection } from '@common/useScreenSizeDetection'
import {
  EventFormContext,
  saveEventFormDataToTemp
} from '@common/utils/eventFormTempStorage'
import {
  browserDefaultTimeZone,
  getTimezoneOffset,
  resolveTimezone
} from '@common/utils/timezone'
import { TIMEZONES } from '@common/utils/timezone-data'
import { Stack, TextField, useMediaQuery } from '@linagora/twake-mui'
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from 'react'
import { useI18n } from 'twake-i18n'
import { AddDescButton } from './AddDescButton'
import { EventFormFieldsExpanded } from './components/EventFormFieldsExpanded'
import { FieldWithLabel } from './components/FieldWithLabel'
import {
  EventFormFieldsProps,
  EventFormHandle,
  EventFormValues
} from './EventFormFields.types'
import { CalendarSelectField } from './fields/CalendarSelectField'
import { EventDateTimeField } from './fields/EventDateTimeField'
import LocationField from './fields/LocationField'
import { TitleField } from './fields/TitleField'
import { VideoConferenceField } from './fields/VideoConferenceField'
import {
  isValidRepetition,
  validateEventFormValues
} from './utils/formValidation'
import { userOrganiser } from '@common/features/User/userDataTypes'
import { EventFormAttachments } from './fields/EventFormAttachments'
import { useEventFormValues } from './hooks/useEventFormValues'
import { useMeetingSlotFinder } from './meetingSlots/useMeetingSlotFinder'

const showInputLabel = (showMore: boolean, label: string): string =>
  showMore ? label : ''

function useEventFormImperativeHandle(
  ref: React.ForwardedRef<EventFormHandle>,
  {
    formValues,
    organizer,
    savedOrganizer,
    isFormValid,
    isUploading,
    isSpecific,
    showMore,
    tempStorageKey,
    tempStorageContext,
    onSubmit,
    onCancel
  }: {
    formValues: EventFormValues
    organizer: userOrganiser
    // The organizer the event is saved with, also the one the search uses
    savedOrganizer: userOrganiser
    isFormValid: boolean
    isUploading: boolean
    isSpecific: boolean
    showMore: boolean
    tempStorageKey: 'create' | 'update'
    tempStorageContext?: EventFormContext
    onSubmit: (
      values: EventFormValues,
      organizer?: userOrganiser
    ) => Promise<unknown>
    onCancel: () => void
  }
): void {
  const organizerRef = useRef(savedOrganizer)
  useEffect(() => {
    organizerRef.current = savedOrganizer
  }, [savedOrganizer])

  const latestValuesRef = useRef(formValues)
  useEffect(() => {
    latestValuesRef.current = {
      ...formValues,
      organizer: formValues.organizer || organizer
    }
  }, [formValues, organizer])

  useImperativeHandle(ref, () => ({
    submit: async (): Promise<void> => {
      if (!isFormValid && !isSpecific) return
      // The event would be saved without the files still uploading
      if (isUploading) return

      const values = { ...latestValuesRef.current }
      saveEventFormDataToTemp(tempStorageKey, {
        ...values,
        resources: values.selectedResources,
        ...tempStorageContext,
        fromError: false
      })
      await onSubmit(values, organizerRef.current)
    },
    cancel: (): void => onCancel(),
    getValues: (): EventFormValues => ({ ...latestValuesRef.current }),
    isValid: (): boolean =>
      validateEventFormValues(latestValuesRef.current, showMore)
  }))
}

const EventFormFields = forwardRef<EventFormHandle, EventFormFieldsProps>(
  (props, ref) => {
    const {
      initialValues,
      showMore,
      inIntentFrame = false,
      isOpen = false,
      typeOfAction,
      isSpecific = false,
      eventId,
      userPersonalCalendars,
      event,
      onSubmit,
      onCancel,
      tempStorageKey,
      tempStorageContext,
      onStartChange,
      onEndChange,
      onAllDayChange,
      onCalendarChange,
      onValidationChange,
      onDirtyChange,
      onUploadingChange,
      finderOpen = false,
      onFinderOpenChange,
      finderActionsHost = null,
      finderEventUid = null
    } = props

    const { t } = useI18n()
    const { isTooSmall: isMobile } = useScreenSizeDetection()
    // The intent frame can fit compact controls below the app's desktop breakpoint.
    const fitsCompactLayout = useMediaQuery('(min-width: 550px)')
    const compactInFrame = inIntentFrame && fitsCompactLayout
    const inputSize = useResponsiveInputSize(compactInFrame ? false : undefined)

    const calList = useAppSelector(state => state.calendars.list)
    const userOrganizer = useAppSelector(state => state.user.organiserData)

    const [isDateTimeValid, setIsDateTimeValid] = useState(false)

    const timezoneList = useMemo(
      () => ({
        zones: Object.keys(TIMEZONES.zones).sort(),
        browserTz: resolveTimezone(browserDefaultTimeZone),
        getTimezoneOffset
      }),
      []
    )

    const {
      formValues,
      isDirty,
      setTitle,
      setDescription,
      setLocation,
      setStart,
      setEnd,
      setAllDay,
      setTimezone,
      setRepetition,
      setAttendees,
      setAlarms,
      setBusy,
      setEventClass,
      setCalendarid,
      setHasVideoConference,
      setMeetingLink,
      setSelectedResources,
      setShowDescription,
      setShowRepeat,
      setHasEndDateChanged,
      setAttachments,
      addAttachments,
      setOrganizer,
      handleAllDayChange
    } = useEventFormValues({
      initialValues,
      isOpen,
      tempStorageKey,
      tempStorageContext,
      onStartChange,
      onEndChange,
      onAllDayChange,
      userOrganizer,
      eventOrganizer: event?.organizer
    })

    const [isUploading, setIsUploading] = useState(false)

    // Closing mid-upload loses the files on their way: ask first, as for
    // unsaved changes
    useEffect(() => {
      onDirtyChange?.(isDirty || isUploading)
    }, [isDirty, isUploading, onDirtyChange])

    useEffect(() => {
      if (!isUploading) return
      onUploadingChange?.(true)
      return (): void => onUploadingChange?.(false)
    }, [isUploading, onUploadingChange])

    const isFormValid =
      isDateTimeValid && isValidRepetition(formValues.repetition)

    useEffect(() => {
      onValidationChange?.(isFormValid)
    }, [isFormValid, onValidationChange])

    const selectedCalendar = calList?.[formValues.calendarid]
    const isTeamCalendar = Boolean(selectedCalendar?.owner?.teamCalendar)

    const { organizer } = useEventOrganizer({
      calendarid: formValues.calendarid,
      eventId,
      calList,
      userOrganizer
    })

    useEffect(() => {
      if (!formValues.organizer && organizer) {
        setOrganizer(organizer)
      }
    }, [formValues.organizer, organizer, setOrganizer])

    useEffect(() => {
      onCalendarChange?.(formValues.calendarid)
    }, [formValues.calendarid, onCalendarChange])

    // A team calendar has no mailbox: the organizer chosen in the form is saved
    const savedOrganizer = isTeamCalendar
      ? formValues.organizer || organizer
      : organizer

    useEventFormImperativeHandle(ref, {
      formValues,
      organizer,
      savedOrganizer,
      isFormValid,
      isUploading,
      isSpecific,
      showMore,
      tempStorageKey,
      tempStorageContext,
      onSubmit,
      onCancel
    })

    const finder = useMeetingSlotFinder({
      values: formValues,
      organizer: savedOrganizer,
      eventUid: finderEventUid,
      finderOpen,
      onOpenChange: onFinderOpenChange,
      setStart,
      setEnd,
      setAllDay: handleAllDayChange,
      actionsHost: finderActionsHost
    })

    const v = formValues
    const isExpanded = showMore && !isMobile

    const fields = (
      <>
        <TitleField
          value={v.title}
          onChange={setTitle}
          showMore={showMore}
          isExpanded={isExpanded}
          isOpen={isOpen}
          eventId={eventId}
        />

        <EventDateTimeField
          start={v.start}
          setStart={setStart}
          end={v.end}
          setEnd={setEnd}
          allday={v.allday}
          setAllDay={setAllDay}
          timezone={v.timezone}
          setTimezone={setTimezone}
          repetition={v.repetition}
          setRepetition={setRepetition}
          showRepeat={v.showRepeat}
          setShowRepeat={setShowRepeat}
          showMore={showMore}
          compactInFrame={compactInFrame}
          timezoneList={timezoneList}
          typeOfAction={typeOfAction}
          onStartChange={onStartChange}
          onEndChange={onEndChange}
          onAllDayChange={handleAllDayChange}
          onHasEndDateChangedChange={setHasEndDateChanged}
          onValidationChange={setIsDateTimeValid}
        />

        <FieldWithLabel
          label={showInputLabel(showMore, t('event.form.participants'))}
          isExpanded={isExpanded}
        >
          <AttendeeSelector
            attendees={v.attendees}
            setAttendees={setAttendees}
            start={v.start}
            eventUid={eventId}
            timezone={v.timezone}
            end={v.end}
            placeholder={t('event.form.addGuestsPlaceholder')}
            inputSlot={params => <TextField {...params} size={inputSize} />}
            footer={finder.entry}
          />
        </FieldWithLabel>

        {window.VIDEO_CONFERENCE_BASE_URL && (
          <VideoConferenceField
            hasVideoConference={v.hasVideoConference}
            setHasVideoConference={setHasVideoConference}
            meetingLink={v.meetingLink}
            setMeetingLink={setMeetingLink}
            description={v.description}
            setDescription={setDescription}
            showMore={showMore}
            setShowDescription={setShowDescription}
          />
        )}

        <AddDescButton
          showDescription={v.showDescription}
          setShowDescription={setShowDescription}
          showMore={showMore}
          description={v.description}
          setDescription={setDescription}
        />

        <EventFormAttachments
          v={v}
          setAttachments={setAttachments}
          addAttachments={addAttachments}
          showMore={showMore}
          isExpanded={isExpanded}
          onUploadingChange={setIsUploading}
        />

        <LocationField
          location={v.location}
          setLocation={setLocation}
          showMore={showMore}
          isOpen={isOpen}
        />

        <CalendarSelectField
          calendarid={v.calendarid}
          setCalendarid={setCalendarid}
          userPersonalCalendars={userPersonalCalendars}
          showMore={showMore}
          disabled={typeOfAction === 'solo'}
          onCalendarChange={onCalendarChange}
        />

        <EventFormFieldsExpanded
          alarms={v.alarms}
          setAlarms={setAlarms}
          busy={v.busy}
          setBusy={setBusy}
          eventClass={v.eventClass}
          setEventClass={setEventClass}
          showMore={showMore}
          selectedResources={v.selectedResources}
          setSelectedResources={setSelectedResources}
          userOrganizer={userOrganizer}
          selectedCalendar={selectedCalendar}
          isTeamCalendar={isTeamCalendar}
          isDisableOrganizerSelection={typeOfAction === 'solo'}
          setSelectedOrganizer={setOrganizer}
          selectedOrganizer={v.organizer}
          start={v.start}
          end={v.end}
          timezone={v.timezone}
          eventUid={eventId}
        />
      </>
    )

    return (
      <ResponsiveInputSizeContext.Provider value={inputSize}>
        {finder.view}
        {finder.enabled ? (
          // Hidden, not unmounted: coming back loses nothing
          <Stack spacing={2} sx={{ display: finderOpen ? 'none' : undefined }}>
            {fields}
          </Stack>
        ) : (
          fields
        )}
      </ResponsiveInputSizeContext.Provider>
    )
  }
)

EventFormFields.displayName = 'EventFormFields'

export default EventFormFields
