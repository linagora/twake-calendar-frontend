import { useAppSelector } from '@common/app/hooks'
import type { User } from '@common/components/Attendees/types'
import type { FreeBusyStatus } from '@common/components/Attendees/useFreeBusy'
import { DATETIME_FORMAT_WITHOUT_SECONDS } from '@common/components/Event/utils/dateTimeHelpers'
import type { userOrganiser } from '@common/features/User/userDataTypes'
import moment from 'moment-timezone'
import React, { useRef, useState } from 'react'
import type { EventFormValues } from '../EventFormFields.types'
import { FindMeetingSlot } from './FindMeetingSlot'
import { MAX_PEOPLE, sameAddress } from './meetingSlots'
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
function searchable(users: User[], organizerEmail: string): User[] {
  const others = users.filter(u => !sameAddress(u.email, organizerEmail))
  return others.length >= 1 && others.length < MAX_PEOPLE ? others : []
}

type Me = { id: string | undefined; email: string }

const noop = (): void => undefined

function useMe(): Me {
  const id = useAppSelector(state => state.user.userData?.openpaasId)
  const email = useAppSelector(state => state.user.organiserData?.cal_address)
  return { id, email: email ?? '' }
}

function finderInput(
  values: EventFormValues,
  organizer: userOrganiser,
  me: Me,
  eventUid: string | null | undefined
): MeetingSlotsInput {
  return {
    attendees: values.attendees,
    organizer: { name: organizer.cn, email: organizer.cal_address },
    me: { id: me.id ?? '', email: me.email },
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
  organizer,
  eventUid,
  finderOpen,
  onOpenChange,
  setStart,
  setEnd,
  setAllDay,
  actionsHost
}: {
  values: EventFormValues
  /** The organizer of the event: the owner of the calendar chosen */
  organizer: userOrganiser
  /** The event to leave out of the busy ranges, when all of it moves */
  eventUid?: string | null
  finderOpen: boolean
  onOpenChange?: (open: boolean) => void
  setStart: (start: string) => void
  setEnd: (end: string) => void
  /** Leaves all-day with the hours given, the grid preview included */
  setAllDay: (allday: boolean, start: string, end: string) => void
  actionsHost: HTMLElement | null
}): {
  enabled: boolean
  view: React.ReactNode
  entry: (info: {
    users: User[]
    statuses: Record<string, FreeBusyStatus>
  }) => React.ReactNode
} {
  const me = useMe()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [slotChosen, setSlotChosen] = useState(false)
  const setOpen = onOpenChange ?? noop
  const enabled = Boolean(window.HARNESS_BASE_URL && onOpenChange && me.id)

  const apply = (start: string, end: string): void => {
    const from = inZone(start, values.timezone)
    const to = inZone(end, values.timezone)
    // The same setters as a manual edit: the weekday of a repetition follows
    setStart(from)
    setEnd(to)
    if (values.allday) setAllDay(false, from, to)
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
    const others = enabled ? searchable(users, organizer.cal_address) : []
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
        input={finderInput(values, organizer, me, eventUid)}
        returnFocusRef={buttonRef}
        actionsHost={actionsHost}
        onBack={() => setOpen(false)}
        onUse={apply}
      />
    ) : null

  return { enabled, view, entry }
}
