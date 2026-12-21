import { useAppSelector } from '@common/app/hooks'
import type { User } from '@common/components/Attendees/types'
import type { FreeBusyStatus } from '@common/components/Attendees/useFreeBusy'
import { DATETIME_FORMAT_WITHOUT_SECONDS } from '@common/components/Event/utils/dateTimeHelpers'
import moment from 'moment-timezone'
import React, { useRef, useState } from 'react'
import type { EventFormValues } from '../EventFormFields.types'
import { FindMeetingSlot } from './FindMeetingSlot'
import { MAX_PEOPLE } from './meetingSlots'
import { MeetingSlotEntry } from './MeetingSlotEntry'
import type { MeetingSlotsInput } from './useMeetingSlots'

/**
 * The search of a meeting slot in the event form: the entry under the
 * participants, and the view that replaces the fields while it is open.
 * Without HARNESS_BASE_URL (or without the modal asking for it) nothing shows.
 * A slot is applied through the setters of a manual edit, in the zone of the
 * event, so that the end, the validation and the repetition follow.
 * Used by EventFormFields.
 */
// The people to search with: one other than the organizer, within the contract
function searchable(users: User[], selfEmail: string): User[] {
  const others = users.filter(
    u => u.email.toLowerCase() !== selfEmail.toLowerCase()
  )
  return others.length >= 1 && others.length < MAX_PEOPLE ? others : []
}

type Self = { id: string | undefined; name: string | undefined; email: string }

const noop = (): void => undefined

function useSelf(): Self {
  const id = useAppSelector(state => state.user.userData?.openpaasId)
  const organizer = useAppSelector(state => state.user.organiserData)
  return { id, name: organizer?.cn, email: organizer?.cal_address ?? '' }
}

function finderInput(
  values: EventFormValues,
  self: Self,
  eventUid: string | null | undefined
): MeetingSlotsInput {
  return {
    attendees: values.attendees,
    self: {
      id: self.id ?? '',
      name: self.name || self.email,
      email: self.email
    },
    start: values.start,
    end: values.end,
    allday: values.allday,
    timezone: values.timezone,
    eventUid
  }
}

const inZone = (iso: string, timeZone: string): string =>
  moment.tz(iso, timeZone).format(DATETIME_FORMAT_WITHOUT_SECONDS)

export function useMeetingSlotFinder({
  values,
  eventUid,
  finderOpen,
  onOpenChange,
  setStart,
  setEnd,
  setAllDay,
  actionsHost
}: {
  values: EventFormValues
  eventUid?: string | null
  finderOpen: boolean
  onOpenChange?: (open: boolean) => void
  setStart: (start: string) => void
  setEnd: (end: string) => void
  setAllDay: (allday: boolean) => void
  actionsHost: HTMLElement | null
}): {
  enabled: boolean
  view: React.ReactNode
  entry: (info: {
    users: User[]
    statuses: Record<string, FreeBusyStatus>
  }) => React.ReactNode
} {
  const self = useSelf()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [slotChosen, setSlotChosen] = useState(false)
  const setOpen = onOpenChange ?? noop
  const enabled = Boolean(window.HARNESS_BASE_URL && onOpenChange && self.id)

  const apply = (start: string, end: string): void => {
    if (values.allday) setAllDay(false)
    setStart(inZone(start, values.timezone))
    setEnd(inZone(end, values.timezone))
    setSlotChosen(true)
    setOpen(false)
  }

  const entry = ({
    users,
    statuses
  }: {
    users: User[]
    statuses: Record<string, FreeBusyStatus>
  }): React.ReactNode => {
    const others = enabled ? searchable(users, self.email) : []
    if (others.length === 0) return null
    return (
      <MeetingSlotEntry
        users={others}
        statuses={statuses}
        slotChosen={slotChosen}
        buttonRef={buttonRef}
        onOpen={() => setOpen(true)}
      />
    )
  }

  const view =
    enabled && finderOpen ? (
      <FindMeetingSlot
        input={finderInput(values, self, eventUid)}
        returnFocusRef={buttonRef}
        actionsHost={actionsHost}
        onBack={() => setOpen(false)}
        onUse={apply}
      />
    ) : null

  return { enabled, view, entry }
}
