import { Calendar } from '@common/types/CalendarTypes'
import { CalendarEvent } from '@common/types/EventsTypes'
import { RepetitionObject } from '@common/types/Repetition'
import { Attachment } from '@common/types/Attachment'
import { Valarms } from '@common/types/Valarms'
import { userAttendee } from '@common/features/User/models/attendee'
import { Resource } from '@common/components/Attendees/ResourceSearch'
import { EventFormContext } from '@common/utils/eventFormTempStorage'
import { userOrganiser } from '@common/features/User/userDataTypes'

// ---------------------------------------------------------------------------
// Core value bag — mirrors EventFormState but is the single source of truth
// ---------------------------------------------------------------------------

export interface EventFormValues {
  title: string
  description: string
  location: string
  start: string
  end: string
  allday: boolean
  repetition: RepetitionObject
  attendees: userAttendee[]
  alarms: Valarms
  busy: string
  eventClass: 'PUBLIC' | 'PRIVATE' | 'CONFIDENTIAL'
  timezone: string
  calendarid: string
  hasVideoConference: boolean
  meetingLink: string | null
  selectedResources: Resource[]
  attachments: Attachment[]
  // UI-only flags that must survive temp-storage restore
  showDescription: boolean
  showRepeat: boolean
  hasEndDateChanged: boolean
  organizer?: userOrganiser
}

export const DEFAULT_FORM_VALUES: EventFormValues = {
  title: '',
  description: '',
  location: '',
  start: '',
  end: '',
  allday: false,
  repetition: {} as RepetitionObject,
  attendees: [],
  alarms: new Valarms(),
  busy: 'OPAQUE',
  eventClass: 'PUBLIC',
  timezone: '',
  calendarid: '',
  hasVideoConference: false,
  meetingLink: null,
  selectedResources: [],
  attachments: [],
  showDescription: false,
  showRepeat: false,
  hasEndDateChanged: false,
  organizer: undefined
}

// ---------------------------------------------------------------------------
// Imperative handle exposed via forwardRef
// ---------------------------------------------------------------------------

export interface EventFormHandle {
  /** Validate and, if valid, call onSubmit(values). */
  submit: () => Promise<void>
  /** Call onCancel. */
  cancel: () => void
  /** Snapshot of current ref values. */
  getValues: () => EventFormValues
  /** True if the form currently passes validation. */
  isValid: () => boolean
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface EventFormFieldsProps {
  /** Seed values — written once into formValuesRef on mount / when isOpen flips true. */
  initialValues: Partial<EventFormValues>

  /** Owned by the modal (controls dialog expand/collapse). */
  showMore: boolean
  inIntentFrame?: boolean

  isOpen?: boolean
  typeOfAction?: 'solo' | 'all'
  isSpecific?: boolean
  eventId?: string | null

  // Data needed for rendering
  userPersonalCalendars: Calendar[]

  // Original event being edited (for organizer comparison)
  event?: CalendarEvent | null

  // Save / cancel delegation
  onSubmit: (
    values: EventFormValues,
    organizer?: userOrganiser
  ) => Promise<unknown>
  onCancel: () => void

  // Temp-storage context
  tempStorageKey: 'create' | 'update'
  tempStorageContext?: EventFormContext

  // Optional calendar-preview sync (EventModal live preview)
  onStartChange?: (newStart: string) => void
  onEndChange?: (newEnd: string) => void
  onAllDayChange?: (
    newAllDay: boolean,
    newStart: string,
    newEnd: string
  ) => void

  onCalendarChange?: (calId: string) => void

  // Validation notification for parent (e.g. to disable Save button)
  onValidationChange?: (isValid: boolean) => void

  // Dirty notification for parent (e.g. to enable unsaved-changes guard)
  onDirtyChange?: (isDirty: boolean) => void

  // Attachments uploading to the Drive: the form cannot be saved meanwhile
  onUploadingChange?: (isUploading: boolean) => void

  // The search of a meeting slot, owned by the modal: it swaps its actions
  // and its title while the search is open
  finderOpen?: boolean
  onFinderOpenChange?: (open: boolean) => void
  // Where the search draws its buttons: the actions slot of the dialog
  finderActionsHost?: HTMLElement | null
  // The event the search leaves out of the busy ranges: set when all of it moves
  finderEventUid?: string | null
}

export interface UseEventFormValuesReturn {
  formValues: EventFormValues
  isDirty: boolean
  setFormValues: React.Dispatch<React.SetStateAction<EventFormValues>>
  setTitle: (v: string) => void
  setDescription: (v: string) => void
  setLocation: (v: string) => void
  setStart: (v: string) => void
  setEnd: (v: string) => void
  setAllDay: (v: boolean) => void
  setTimezone: (v: string) => void
  setRepetition: (v: EventFormValues['repetition']) => void
  setAttendees: (v: EventFormValues['attendees']) => void
  setAlarms: (v: Valarms) => void
  setBusy: (v: string) => void
  setEventClass: (v: EventFormValues['eventClass']) => void
  setCalendarid: (v: string) => void
  setHasVideoConference: (v: boolean) => void
  setMeetingLink: (v: string | null) => void
  setSelectedResources: (v: EventFormValues['selectedResources']) => void
  setShowDescription: (v: boolean) => void
  setShowRepeat: (v: boolean) => void
  setHasEndDateChanged: (v: boolean) => void
  setAttachments: (v: EventFormValues['attachments']) => void
  addAttachments: (added: EventFormValues['attachments']) => void
  setOrganizer: (v: userOrganiser | undefined) => void
  handleAllDayChange: (
    newAllDay: boolean,
    newStart: string,
    newEnd: string
  ) => void
}

export interface UseEventFormValuesParams {
  initialValues: Partial<EventFormValues>
  isOpen: boolean
  tempStorageKey: 'create' | 'update'
  tempStorageContext?: EventFormContext
  onStartChange?: (newStart: string) => void
  onEndChange?: (newEnd: string) => void
  onAllDayChange?: (
    newAllDay: boolean,
    newStart: string,
    newEnd: string
  ) => void
  userOrganizer?: userOrganiser
  eventOrganizer?: CalendarEvent['organizer']
}
